/**
 * Testes da LIGAÇÃO do Mago na loja (store.ts) — Octagrama Arcano, efeito
 * visual da afinidade do próprio Mago.
 *
 * Cobre o gancho de skill (cada skill de afinidade diferente da anterior
 * concede +1 stack — a afinidade é a DA SKILL, não a do personagem),
 * o primed aos 8 stacks e o consumo no próximo ataque mágico: +50% de
 * dano mágico, restauração de 100% do MP e o visual (um único efeito: o
 * da afinidade do Mago — Fogo → Queimadura, Água → Molhado etc.), sem
 * duração e sem debuff mecânico (decisão do Jota, 11/12/2026 — com os 8
 * efeitos o Mago ficava muito forte; depois, correção: não os 8 visuais,
 * só o da afinidade do Mago).
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita, do Cryomante e do Runomante
 * (store-runomante.test.ts). Dado determinístico: os D20s sempre dão 11
 * (0,50–0,54 → 1+floor(r*20) = 11); no empate, o desempate mágico
 * favorece o Mago (ATK MGC alocado > RES 0 do alvo) → acerto sempre.
 * Os 5 valores diferentes evitam colisão total nos ids (o `uid` da loja
 * usa Math.random).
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

/** O efeito visual do Mago de afinidade Fogo (estágio 1 do Platis_Raizes). */
const EXPECTED_VISUAL = "Queimadura";
/** Os outros 7 efeitos visuais — nenhum deles pode aparecer no log. */
const OTHER_VISUALS = ["Molhado", "Lentidão", "Rajada", "Clarão", "Escuridão", "Impacto", "Centelha"];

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
    id: "mago-" + affinity,
    slot: (index % 4) as 0 | 1 | 2 | 3,
    name: "Octagrama " + affinity,
    affinity,
    description: "skill de teste do Mago",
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

function addMago(name = "Mago", affinityId: SkillAffinity = "fogo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "mago",
    affinityId,
  });
  // ATK MGC 8 alocado: no desempate mágico (D20s empatados em 11 pelo dado
  // fixo) o Mago vence o RES do alvo e acerta sempre — mesmo padrão do
  // teste do Cryomante.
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

function octagramaEntry(magoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === magoId && e.id === "class:mago:octagrama",
  );
}

function octagramaStacks(magoId: string): number {
  return octagramaEntry(magoId)?.stacks ?? 0;
}

function effectsOn(targetId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of api().combatStatusEffects) {
    if (e.targetId === targetId && e.stacks > 0) out[e.id] = e.duration ?? 0;
  }
  return out;
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function setMp(id: string, mp: number): void {
  const c = api().characters[id];
  api().patchCharacter(id, { current: { ...c.current, mp } });
}

test("skill de afinidade diferente acumula; mesma afinidade não (loja, PvE)", () => {
  fresh();
  const mago = addMago();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", enemy);
  api().rollCombat("magical", "mago-fogo");
  assert.equal(octagramaStacks(mago), 1);
  assert.match(logText(), /Octagrama Arcano: 1\/8/);
  api().rollCombat("magical", "mago-fogo");
  assert.equal(octagramaStacks(mago), 1);
  api().rollCombat("magical", "mago-agua");
  assert.equal(octagramaStacks(mago), 2);
  assert.match(logText(), /Octagrama Arcano: 2\/8/);
});

