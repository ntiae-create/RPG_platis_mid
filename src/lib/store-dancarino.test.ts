/**
 * Testes da LIGAÇÃO do Dançarino na loja (store.ts) — Dança da Morte.
 *
 * Cobre o gancho de movimento (mover na arena marca o Passo de Dança),
 * o encadeamento no log visível (1x por turno, após atacar tendo se
 * movido), o reset da flag no início do turno, a ativação da Dança com
 * 3 alvos diferentes no PvE e a imunidade a efeitos que reduzem AGI
 * enquanto a Dança está ativa — em PvP e PvE.
 *
 * Decisões do Jota (11/12/2026): o +2 AGI é pra cada ataque (após mover
 * no turno); "continuar o movimento" é acertar o próximo golpe. O motor
 * não tem limite de 1 ataque/turno e atacar nunca trava o movimento —
 * o encadeamento é o próximo golpe com o +2 AGI, anunciado no log.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Druida, do Monge e do Mago. Dado
 * determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) =
 * 11); no empate, o desempate físico favorece o Dançarino (ATK alocado
 * > DEF 0 do alvo) → acerto sempre.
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

function addDancarino(name = "Dançarino"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "dancarino-de-laminas",
    affinityId: "vento",
  });
  // ATK 8 alocado: no desempate físico (D20s empatados em 11 pelo dado
  // fixo) o Dançarino vence a DEF do alvo e acerta sempre — mesmo padrão
  // do teste do Druida (que usa ATK 8 no desempate).
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atk: 8 },
  });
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
  // HP alto: o alvo precisa sobreviver aos ataques do teste.
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, hp: 300, agi: 10 } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", def = 0): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def, res: 0, agi: 1, int: 0 },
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

function movEntry(dancarinoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === dancarinoId && e.id === "class:danca:movimento",
  );
}

function dancaEntry(dancarinoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === dancarinoId && e.id === "class:danca:hit",
  );
}

function moved(dancarinoId: string): boolean {
  return movEntry(dancarinoId)?.meta?.moved === true;
}

function effectsOn(targetId: string): Record<string, { duration: number | null; power?: number }> {
  const out: Record<string, { duration: number | null; power?: number }> = {};
  for (const e of api().combatStatusEffects) {
    if (e.targetId === targetId && e.stacks > 0) out[e.id] = { duration: e.duration ?? null, power: e.power };
  }
  return out;
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function countInLog(re: RegExp): number {
  return (logText().match(re) ?? []).length;
}

function moveOneCell(id: string): void {
  const pos = api().combatPositions[id];
  assert.ok(pos, "o Dançarino precisa ter posição na arena");
  api().moveCombatParticipant(id, pos.x + 1, pos.y);
}

function activateDanca(dancarinoId: string, enemyIds: string[]): void {
  for (const enemyId of enemyIds) {
    api().selectFighter("defender", enemyId);
    api().rollCombat("physical");
  }
  assert.equal(dancaEntry(dancarinoId)?.active, true);
  assert.equal(dancaEntry(dancarinoId)?.meta?.danca, true);
}

test("mover na arena marca o Passo de Dança (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  assert.equal(moved(dancarino), false);
  const before = api().combatMovement[dancarino];
  moveOneCell(dancarino);
  assert.equal(moved(dancarino), true);
  assert.equal(api().combatMovement[dancarino], (before ?? 5) - 1);
  void enemy;
});

test("movimento de 0 casas não marca o Passo de Dança (loja)", () => {
  fresh();
  const dancarino = addDancarino();
  addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  const pos = api().combatPositions[dancarino];
  api().moveCombatParticipant(dancarino, pos.x, pos.y);
  assert.equal(movEntry(dancarino), undefined);
  assert.equal(moved(dancarino), false);
});

test("mover e atacar → linha de encadeamento no log visível, 1x por turno (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  moveOneCell(dancarino);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.match(logText(), /encadeamento/);
  assert.equal(countInLog(/encadeamento/g), 1);
  // 2º golpe no mesmo turno: ainda é o golpe encadeado, mas a linha não
  // se repete (a flag `chained` já foi marcada).
  api().rollCombat("physical");
  assert.equal(countInLog(/encadeamento/g), 1);
});

test("atacar sem mover → sem encadeamento (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.ok(!logText().includes("encadeamento"), "sem mover, sem encadeamento");
});

test("no próximo turno a flag do Passo de Dança some (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  moveOneCell(dancarino);
  assert.equal(moved(dancarino), true);
  // Roda o turno (inimigo) e volta para o Dançarino: o início do turno
  // dele limpa `moved`/`chained`.
  api().nextTurn();
  advanceTo(dancarino);
  assert.equal(moved(dancarino), false);
  // E sem mover de novo, atacar não encadeia.
  const enemyId = Object.keys(api().combatEnemies)[0];
  api().selectFighter("defender", enemyId);
  api().rollCombat("physical");
  assert.ok(!logText().includes("encadeamento"));
});

test("3 alvos diferentes → Dança ativa (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  const e1 = addEnemy("Eco Oco");
  const e2 = addEnemy("Devorador");
  const e3 = addEnemy("Oráculo");
  api().startCombat();
  advanceTo(dancarino);
  activateDanca(dancarino, [e1, e2, e3]);
  assert.equal(dancaEntry(dancarino)?.turnsRemaining, 2);
});

test("com Dança ativa, Lentidão/Frio/Resfriado não aplicam; Queimadura aplica (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  const e1 = addEnemy("Eco Oco");
  const e2 = addEnemy("Devorador");
  const e3 = addEnemy("Oráculo");
  api().startCombat();
  advanceTo(dancarino);
  activateDanca(dancarino, [e1, e2, e3]);

  assert.equal(api().applyCombatStatusEffect("slow", dancarino), false);
  assert.equal(effectsOn(dancarino).slow, undefined);
  assert.match(logText(), /imune a Lentidão/);

  assert.equal(api().applyCombatStatusEffect("cold", dancarino), false);
  assert.equal(effectsOn(dancarino).cold, undefined);
  assert.match(logText(), /imune a Frio/);

  assert.equal(api().applyCombatStatusEffect("resfriado", dancarino), false);
  assert.equal(effectsOn(dancarino).resfriado, undefined);
  assert.match(logText(), /imune a Resfriado/);

  // Queimadura não reduz AGI — a imunidade da Dança não a bloqueia.
  assert.equal(api().applyCombatStatusEffect("burn", dancarino), true);
  assert.ok(effectsOn(dancarino).burn, "Queimadura aplica normalmente");
});

test("sem Dança, Lentidão aplica normalmente (loja, PvE)", () => {
  fresh();
  const dancarino = addDancarino();
  addEnemy();
  api().startCombat();
  advanceTo(dancarino);
  assert.equal(dancaEntry(dancarino)?.active ?? false, false);
  assert.equal(api().applyCombatStatusEffect("slow", dancarino), true);
  assert.ok(effectsOn(dancarino).slow, "Lentidão aplica sem a Dança");
  assert.ok(!logText().includes("imune a Lentidão"));
});

test("mover e atacar → encadeamento no log visível (loja, PvP)", () => {
  fresh();
  const dancarino = addDancarino();
  const target = addTarget();
  api().startCombat();
  advanceTo(dancarino);
  moveOneCell(dancarino);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.match(logText(), /encadeamento/);
});
