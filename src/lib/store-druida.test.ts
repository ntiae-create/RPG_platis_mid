/**
 * Testes da LIGAÇÃO do Druida na loja (store.ts) — Comunhão Natural.
 *
 * Cobre o ganho de stack por ataque básico e por skill ofensiva que
 * acerta, o disparo da Comunhão aos 3 stacks (cura 10% do HP máx + 10%
 * do MP máx e +2 INT por 2 turnos, stacks zeram) e o log visível — em
 * PvP e PvE. Um erro não dá stack.
 *
 * Decisão do Jota (11/12/2026): "Natureza" é apenas o nome do stack —
 * não é filtro por afinidade nem lista de skills. Ataques básicos e
 * skills do Druida dão +1 stack. Conta por acerto (mesmo padrão do
 * Monge/Cryomante).
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita, do Cryomante, do Runomante e do Mago
 * (store-mago.test.ts). Dado determinístico: os D20s sempre dão 11
 * (0,50–0,54 → 1+floor(r*20) = 11); no empate, o desempate físico
 * favorece o Druida (ATK alocado > DEF 0 do alvo) → acerto sempre.
 * Os 5 valores diferentes evitam colisão total nos ids (o `uid` da loja
 * usa Math.random).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, Skill } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function makeAttackSkill(): Skill {
  return {
    id: "druida-golpe",
    slot: 0,
    name: "Golpe da Natureza",
    affinity: "terra",
    description: "skill de teste do Druida",
    type: "ataque",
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

function addDruida(name = "Druida"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "druida",
    affinityId: "terra",
  });
  // ATK 8 alocado: no desempate físico (D20s empatados em 11 pelo dado
  // fixo) o Druida vence a DEF do alvo e acerta sempre — mesmo padrão do
  // teste do Mago (que usa ATK MGC 8 no desempate mágico).
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atk: 8 },
    skills: [makeAttackSkill()],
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
  // HP alto: o alvo precisa sobreviver aos ataques do teste (o Guerreiro
  // base tem só 37 de HP e morreria no meio, encerrando o combate).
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

function natEntry(druidaId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === druidaId && e.id === "class:druida:natureza",
  );
}

function natStacks(druidaId: string): number {
  return natEntry(druidaId)?.stacks ?? 0;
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

function setHpMp(id: string, hp: number, mp: number): void {
  const c = api().characters[id];
  api().patchCharacter(id, { current: { ...c.current, hp, mp } });
}

test("ataque básico dá +1 stack por acerto (loja, PvE)", () => {
  fresh();
  const druida = addDruida();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 1);
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 2);
  // Nota: a nota "Natureza N/3" vive em res.notes e a loja não copia
  // res.notes para o combatLog visível (só res.log) — mesmo comportamento
  // do Mago e do Tank (ver Runomante). A nota é coberta no teste de
  // unidade (scripts/druida.test.mjs); a linha da Comunhão (que a loja
  // empurra no res.log) é coberta nos testes abaixo.
});

test("skill ofensiva que acerta dá +1 stack (loja, PvE)", () => {
  fresh();
  const druida = addDruida();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical", "druida-golpe");
  assert.equal(natStacks(druida), 1);
  // (A nota "Natureza 1/3" vive em res.notes, fora do log visível — ver
  // o comentário no teste do ataque básico acima.)
});

test("3 ataques básicos → Comunhão: cura 10% HP/MP, +2 INT por 2 turnos, stacks zeram (PvE)", () => {
  fresh();
  const druida = addDruida();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 2);
  assert.deepEqual(effectsOn(druida), {});

  const ch = api().characters[druida];
  const maxHp = finalStats(ch).hp;
  const maxMp = finalStats(ch).mp;
  // HP/MP baixos para a cura aparecer (o Druida começa cheio).
  setHpMp(druida, 10, 0);
  const hpBefore = 10;
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 0);
  assert.equal(
    api().characters[druida].current.hp,
    hpBefore + Math.floor(maxHp * 0.1),
  );
  assert.equal(api().characters[druida].current.mp, Math.floor(maxMp * 0.1));
  // +2 INT por 2 turnos: status "int" com power 2 (o Bardo usa power 1
  // para +1).
  assert.deepEqual(effectsOn(druida), { int: { duration: 2, power: 2 } });
  assert.match(logText(), /Comunhão com a Natureza/);
});

test("com menos de 3 stacks não dispara a Comunhão (loja, PvE)", () => {
  fresh();
  const druida = addDruida();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  setHpMp(druida, 10, 0);
  api().rollCombat("physical");
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 2);
  assert.equal(api().characters[druida].current.hp, 10);
  assert.equal(api().characters[druida].current.mp, 0);
  assert.deepEqual(effectsOn(druida), {});
  assert.ok(!logText().includes("Comunhão com a Natureza"), "sem 3 stacks, sem Comunhão");
});

test("3 ataques básicos → Comunhão: cura 10% HP/MP, +2 INT por 2 turnos, stacks zeram (PvP)", () => {
  fresh();
  const druida = addDruida();
  const target = addTarget();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 2);

  const ch = api().characters[druida];
  const maxHp = finalStats(ch).hp;
  const maxMp = finalStats(ch).mp;
  setHpMp(druida, 10, 0);
  const hpBefore = api().characters[target].current.hp;
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 0);
  assert.equal(
    api().characters[druida].current.hp,
    10 + Math.floor(maxHp * 0.1),
  );
  assert.equal(api().characters[druida].current.mp, Math.floor(maxMp * 0.1));
  assert.deepEqual(effectsOn(druida), { int: { duration: 2, power: 2 } });
  assert.ok(hpBefore > api().characters[target].current.hp, "o ataque precisa acertar");
  assert.match(logText(), /Comunhão com a Natureza/);
});

test("erro não dá stack (loja, PvE)", () => {
  fresh();
  const druida = addDruida();
  // DEF 50 no inimigo: no empate de D20 (11 a 11) o desempate físico
  // favorece o defensor e o ataque erra.
  const enemy = addEnemy("Eco Oco", 50);
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 0);
  assert.ok(!logText().includes("Natureza"), "sem acerto, sem stack");
});

test("após a Comunhão, o próximo acerto volta a 1/3 (loja, PvE)", () => {
  fresh();
  const druida = addDruida();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(druida);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  api().rollCombat("physical");
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 0);
  assert.match(logText(), /Comunhão com a Natureza/);
  api().rollCombat("physical");
  assert.equal(natStacks(druida), 1);
});
