/**
 * Testes da LIGAÇÃO do Caçador na loja (store.ts) — Rastro de
 * Sangue (11/12/2026).
 *
 * Decisão do Jota: o Rastro revela o escondido SÓ para o Caçador.
 * Por isso esconder/revelar e a detecção NÃO vão para o log
 * compartilhado (revelaria aos aliados): o registro fica no estado
 * passivo do próprio Caçador e o token da arena só aparece na tela
 * dele (selo RASTRO; mestre vê selo ESCONDIDO). O estado escondido é
 * o mínimo (setCombatHidden, botão do mestre no painel) — o sistema
 * completo de escondido/revelado é o Batedor (nº 21).
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão do
 * Gladiador. D20s determinísticos (11).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { combatIsHidden, classCacadorCanSee } from "./passives/index.ts";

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

function addEnemy(name = "Eco Oco", hp = 100): string {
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

function rastroEntry(cacadorId: string, targetId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === cacadorId && e.id === `class:cacador:rastro:${targetId}`,
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("PvE: escondido a ≤50% HP é registrado só para o Caçador, sem log compartilhado", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido", 100);
  api().startCombat();
  setEnemyHp(inimigo, 50);
  api().setCombatHidden(inimigo, true);

  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), true);
  assert.equal(rastroEntry(cacador, inimigo)?.active, true, "registro no Caçador");
  assert.equal(rastroEntry(aliado, inimigo), undefined, "aliado não ganha registro");
  const cac = api().characters[cacador];
  const ali = api().characters[aliado];
  assert.equal(classCacadorCanSee(api().combatPassiveState, cac, inimigo, 50, 100), true);
  assert.equal(classCacadorCanSee(api().combatPassiveState, ali, inimigo, 50, 100), false, "só pra ele");
  assert.doesNotMatch(logText(), /Rastro|Escondido/, "nada no log compartilhado");
});

test("PvE: escondido acima de 50% não é detectado; ao cair a ≤50% e passar o turno, é", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const inimigo = addEnemy("Escondido", 100);
  api().startCombat();
  api().setCombatHidden(inimigo, true);
  assert.equal(rastroEntry(cacador, inimigo)?.active ?? false, false);

  setEnemyHp(inimigo, 40);
  api().nextTurn(); // rollCombat/nextTurn re-varre o Rastro
  assert.equal(rastroEntry(cacador, inimigo)?.active, true);
});

test("PvE: revelar (sair do esconderijo) desativa o registro; todos voltam a ver", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const aliado = addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido", 100);
  api().startCombat();
  setEnemyHp(inimigo, 30);
  api().setCombatHidden(inimigo, true);
  assert.equal(rastroEntry(cacador, inimigo)?.active, true);

  api().setCombatHidden(inimigo, false);
  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), false);
  assert.equal(rastroEntry(cacador, inimigo)?.active, false);
  assert.equal(
    classCacadorCanSee(api().combatPassiveState, api().characters[aliado], inimigo, 30, 100),
    true,
  );
});

test("PvE: sem Caçador em combate, esconder não cria registro nenhum", () => {
  fresh();
  addChar("Aliado", "guerreiro", 10);
  const inimigo = addEnemy("Escondido", 100);
  api().startCombat();
  setEnemyHp(inimigo, 10);
  api().setCombatHidden(inimigo, true);
  assert.equal(combatIsHidden(api().combatPassiveState, inimigo), true);
  assert.equal(
    api().combatPassiveState.entries.some((e) => e.id.startsWith("class:cacador:rastro:")),
    false,
  );
});

test("PvP: rival personagem escondido a ≤50% HP é detectado só pelo Caçador", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const rival = addChar("Rival", "guerreiro", 15);
  const aliado = addChar("Aliado", "guerreiro", 10);
  api().startCombat();
  const maxHp = finalStats(api().characters[rival]).hp;
  api().patchCharacter(rival, {
    current: { ...api().characters[rival].current, hp: Math.floor(maxHp / 2) },
  });
  api().setCombatHidden(rival, true);

  assert.equal(rastroEntry(cacador, rival)?.active, true);
  const hp = api().characters[rival].current.hp;
  assert.equal(classCacadorCanSee(api().combatPassiveState, api().characters[cacador], rival, hp, maxHp), true);
  assert.equal(classCacadorCanSee(api().combatPassiveState, api().characters[aliado], rival, hp, maxHp), false);
  assert.doesNotMatch(logText(), /Rastro/);
});

test("PvP: rival escondido acima de 50% HP não é detectado", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  const rival = addChar("Rival", "guerreiro", 15);
  api().startCombat();
  api().setCombatHidden(rival, true); // HP cheio
  assert.equal(rastroEntry(cacador, rival)?.active ?? false, false);
});

test("setCombatHidden fora de combate / alvo inexistente não faz nada", () => {
  fresh();
  const cacador = addChar("Caçador", "cacador", 20);
  api().setCombatHidden(cacador, true);
  assert.equal(combatIsHidden(api().combatPassiveState, cacador), false);
  api().startCombat();
  api().setCombatHidden("nao-existe", true);
  assert.equal(combatIsHidden(api().combatPassiveState, "nao-existe"), false);
});
