/**
 * Testes da LIGAÇÃO do Cryomante na loja (store.ts) — Coração Glacial.
 *
 * Cobre o consumo do applyFreeze (freeze 1 turno + janela de Resfriado),
 * o turno pulado do congelado, a transição freeze → Resfriado em nextTurn
 * e o bloqueio de novo Congelamento durante o Resfriado.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita (store-rita-wiring.test.ts).
 * Dado determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11);
 * no empate, o desempate mágico favorece o Cryomante (ATK MGC > RES 0 do
 * inimigo) → acerto sempre. Os 5 valores diferentes evitam colisão total
 * nos ids (o `uid` da loja usa Math.random).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter } from "./stats.ts";
import type { Character } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function addCryo(
  name = "Crio",
  affinityId: Character["affinityId"] = "agua",
): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "cryomante",
    affinityId,
  });
  // ATK MGC 8 alocado: no desempate mágico (D20s empatados em 11 pelo dado
  // fixo) o Cryomante vence o RES do alvo e acerta sempre — sem ele, o
  // guerreiro venceria o empate e os 3 acertos virariam 3 erros.
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi: 20, atkMgc: 8 } });
  return ch.id;
}

function addTarget(name = "Alvo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi: 10 } });
  return ch.id;
}

function addEnemy(name = "Eco Oco"): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp: 200, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function startBattle(): { cryo: string; enemy: string } {
  const cryo = addCryo();
  const enemy = addEnemy();
  api().startCombat();
  assert.equal(api().combatActive, true);
  return { cryo, enemy };
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

function freezeOn(targetId: string) {
  return api().combatStatusEffects.find(
    (e) => e.id === "freeze" && e.targetId === targetId && e.stacks > 0,
  );
}

function resfriadoOn(targetId: string) {
  return api().combatStatusEffects.find(
    (e) => e.id === "resfriado" && e.targetId === targetId && e.stacks > 0,
  );
}

function resfriadoEntry(targetId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === targetId && e.id === "class:cryomante:resfriado",
  );
}

function congStacks(cryoId: string): number {
  return (
    api().combatPassiveState.entries.find(
      (e) => e.id === "class:cryomante:cong:" + cryoId,
    )?.stacks ?? 0
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("3 acertos do Cryomante congelam o inimigo por 1 turno (PvE)", () => {
  fresh();
  const { cryo, enemy } = startBattle();
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  assert.equal(freezeOn(enemy), undefined);
  assert.equal(congStacks(cryo), 1);
  api().rollCombat("magical");
  assert.equal(freezeOn(enemy), undefined);
  assert.equal(congStacks(cryo), 2);
  api().rollCombat("magical");
  const fr = freezeOn(enemy);
  assert.ok(fr);
  assert.equal(fr.duration, 1);
  assert.equal(fr.sourceId, cryo);
  assert.equal(congStacks(cryo), 0);
  const entry = resfriadoEntry(enemy);
  assert.ok(entry?.active);
});

test("3 acertos do Cryomante congelam o personagem por 1 turno (PvP)", () => {
  fresh();
  const cryo = addCryo();
  const target = addTarget();
  api().startCombat();
  advanceTo(cryo);
  api().selectFighter("defender", target);
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.equal(freezeOn(target), undefined);
  api().rollCombat("magical");
  const fr = freezeOn(target);
  assert.ok(fr);
  assert.equal(fr.duration, 1);
  assert.equal(fr.sourceId, cryo);
  assert.ok(resfriadoEntry(target)?.active);
});

test("alvo congelado não age; ao fim do Congelamento entra em Resfriado", () => {
  fresh();
  const { cryo, enemy } = startBattle();
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.ok(freezeOn(enemy));
  // Avança o turno: o inimigo congelado é pulado e o freeze expira.
  api().nextTurn();
  assert.match(logText(), /não pode agir/);
  assert.equal(freezeOn(enemy), undefined);
  const resf = resfriadoOn(enemy);
  assert.ok(resf);
  assert.equal(resf.duration, 2);
  assert.equal(resf.stacks, 1);
  assert.match(logText(), /entra em Resfriado/);
  // Resfriado dura 2 turnos do alvo e depois some.
  let guard = 0;
  while (resfriadoOn(enemy) && guard++ < 20) api().nextTurn();
  assert.equal(resfriadoOn(enemy), undefined);
});

test("rollCombat com o atacante congelado é bloqueado (não rola dano)", () => {
  fresh();
  const { cryo, enemy } = startBattle();
  advanceTo(cryo);
  assert.equal(
    api().applyCombatStatusEffect("freeze", cryo, { duration: 1, sourceId: enemy }),
    true,
  );
  const enemyHp = api().combatEnemies[enemy].current.hp;
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  assert.match(logText(), /não pode agir/);
  assert.equal(api().combatEnemies[enemy].current.hp, enemyHp);
});

test("durante o Resfriado não acumula Congelamento; depois dele congela de novo", () => {
  fresh();
  const { cryo, enemy } = startBattle();
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.ok(freezeOn(enemy));
  api().nextTurn(); // freeze expira → Resfriado
  assert.ok(resfriadoOn(enemy));
  // 3 acertos durante o Resfriado: nada acumula, nada congela.
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.equal(freezeOn(enemy), undefined);
  assert.equal(congStacks(cryo), 0);
  // Espera o Resfriado acabar e congela de novo.
  let guard = 0;
  while (resfriadoOn(enemy) && guard++ < 20) api().nextTurn();
  assert.equal(resfriadoOn(enemy), undefined);
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.ok(freezeOn(enemy));
});

test("Cryomante de outra afinidade não congela (só Água ou Vento)", () => {
  fresh();
  const cryo = addCryo("Crio", "fogo");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(cryo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.equal(freezeOn(enemy), undefined);
  assert.equal(congStacks(cryo), 0);
});
