/**
 * Testes da LIGAÇÃO do Batedor na loja (store.ts) — Olhos do
 * Predador + integração do Rastro do Caçador (12/12/2026).
 *
 * Padrão aprovado pelo Jota: escondido é marcado pelo mestre (skill
 * de furtividade fica para depois); Batedor detecta escondidos a até
 * 6 casas e revela aos aliados por 2 turnos ("aliados próximos" =
 * todos os aliados — o motor não tem times), com linha no log
 * compartilhado; aliados +20% contra revelado; penalidade de
 * precisão contra escondido não revelado (rolagem < 12 falha, mesmo
 * valor da Cegueira) da qual o Batedor é isento. O Rastro do Caçador
 * continua só pra ele, sem log e sem bônus, e convive com a
 * revelação do Batedor. A mecânica pura e os resolvers são testados
 * em scripts/batedor.test.mjs.
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão do
 * Caçador. D20s determinísticos (11; empate resolvido por ATK>DEF).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { combatIsHidden, combatIsRevealed, classCacadorCanSee } from "./passives/index.ts";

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

function addEnemy(name = "Eco Oco", hp = 200): string {
  api().addCombatEnemy({
    name, kind: "monster", level: 1,
    stats: { hp, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function setEnemyHp(id: string, hp: number): void {
  const en = api().combatEnemies[id];
  usePlatis.setState({
    combatEnemies: { ...api().combatEnemies, [id]: { ...en, current: { ...en.current, hp } } },
  });
}

function setPos(id: string, x: number, y: number): void {
  usePlatis.setState({ combatPositions: { ...api().combatPositions, [id]: { x, y } } });
}

function revealedEntry(targetId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === targetId && e.id === "combat:revealed",
  );
}

function rastroEntry(cacadorId: string, targetId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === cacadorId && e.id === `class:cacador:rastro:${targetId}`,
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function attack(attackerId: string, defenderId: string): void {
  const idx = api().combatOrder.indexOf(attackerId);
  assert.ok(idx >= 0, "atacante está na ordem de combate");
  usePlatis.setState({ attackerId, combatTurnIndex: idx, pendingCounter: null });
  api().selectFighter("defender", defenderId);
  api().rollCombat("physical");
}

test("PvE: fora de 6 casas não detecta; ao entrar no alcance (movimento) revela aos aliados com log", () => {
  fresh();
  const batedor = addChar("Batedor", "batedor", 20);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido");
  api().startCombat();
  // Posições iniciais: personagens x=1, inimigo x=14 (13 casas).
  api().setCombatHidden(inimigo, true);
  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), true);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false, "fora do alcance");
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], inimigo, 200, 200),
    false,
    "aliado não vê escondido não revelado",
  );
  assert.doesNotMatch(logText(), /Olhos do Predador/);

  // Mestre move o inimigo escondido para 6 casas do Batedor (1,2)→(7,2):
  // a varredura pós-movimento detecta e revela.
  setPos(batedor, 1, 2);
  api().moveCombatParticipant(inimigo, 9, 2);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false, "8 casas ainda não");
  usePlatis.setState({ combatMovement: { ...api().combatMovement, [inimigo]: 5 } });
  api().moveCombatParticipant(inimigo, 7, 2);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), true, "6 casas: revelado");
  assert.equal(revealedEntry(inimigo)?.turnsRemaining, 2);
  assert.equal(revealedEntry(inimigo)?.meta.by, batedor);
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], inimigo, 200, 200),
    true,
    "aliado vê o revelado",
  );
  assert.match(logText(), /Olhos do Predador: Batedor detectou Escondido/);
});

test("PvE: revelação dura 2 turnos do alvo e expira (Batedor longe não re-revela)", () => {
  fresh();
  const batedor = addChar("Batedor", "batedor", 20);
  addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido");
  api().startCombat();
  setPos(inimigo, 5, 2);
  api().setCombatHidden(inimigo, true);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), true);

  // Batedor sai do alcance: a revelação segue valendo até expirar.
  setPos(batedor, 1, 11);
  // Avança turnos: o tick de durações roda no início do turno do
  // inimigo (2→1→0; o turno dele auto-ataca e avança, então o
  // attackerId nunca "descansa" nele — observa-se a entrada).
  const seen: (number | null | undefined)[] = [];
  for (let i = 0; i < 12 && combatIsRevealed(api().combatPassiveState, inimigo); i++) {
    api().nextTurn();
    seen.push(revealedEntry(inimigo)?.turnsRemaining);
  }
  assert.ok(seen.includes(1), `passou por 1 turno restante (${seen.join(",")})`);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false, "expirou após 2 turnos");
  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), true, "continua escondido");
});

test("PvE: precisão — aliado erra escondido não revelado (11<12); Batedor acerta; aliado acerta revelado", () => {
  fresh();
  const batedor = addChar("Batedor", "batedor", 20);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido");
  api().startCombat();
  api().setCombatHidden(inimigo, true); // longe do Batedor: não revelado
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false);

  const hp0 = api().combatEnemies[inimigo].current.hp;
  attack(aliado, inimigo);
  assert.equal(api().combatEnemies[inimigo].current.hp, hp0, "aliado errou pela penalidade de precisão");

  attack(batedor, inimigo);
  assert.ok(api().combatEnemies[inimigo].current.hp < hp0, "Batedor não sofre a penalidade");

  // Revela (Batedor entra no alcance) e o aliado volta a acertar.
  setPos(inimigo, 5, 2);
  api().refreshHiddenDetection();
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), true);
  const hp1 = api().combatEnemies[inimigo].current.hp;
  attack(aliado, inimigo);
  assert.ok(api().combatEnemies[inimigo].current.hp < hp1, "aliado acerta revelado (+20% no resolver)");
});

test("PvP: rival escondido a até 6 casas é revelado aos aliados; longe não", () => {
  fresh();
  const batedor = addChar("Batedor", "batedor", 20);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const rival = addChar("Rival", "guerreiro", 15);
  api().startCombat();
  setPos(rival, 14, 2);
  api().setCombatHidden(rival, true);
  assert.equal(combatIsRevealed(api().combatPassiveState, rival), false, "longe: não detecta");

  setPos(rival, 6, 2);
  api().refreshHiddenDetection();
  assert.equal(combatIsRevealed(api().combatPassiveState, rival), true, "5 casas: revelado");
  const maxHp = finalStats(api().characters[rival]).hp;
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], rival, maxHp, maxHp),
    true,
  );
  assert.match(logText(), /Olhos do Predador: Batedor detectou Rival/);
  void batedor;
});

test("Integração: Rastro só pro Caçador convive com a revelação do Batedor", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const batedor = addChar("Batedor", "batedor", 18);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido", 100);
  api().startCombat();
  setEnemyHp(inimigo, 40);
  api().setCombatHidden(inimigo, true); // longe do Batedor (x=14)
  assert.equal(rastroEntry(cacador, inimigo)?.active, true, "Rastro registra só no Caçador");
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false);
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], inimigo, 40, 100),
    false,
    "aliado não vê pelo Rastro alheio",
  );
  assert.doesNotMatch(logText(), /Rastro|Olhos do Predador/, "Rastro sem log compartilhado");

  // Batedor entra no alcance: revela para todos, Rastro continua ativo.
  setPos(inimigo, 5, 2);
  api().refreshHiddenDetection();
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), true);
  assert.equal(rastroEntry(cacador, inimigo)?.active, true, "Rastro intacto");
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], inimigo, 40, 100),
    true,
    "agora o aliado vê pelo Batedor",
  );
  assert.match(logText(), /Olhos do Predador/);
  void batedor;
});

test("sem Batedor/Caçador em combate, esconder não cria revelação nem registro", () => {
  fresh();
  addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido");
  api().startCombat();
  setPos(inimigo, 3, 2);
  api().setCombatHidden(inimigo, true);
  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), true);
  assert.equal(combatIsRevealed(api().combatPassiveState, inimigo), false);
  assert.doesNotMatch(logText(), /Olhos do Predador/);
});
