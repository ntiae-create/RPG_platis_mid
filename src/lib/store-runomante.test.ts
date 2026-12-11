/**
 * Testes da LIGAÇÃO do Runomante na loja (store.ts) — Runa Primordial.
 *
 * Cobre o gancho de skill (cada skill de afinidade diferente da anterior
 * concede +1 runa), o primed aos 8 stacks e o consumo do Efeito da Morte
 * no próximo ataque.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita e do Cryomante (store-cryomante.test.ts).
 * Dado determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11);
 * no empate, o desempate mágico favorece o Runomante (ATK MGC alocado >
 * RES 0 do alvo) → acerto sempre. Os 5 valores diferentes evitam colisão
 * total nos ids (o `uid` da loja usa Math.random).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, Skill, SkillAffinity } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

const AFFINITIES: SkillAffinity[] = [
  "fogo",
  "agua",
  "terra",
  "vento",
  "luz",
  "trevas",
  "fisico",
  "magico",
];

function makeSkill(affinity: SkillAffinity, index: number): Skill {
  return {
    id: "runo-" + affinity,
    slot: (index % 4) as 0 | 1 | 2 | 3,
    name: "Runa " + affinity,
    affinity,
    description: "skill de teste do Runomante",
    type: "ataque-magico",
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
  };
}

function addRuno(name = "Runo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "runomante",
    affinityId: "fogo",
  });
  // ATK MGC 8 alocado: no desempate mágico (D20s empatados em 11 pelo dado
  // fixo) o Runomante vence o RES do alvo e acerta sempre — mesmo padrão
  // do teste do Cryomante.
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atkMgc: 8 },
    skills: AFFINITIES.map((aff, i) => makeSkill(aff, i)),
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
  // HP alto: o alvo precisa sobreviver às 8 skills do teste (o Guerreiro
  // base tem só 37 de HP e morreria no meio, encerrando o combate).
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

function runeEntry(runoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === runoId && e.id === "class:runomante:runa",
  );
}

function runeStacks(runoId: string): number {
  return runeEntry(runoId)?.stacks ?? 0;
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("skill de afinidade diferente acumula; mesma afinidade não (loja, PvE)", () => {
  fresh();
  const runo = addRuno();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(runo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical", "runo-fogo");
  assert.equal(runeStacks(runo), 1);
  assert.match(logText(), /Runa 1\/8/);
  api().rollCombat("magical", "runo-fogo");
  assert.equal(runeStacks(runo), 1);
  api().rollCombat("magical", "runo-agua");
  assert.equal(runeStacks(runo), 2);
  assert.match(logText(), /Runa 2\/8/);
});

test("8 skills de afinidades diferentes → primed; próximo ataque consome o Efeito da Morte (PvE)", () => {
  fresh();
  const runo = addRuno();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(runo);
  api().selectFighter("defender", enemy);
  for (const aff of AFFINITIES) {
    api().rollCombat("magical", "runo-" + aff);
  }
  assert.equal(runeStacks(runo), 8);
  assert.equal(runeEntry(runo)?.meta.primed, true);
  assert.match(logText(), /Efeito da Morte/);
  // Próximo ataque (básico) consome: 30% do HP atual do alvo + dano base.
  const hpBefore = api().combatEnemies[enemy].current.hp;
  const bonus = Math.floor(hpBefore * 0.3);
  assert.ok(hpBefore > bonus, "inimigo precisa sobreviver às 8 skills");
  api().rollCombat("magical");
  // A nota "Efeito da Morte +N" vive só no `notes` do resolver (mesmo
  // padrão do Mago/Tank — a loja não copia `notes` para o log visível);
  // o que prova o consumo aqui é o reset das runas + a perda de HP.
  assert.equal(runeStacks(runo), 0);
  assert.equal(runeEntry(runo)?.meta.primed, false);
  const hpAfter = api().combatEnemies[enemy].current.hp;
  assert.ok(hpBefore - hpAfter >= bonus, `perda ${hpBefore - hpAfter} >= bônus ${bonus}`);
});

test("8 skills → primed; próximo ataque consome o Efeito da Morte (PvP)", () => {
  fresh();
  const runo = addRuno();
  const target = addTarget();
  api().startCombat();
  advanceTo(runo);
  api().selectFighter("defender", target);
  for (const aff of AFFINITIES) {
    api().rollCombat("magical", "runo-" + aff);
  }
  assert.equal(runeStacks(runo), 8);
  assert.equal(runeEntry(runo)?.meta.primed, true);
  const hpBefore = api().characters[target].current.hp;
  const bonus = Math.floor(hpBefore * 0.3);
  api().rollCombat("magical");
  // (Nota do resolver não chega ao log visível — ver o teste de PvE.)
  assert.equal(runeStacks(runo), 0);
  const hpAfter = api().characters[target].current.hp;
  assert.ok(hpBefore - hpAfter >= bonus, `perda ${hpBefore - hpAfter} >= bônus ${bonus}`);
});

test("Runomante sem skill usada não acumula runa (ataque básico não conta)", () => {
  fresh();
  const runo = addRuno();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(runo);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical");
  api().rollCombat("magical");
  assert.equal(runeStacks(runo), 0);
  assert.equal(runeEntry(runo), undefined);
});