test("8 skills → primed; próximo ataque mágico mostra só o visual da afinidade + restaura MP (PvE)", () => {
  fresh();
  const mago = addMago();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", enemy);
  for (const aff of AFFINITIES) api().rollCombat("magical", "mago-" + aff);
  assert.equal(octagramaStacks(mago), 8);
  assert.equal(octagramaEntry(mago)?.meta.primed, true);
  assert.match(logText(), /Octagrama Arcano: 8\/8/);

  const maxMp = finalStats(api().characters[mago]).mp;
  setMp(mago, 0);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  api().rollCombat("magical");
  // Visual só, sem debuff: nenhum status no inimigo.
  assert.deepEqual(effectsOn(enemy), {});
  assert.equal(api().characters[mago].current.mp, maxMp);
  assert.equal(octagramaStacks(mago), 0);
  assert.equal(octagramaEntry(mago)?.meta.primed, false);
  assert.ok(hpBefore > api().combatEnemies[enemy].current.hp, "o ataque precisa acertar");
  // O visual aparece no log visível (entrada passive do res.log).
  assert.match(logText(), new RegExp(`Octagrama Arcano — ${EXPECTED_VISUAL}`));
  for (const other of OTHER_VISUALS) assert.ok(!logText().includes(other), `não pode mostrar ${other}`);
  // Nota: a nota do resolver ("+ efeito visual...") vive em res.notes e a
  // loja não copia res.notes para o combatLog visível (só res.log) —
  // mesmo comportamento do Mago e do Tank (ver Runomante). A nota é
  // coberta no teste de unidade (scripts/mago.test.mjs).
});

test("o visual é o da afinidade do Mago — Água mostra Molhado, não Queimadura (PvE)", () => {
  fresh();
  const mago = addMago("Mago", "agua");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", enemy);
  for (const aff of AFFINITIES) api().rollCombat("magical", "mago-" + aff);
  assert.equal(octagramaEntry(mago)?.meta.primed, true);
  api().rollCombat("magical");
  assert.deepEqual(effectsOn(enemy), {});
  assert.match(logText(), /Octagrama Arcano — Molhado/);
  assert.ok(!logText().includes("Queimadura"), "não pode mostrar o efeito de outra afinidade");
});

test("8 skills → primed; próximo ataque mágico mostra só o visual da afinidade + restaura MP (PvP)", () => {
  fresh();
  const mago = addMago();
  const target = addTarget();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", target);
  for (const aff of AFFINITIES) api().rollCombat("magical", "mago-" + aff);
  assert.equal(octagramaStacks(mago), 8);
  assert.equal(octagramaEntry(mago)?.meta.primed, true);

  const maxMp = finalStats(api().characters[mago]).mp;
  setMp(mago, 0);
  const hpBefore = api().characters[target].current.hp;
  api().rollCombat("magical");
  assert.deepEqual(effectsOn(target), {});
  assert.equal(api().characters[mago].current.mp, maxMp);
  assert.equal(octagramaStacks(mago), 0);
  assert.equal(octagramaEntry(mago)?.meta.primed, false);
  assert.ok(hpBefore > api().characters[target].current.hp, "o ataque precisa acertar");
  assert.match(logText(), new RegExp(`Octagrama Arcano — ${EXPECTED_VISUAL}`));
  for (const other of OTHER_VISUALS) assert.ok(!logText().includes(other), `não pode mostrar ${other}`);
});

test("ataque físico primed não consome o Octagrama (loja, PvE)", () => {
  fresh();
  const mago = addMago();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", enemy);
  for (const aff of AFFINITIES) api().rollCombat("magical", "mago-" + aff);
  assert.equal(octagramaEntry(mago)?.meta.primed, true);
  api().rollCombat("physical");
  assert.equal(octagramaStacks(mago), 8);
  assert.equal(octagramaEntry(mago)?.meta.primed, true);
  assert.deepEqual(effectsOn(enemy), {});
  assert.ok(!logText().includes("Queimadura"), "sem consumo, sem visual");
  assert.ok(!logText().includes("MP restaurado"), "sem consumo, sem MP");
});

test("sem primed, ataque mágico não mostra visual nem restaura MP (loja, PvE)", () => {
  fresh();
  const mago = addMago();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(mago);
  api().selectFighter("defender", enemy);
  setMp(mago, 0);
  api().rollCombat("magical");
  assert.deepEqual(effectsOn(enemy), {});
  assert.equal(api().characters[mago].current.mp, 0);
  assert.equal(octagramaStacks(mago), 0);
  assert.ok(!logText().includes("Queimadura"), "sem consumo, sem visual");
});
