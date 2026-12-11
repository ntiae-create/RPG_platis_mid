/**
 * Testes da LIGAÇÃO do Monge na loja (store.ts) — Disciplina Corporal.
 *
 * Cobre a Meditação como ação de adiar o turno (arma a flag, perde a
 * vez, ataca no fim da rodada com +20% do ATK) e o Estado de Disciplina
 * em combate normal.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita, do Cryomante e do Runomante.
 * Dado determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11);
 * no empate, o desempate físico favorece o Monge (ATK alocado > DEF 0 do
 * alvo) → acerto sempre. Os 5 valores diferentes evitam colisão total
 * nos ids (o `uid` da loja usa Math.random).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function addMonge(name = "Monge"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "monge",
    affinityId: "fogo",
  });
  // AGI 20: primeiro na ordem de turnos. ATK 20: o bônus da Meditação
  // (+20% do ATK) fica >= 4. HP alto para sobreviver ao teste.
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atk: 20, hp: 300 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addAlvo(name = "Alvo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  // HP alto: precisa sobreviver ao ataque adiado (+20% do ATK).
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, hp: 300, agi: 10 } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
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

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

function medEntry(mongeId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === mongeId && e.id === "class:monge:meditacao",
  );
}

function discEntry(mongeId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === mongeId && e.id === "class:monge:disc",
  );
}

function estadoEntry(mongeId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === mongeId && e.id === "class:monge:estado",
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("meditar arma a flag, perde a vez e ataca no fim da rodada (PvE)", () => {
  fresh();
  const monge = addMonge();
  const aliado = addAlvo("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(monge);
  assert.equal(api().combatRound, 1);
  api().selectFighter("defender", enemy);
  const bonus = Math.floor(finalStats(api().characters[monge]).atk * 0.2);
  assert.ok(bonus > 0, "bônus da Meditação precisa ser > 0");
  const hpBefore = api().combatEnemies[enemy].current.hp;

  api().meditateMonge(monge);
  assert.equal(medEntry(monge)?.active, true);
  assert.equal(medEntry(monge)?.meta.targetId, enemy);
  // Perdeu a vez: o turno passou para o aliado, ainda na rodada 1.
  // (Com só 2 participantes o turno do inimigo avança sozinho e o ataque
  // adiado já dispararia dentro do próprio meditateMonge — por isso o
  // aliado no meio: o turno dele não avança sozinho.)
  assert.equal(api().attackerId, aliado);
  assert.equal(api().combatRound, 1);
  assert.match(logText(), /medita — turno adiado/);

  // O aliado passa a vez, o inimigo ataca no próprio turno e, ao virar
  // a rodada, o ataque adiado executa antes do novo turno do Monge.
  advanceTo(monge);
  assert.equal(api().combatRound, 2);
  assert.equal(medEntry(monge)?.active, false);
  const hpAfter = api().combatEnemies[enemy].current.hp;
  assert.ok(hpBefore - hpAfter >= bonus, `perda ${hpBefore - hpAfter} >= bônus ${bonus}`);
  assert.match(logText(), /ataca no fim da rodada \(Meditação/);
});

test("meditar fora da vez não arma nada", () => {
  fresh();
  const monge = addMonge();
  const alvo = addAlvo();
  api().startCombat();
  advanceTo(monge);
  // Passa a vez para o alvo (personagem: o turno dele não avança sozinho).
  api().nextTurn();
  assert.equal(api().attackerId, alvo);
  api().meditateMonge(monge);
  assert.equal(medEntry(monge), undefined);
  assert.equal(api().attackerId, alvo);
});

test("meditar com o Monge congelado não arma nada", () => {
  fresh();
  const monge = addMonge();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(monge);
  api().applyCombatStatusEffect("freeze", monge, { duration: 1, sourceId: enemy });
  api().meditateMonge(monge);
  assert.equal(medEntry(monge), undefined);
  assert.equal(api().attackerId, monge);
});

test("9 ataques no PvE → Estado de Disciplina ativo e stacks zerados", () => {
  fresh();
  const monge = addMonge();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(monge);
  api().selectFighter("defender", enemy);
  for (let i = 0; i < 9; i++) {
    api().rollCombat("physical");
  }
  assert.equal(discEntry(monge)?.stacks, 0);
  assert.equal(estadoEntry(monge)?.active, true);
  assert.equal(estadoEntry(monge)?.turnsRemaining, 2);
});

test("meditar e ataque adiado contra personagem (PvP)", () => {
  fresh();
  const monge = addMonge();
  const alvo = addAlvo();
  api().startCombat();
  advanceTo(monge);
  assert.equal(api().combatRound, 1);
  api().selectFighter("defender", alvo);
  const bonus = Math.floor(finalStats(api().characters[monge]).atk * 0.2);
  const hpBefore = api().characters[alvo].current.hp;

  api().meditateMonge(monge);
  assert.equal(medEntry(monge)?.active, true);
  assert.equal(api().attackerId, alvo);
  assert.equal(api().combatRound, 1);

  // O alvo não ataca sozinho (personagem); avançar vira a rodada.
  advanceTo(monge);
  assert.equal(api().combatRound, 2);
  assert.equal(medEntry(monge)?.active, false);
  const hpAfter = api().characters[alvo].current.hp;
  assert.ok(hpBefore - hpAfter >= bonus, `perda ${hpBefore - hpAfter} >= bônus ${bonus}`);
  assert.match(logText(), /ataca no fim da rodada \(Meditação/);
});

test("virada por pular o inimigo congelado também dispara o ataque adiado", () => {
  fresh();
  const monge = addMonge();
  const aliado = addAlvo("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(monge);
  api().selectFighter("defender", enemy);
  const bonus = Math.floor(finalStats(api().characters[monge]).atk * 0.2);
  const hpBefore = api().combatEnemies[enemy].current.hp;

  api().meditateMonge(monge);
  assert.equal(api().attackerId, aliado);
  // Congela o inimigo: o turno dele é pulado e a rodada vira por ele.
  api().applyCombatStatusEffect("freeze", enemy, { duration: 1, sourceId: monge });
  advanceTo(monge);
  assert.equal(api().combatRound, 2);
  assert.equal(medEntry(monge)?.active, false);
  const hpAfter = api().combatEnemies[enemy].current.hp;
  assert.ok(hpBefore - hpAfter >= bonus, `perda ${hpBefore - hpAfter} >= bônus ${bonus}`);
  assert.match(logText(), /ataca no fim da rodada \(Meditação/);
});
