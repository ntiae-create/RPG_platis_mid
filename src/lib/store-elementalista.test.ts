/**
 * Testes da LIGAÇÃO do Elementalista na loja (store.ts) — efeitos
 * simultâneos de duas afinidades.
 *
 * Decisão do Jota (11/12/2026): os efeitos são os mesmos do Mago — só
 * visuais, sem duração e sem debuff mecânico. Ao usar uma skill de
 * afinidade, o log visível mostra juntos o efeito da afinidade atual e
 * o da anterior ("efeitos simultâneos — Molhado + Queimadura").
 *
 * Também cobre o conserto do bug conhecido: a loja passava
 * atk.affinityId (constante do personagem) em vez de skill.affinity —
 * a sequência travava na primeira afinidade e o +10%/Convergência
 * nunca avançavam (mesmo bug corrigido no Mago e no Runomante). O
 * personagem aqui é de Fogo e as skills são de outras afinidades:
 * se a afinidade viesse do personagem, só apareceria Queimadura.
 *
 * Roda com o loader de alias, mesmo padrão dos testes do Mago:
 *   node --test --loader /tmp/alias-loader.mjs src/lib/store-elementalista.test.ts
 * Dado
 * determinístico: os D20s sempre dão 11 e o desempate mágico favorece
 * o Elementalista (ATK MGC alocado > RES 0 do alvo).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Skill, SkillAffinity } from "../data/types.ts";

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
    id: "elem-" + affinity,
    slot: (index % 4) as 0 | 1 | 2 | 3,
    name: "Elemento " + affinity,
    affinity,
    description: "skill de teste do Elementalista",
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

function addElementalista(name = "Elementalista"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "elementalista",
    // Afinidade do personagem é Fogo de propósito: os visuais têm que
    // vir da afinidade DA SKILL, não desta.
    affinityId: "fogo",
  });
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
    stats: { hp: 500, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp: 500, mp: 0, est: 0, san: 50 },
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

function convEntry(id: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === id && e.id === "class:elem:conv",
  );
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

test("PvE: skill mostra atual + anterior no log, sem status no inimigo (afinidade da skill)", () => {
  fresh();
  const elem = addElementalista();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(elem);
  api().selectFighter("defender", enemy);

  // Personagem de Fogo usando skill de Água: visual é Molhado (da
  // skill), não Queimadura (do personagem) — prova o conserto do bug.
  api().rollCombat("magical", "elem-agua");
  assert.match(logText(), /efeitos simultâneos — Molhado/);
  assert.ok(!logText().includes("Queimadura"), "não pode vir do personagem");
  assert.equal(convEntry(elem)?.meta.last, "agua");
  assert.equal(convEntry(elem)?.meta.chain, 1);

  // Segunda skill, outra afinidade: os dois visuais juntos.
  api().rollCombat("magical", "elem-terra");
  assert.match(logText(), /efeitos simultâneos — Lentidão \+ Molhado/);
  assert.equal(convEntry(elem)?.meta.chain, 2);

  // Só visual: nenhum status aplicado no inimigo.
  assert.deepEqual(effectsOn(enemy), {});
});

test("PvP: skill mostra atual + anterior no log, sem status no defensor", () => {
  fresh();
  const elem = addElementalista();
  const target = addTarget();
  api().startCombat();
  advanceTo(elem);
  api().selectFighter("defender", target);

  api().rollCombat("magical", "elem-vento");
  assert.match(logText(), /efeitos simultâneos — Rajada/);
  api().rollCombat("magical", "elem-luz");
  assert.match(logText(), /efeitos simultâneos — Clarão \+ Rajada/);
  assert.deepEqual(effectsOn(target), {});
});

test("mesma afinidade duas vezes mostra um visual só (não duplica)", () => {
  fresh();
  const elem = addElementalista();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(elem);
  api().selectFighter("defender", enemy);

  api().rollCombat("magical", "elem-trevas");
  api().rollCombat("magical", "elem-trevas");
  assert.ok(!logText().includes("Escuridão + Escuridão"));
  assert.match(logText(), /efeitos simultâneos — Escuridão/);
  assert.equal(convEntry(elem)?.meta.chain, 0);
});

test("4 afinidades diferentes consecutivas ativam a Convergência com o par visual (PvE)", () => {
  fresh();
  const elem = addElementalista();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(elem);
  api().selectFighter("defender", enemy);

  for (const aff of ["fogo", "agua", "terra", "vento"] as SkillAffinity[]) {
    api().rollCombat("magical", "elem-" + aff);
  }
  assert.match(logText(), /Convergência 2 turnos \+20%/);
  assert.match(logText(), /efeitos simultâneos — Rajada \+ Lentidão/);
  // Sequência resetada após a Convergência; última afinidade lembrada.
  assert.equal(convEntry(elem)?.meta.chain, 0);
  assert.equal(convEntry(elem)?.meta.last, "vento");
  assert.deepEqual(effectsOn(enemy), {});
});

test("ataque básico (sem skill) não mostra visual nem avança a sequência", () => {
  fresh();
  const elem = addElementalista();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(elem);
  api().selectFighter("defender", enemy);

  api().rollCombat("magical", "elem-fogo");
  const before = logText();
  api().rollCombat("magical");
  assert.equal(convEntry(elem)?.meta.chain, 1);
  assert.equal(convEntry(elem)?.meta.last, "fogo");
  const visualLines = logText().split("\n").filter((l) => l.includes("efeitos simultâneos"));
  assert.equal(visualLines.length, 1);
  assert.ok(before.includes("efeitos simultâneos — Queimadura"));
});
