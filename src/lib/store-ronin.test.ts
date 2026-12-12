/**
 * Testes da LIGAÇÃO do Ronin na loja (store.ts) — Vingança dos 47
 * (11/12/2026).
 *
 * Decisão do Jota: o "inimigo responsável" é QUEM DEU O GOLPE FINAL
 * no aliado. O gancho é o bloco de abate do rollCombat (onde já
 * vivem Ceifador/Necromante): aliado (personagem) derrotado → cada
 * Ronin vivo em combate marca o atacante da rolagem e causa +25% de
 * dano contra ele até ele ser derrotado (a marca limpa aí, morto por
 * quem for). Outra queda com a marca ativa NÃO troca a marca (a
 * Vingança não pode ser interrompida até o alvo cair).
 *
 * O motor não tem times: com inimigos em campo, personagem que
 * derruba personagem é presumido aliado (fogo amigo) e não vira alvo
 * da Vingança; num combate sem inimigos (duelo PvP puro), o
 * personagem que deu o golpe final é o rival presumido e é marcado.
 * Desde 12/12/2026 o PvP não encerra sozinho na queda (quem encerra
 * é o mestre), então a marca pode ser cobrada na mesma batalha; o
 * +25% do PvP também é validado no resolver (scripts/ronin.test.mjs).
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão do
 * Caçador/Gladiador. D20s determinísticos (11; empate resolvido por
 * ATK > DEF).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter } from "./stats.ts";
import { classRoninVengeanceTarget } from "./passives/index.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function addChar(name: string, classId: string, agi = 10, atk = 20): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId, affinityId: "fisico",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi, atk } });
  return ch.id;
}

function addEnemy(name: string, hp = 200, atk = 50): string {
  api().addCombatEnemy({
    name, kind: "monster", level: 1,
    stats: { hp, mp: 0, est: 0, san: 50, atk, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function setCharHp(id: string, hp: number): void {
  api().patchCharacter(id, { current: { ...api().characters[id].current, hp } });
}

function setEnemyHp(id: string, hp: number): void {
  const en = api().combatEnemies[id];
  usePlatis.setState({
    combatEnemies: { ...api().combatEnemies, [id]: { ...en, current: { ...en.current, hp } } },
  });
}

function attack(attackerId: string, defenderId: string): void {
  // Posiciona o turno direto no atacante (o nextTurn não entrega o
  // turno a inimigo; o rollCombat exige combatOrder[turnIndex] = atk).
  const idx = api().combatOrder.indexOf(attackerId);
  assert.ok(idx >= 0, "atacante está na ordem de combate");
  usePlatis.setState({ attackerId, combatTurnIndex: idx });
  api().selectFighter("defender", defenderId);
  api().rollCombat("physical");
}

function vengeanceTarget(roninId: string): string | null {
  const ronin = api().characters[roninId];
  return ronin ? classRoninVengeanceTarget(api().combatPassiveState, ronin) : null;
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("PvE: inimigo derruba aliado → Ronin marca o responsável; +25% contra ele; marca não troca; cumprida limpa e nova queda remarca", () => {
  fresh();
  const ronin = addChar("Ronin", "ronin", 30);
  const aliado1 = addChar("Aliado Um", "guerreiro", 10);
  const aliado2 = addChar("Aliado Dois", "guerreiro", 9);
  const aliado3 = addChar("Aliado Três", "guerreiro", 8);
  const inimigo1 = addEnemy("Inimigo Um");
  const inimigo2 = addEnemy("Inimigo Dois");
  api().startCombat();

  // Golpe final do Inimigo Um no Aliado Um → marca nele.
  setCharHp(aliado1, 1);
  attack(inimigo1, aliado1);
  assert.ok(api().characters[aliado1].current.hp <= 0, "aliado caiu");
  assert.equal(vengeanceTarget(ronin), inimigo1, "responsável = quem deu o golpe final");
  assert.match(logText(), /Vingança dos 47.*Inimigo Um derrubou Aliado Um/);

  // Outra queda (Inimigo Dois derruba Aliado Dois) NÃO troca a marca.
  setCharHp(aliado2, 1);
  attack(inimigo2, aliado2);
  assert.ok(api().characters[aliado2].current.hp <= 0);
  assert.equal(vengeanceTarget(ronin), inimigo1, "marca ativa não é interrompida");

  // Ronin acerta o responsável: +25% no log, marca continua.
  const hpAntes = api().combatEnemies[inimigo1].current.hp;
  attack(ronin, inimigo1);
  assert.ok(api().combatEnemies[inimigo1].current.hp < hpAntes);
  assert.match(logText(), /Vingança dos 47 \+25%/);
  assert.equal(vengeanceTarget(ronin), inimigo1, "acerto não consome a marca");

  // Ronin derruba o responsável: Vingança cumprida, marca limpa.
  setEnemyHp(inimigo1, 1);
  api().selectFighter("defender", inimigo1);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[inimigo1].current.hp <= 0);
  assert.equal(vengeanceTarget(ronin), null, "marca limpa quando o responsável cai");
  assert.match(logText(), /Vingança dos 47 cumprida — Inimigo Um foi derrotado/);

  // Nova queda depois de cumprida: marca o novo responsável.
  setCharHp(aliado3, 1);
  attack(inimigo2, aliado3);
  assert.equal(vengeanceTarget(ronin), inimigo2);
});

test("PvE: responsável derrotado por um aliado (não o Ronin) também cumpre a Vingança", () => {
  fresh();
  const ronin = addChar("Ronin", "ronin", 30);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const caido = addChar("Caído", "guerreiro", 9);
  const inimigo1 = addEnemy("Responsável");
  addEnemy("Outro Inimigo");
  api().startCombat();

  setCharHp(caido, 1);
  attack(inimigo1, caido);
  assert.equal(vengeanceTarget(ronin), inimigo1);

  setEnemyHp(inimigo1, 1);
  attack(aliado, inimigo1);
  assert.ok(api().combatEnemies[inimigo1].current.hp <= 0);
  assert.equal(vengeanceTarget(ronin), null);
  assert.match(logText(), /Vingança dos 47 cumprida/);
});

test("PvE: com inimigos em campo, personagem que derruba personagem (fogo amigo) não vira alvo", () => {
  fresh();
  const ronin = addChar("Ronin", "ronin", 30);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const companheiro = addChar("Companheiro", "guerreiro", 15);
  addEnemy("Inimigo");
  api().startCombat();

  setCharHp(aliado, 1);
  attack(companheiro, aliado);
  assert.ok(api().characters[aliado].current.hp <= 0);
  assert.equal(vengeanceTarget(ronin), null, "sem times: fogo amigo não é marcado");
  assert.doesNotMatch(logText(), /Vingança dos 47/);
});

test("PvE: Ronin caído é aliado para outro Ronin, que marca o responsável", () => {
  fresh();
  const ronin1 = addChar("Ronin Um", "ronin", 30);
  const ronin2 = addChar("Ronin Dois", "ronin", 29);
  addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Inimigo");
  api().startCombat();

  setCharHp(ronin1, 1);
  attack(inimigo, ronin1);
  assert.ok(api().characters[ronin1].current.hp <= 0);
  assert.equal(vengeanceTarget(ronin2), inimigo);
  assert.equal(vengeanceTarget(ronin1), null, "o Ronin caído não marca por si");
});

test("PvE: sem Ronin em combate, queda de aliado não cria marca nem log", () => {
  fresh();
  const aliado1 = addChar("Aliado Um", "guerreiro", 10);
  addChar("Aliado Dois", "guerreiro", 9);
  const inimigo = addEnemy("Inimigo");
  api().startCombat();

  setCharHp(aliado1, 1);
  attack(inimigo, aliado1);
  assert.ok(api().characters[aliado1].current.hp <= 0);
  assert.equal(
    api().combatPassiveState.entries.some((e) => e.id === "class:ronin:vinganca"),
    false,
  );
  assert.doesNotMatch(logText(), /Vingança/);
});

test("PvP puro: rival derruba aliado → Ronin marca o rival e o combate continua (mestre encerra)", () => {
  fresh();
  addChar("Ronin", "ronin", 30);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const rival = addChar("Rival", "guerreiro", 15);
  api().startCombat();

  setCharHp(aliado, 1);
  attack(rival, aliado);
  assert.ok(api().characters[aliado].current.hp <= 0);
  assert.match(logText(), /Vingança dos 47.*Rival derrubou Aliado/, "rival marcado como responsável");
  // Combate entre personagens não encerra sozinho (Jota,
  // 12/12/2026): a marca fica ativa e o Ronin pode cobrar a
  // Vingança na mesma batalha; quem encerra é o mestre.
  assert.equal(api().combatActive, true, "PvP não encerra na primeira queda");
  assert.ok(!api().combatParticipants.includes(aliado), "aliado caído fora da batalha (0 HP não participa)");
});
