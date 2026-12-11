/**
 * Testes da mecânica do Bardo — Sinfonia de Almanaque (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): a área de influência é TODOS os aliados —
 * quando o Bardo usa uma habilidade de suporte, TODOS os aliados recebem
 * 1 stack (por 2 turnos), não importa se a skill foi de alvo único ou em
 * área. A aplicação aos aliados vive na loja (store.ts, coberta em
 * store-bardo.test.ts); aqui ficam o corpo (stacks, +1 em todos os
 * atributos por stack, Harmonia aos 3 stacks) e os ganchos da Harmonia
 * nos dois resolvers.
 *
 * Achado no caminho: a Harmonia (+20% dano / +20% resistência) só existia
 * no PvP — o resolveEnemyAttack não tinha o gancho. Ligado junto com a
 * área, no mesmo padrão do Tank/Clérigo/Cryomante/Runomante/Monge.
 *
 * Roda com o loader de alias:
 *   node --test --loader /tmp/alias-loader.mjs scripts/bardo.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as bardoModule from "../src/lib/passives/class-rules-b.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const {
  classBardoOnSupport,
  classBardoHarmoniaDamageMult,
  classBardoHarmoniaDamageTakenMult,
} = bardoModule;

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

function bardoChar() {
  return {
    id: "bardo-1",
    name: "Bardo",
    raceId: "humano",
    classId: "bardo",
    affinityId: "luz",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function guerreiroChar(id = "guerreiro-1") {
  return {
    id,
    name: "Guerreiro",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyTarget() {
  const stats = { hp: 200, mp: 0, est: 0, san: 0, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 200, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function sinfoniaEntry(state, id = "bardo-1") {
  return state.entries.find((e) => e.characterId === id && e.id === "class:bardo:sinfonia");
}

/** Estado com a Harmonia ativa (3 usos de suporte). */
function harmoniaState() {
  const state = { entries: [] };
  const ch = bardoChar();
  classBardoOnSupport(state, ch);
  classBardoOnSupport(state, ch);
  classBardoOnSupport(state, ch);
  return state;
}

describe("classBardoOnSupport (corpo)", () => {
  it("não-Bardo não ganha nada", () => {
    const state = { entries: [] };
    const ch = { ...bardoChar(), classId: "guerreiro" };
    const r = classBardoOnSupport(state, ch);
    assert.equal(r.note, null);
    assert.equal(state.entries.length, 0);
  });

  it("1º uso: stack 1, +1 em todos os atributos, 2 turnos", () => {
    const state = { entries: [] };
    const r = classBardoOnSupport(state, bardoChar());
    const e = sinfoniaEntry(state);
    assert.equal(e.stacks, 1);
    assert.equal(e.turnsRemaining, 2);
    assert.equal(e.active, true);
    assert.equal(r.atk, 1);
    assert.equal(r.atkMgc, 1);
    assert.equal(r.def, 1);
    assert.equal(r.res, 1);
    assert.equal(r.agi, 1);
    assert.equal(r.int, 1);
    assert.equal(r.harmonia, undefined);
    assert.match(r.note, /Sinfonia 1\/3/);
  });

  it("2º uso: stack 2, +2 em todos os atributos", () => {
    const state = { entries: [] };
    const ch = bardoChar();
    classBardoOnSupport(state, ch);
    const r = classBardoOnSupport(state, ch);
    assert.equal(sinfoniaEntry(state).stacks, 2);
    assert.equal(r.atk, 2);
    assert.equal(r.def, 2);
    assert.equal(r.int, 2);
    assert.equal(r.harmonia, undefined);
  });

  it("3º uso: Harmonia ativa, stacks zerados, +3 nos attrs", () => {
    const state = { entries: [] };
    const ch = bardoChar();
    classBardoOnSupport(state, ch);
    classBardoOnSupport(state, ch);
    const r = classBardoOnSupport(state, ch);
    const e = sinfoniaEntry(state);
    assert.equal(r.harmonia, true);
    assert.equal(e.meta.harmonia, true);
    assert.equal(e.stacks, 0);
    assert.equal(e.turnsRemaining, 2);
    assert.equal(r.atk, 3);
    assert.match(r.note, /Harmonia/);
  });

  it("entrada expirada (inativa) limpa a flag de Harmonia ao reativar", () => {
    const state = { entries: [] };
    const ch = bardoChar();
    classBardoOnSupport(state, ch);
    classBardoOnSupport(state, ch);
    classBardoOnSupport(state, ch);
    assert.equal(sinfoniaEntry(state).meta.harmonia, true);
    // Simula a expiração (o tick de turno desativa a entrada).
    sinfoniaEntry(state).active = false;
    const r = classBardoOnSupport(state, ch);
    assert.equal(sinfoniaEntry(state).stacks, 1);
    assert.equal(sinfoniaEntry(state).meta.harmonia, false);
    assert.equal(r.harmonia, undefined);
  });
});

describe("Harmonia (multiplicadores puros)", () => {
  it("sem Harmonia: dano ×1 e dano recebido ×1", () => {
    const state = { entries: [] };
    assert.equal(classBardoHarmoniaDamageMult(state, "bardo-1").mult, 1);
    assert.equal(classBardoHarmoniaDamageTakenMult(state, "bardo-1"), 1);
  });

  it("com Harmonia: +20% de dano (×1,2) e +20% de resistência (×0,8)", () => {
    const state = harmoniaState();
    assert.equal(classBardoHarmoniaDamageMult(state, "bardo-1").mult, 1.2);
    assert.equal(classBardoHarmoniaDamageTakenMult(state, "bardo-1"), 0.8);
  });

  it("Harmonia de outro Bardo não conta", () => {
    const state = harmoniaState();
    assert.equal(classBardoHarmoniaDamageMult(state, "outro-bardo").mult, 1);
    assert.equal(classBardoHarmoniaDamageTakenMult(state, "outro-bardo"), 1);
  });
});

describe("Harmonia nos resolvers (PvP e PvE)", () => {
  it("PvP: aliado dá +20% de dano com Harmonia (resolveAttack)", () => {
    Math.random = () => 0.5; // dado de dano no meio; acerto forçado pelas rolagens
    // ATK 38 (8 base + 30 alocados) → dado 20. No PvP o resolveAttack não
    // distingue lados (pré-existente): a Harmonia vale para atacante E
    // defensor — o líquido é 20 → round(20×0,8)=16 → round(16×1,2)=19.
    // A nota prova o gancho de dano; o líquido prova que os dois valem.
    const atk = { ...guerreiroChar("atk-1"), allocated: { atk: 30 } };
    const def = guerreiroChar("def-1");
    const base = resolveAttack({
      attacker: atk,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      passiveState: { entries: [] },
    });
    assert.equal(base.hit, true);
    assert.equal(base.damage, 20);
    const harm = resolveAttack({
      attacker: atk,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      bardoId: "bardo-1",
      passiveState: harmoniaState(),
    });
    assert.equal(harm.hit, true);
    assert.equal(harm.damage, 19);
    assert.ok(harm.notes.some((n) => n.includes("Harmonia: +20% dano")));
    assert.ok(harm.notes.some((n) => n.includes("Harmonia: −20% dano recebido")));
  });

  it("PvP: aliado sofre 20% menos dano com Harmonia (resolveAttack)", () => {
    Math.random = () => 0.5;
    // Mesmo líquido do teste acima (os dois ganchos valem no PvP); aqui a
    // asserção foca na nota de resistência.
    const atk = { ...guerreiroChar("atk-1"), allocated: { atk: 30 } };
    const def = guerreiroChar("def-1");
    const harm = resolveAttack({
      attacker: atk,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      bardoId: "bardo-1",
      passiveState: harmoniaState(),
    });
    assert.equal(harm.hit, true);
    assert.equal(harm.damage, 19);
    assert.ok(harm.notes.some((n) => n.includes("Harmonia: −20% dano recebido")));
  });

  it("PvE: aliado dá +20% de dano no inimigo com Harmonia (resolveEnemyAttack)", () => {
    Math.random = () => 0.5;
    const atk = guerreiroChar("atk-1");
    const enemy = enemyTarget();
    const base = resolveEnemyAttack({
      attacker: atk,
      defender: enemy,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      passiveState: { entries: [] },
    });
    assert.equal(base.hit, true);
    assert.equal(base.damage, 5);
    const harm = resolveEnemyAttack({
      attacker: atk,
      defender: enemy,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      bardoId: "bardo-1",
      passiveState: harmoniaState(),
    });
    assert.equal(harm.hit, true);
    assert.equal(harm.damage, 6);
    assert.ok(harm.notes.some((n) => n.includes("Harmonia")));
  });

  it("PvE: aliado sofre 20% menos dano do inimigo com Harmonia (resolveEnemyAttack)", () => {
    Math.random = () => 0.5;
    const enemy = enemyTarget();
    const def = guerreiroChar("def-1");
    // Inimigo ATK 20 → dado 11; sem Harmonia 11, com Harmonia round(11×0,8)=9.
    const base = resolveEnemyAttack({
      attacker: enemy,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      passiveState: { entries: [] },
    });
    assert.equal(base.hit, true);
    assert.equal(base.damage, 11);
    const harm = resolveEnemyAttack({
      attacker: enemy,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      bardoId: "bardo-1",
      passiveState: harmoniaState(),
    });
    assert.equal(harm.hit, true);
    assert.equal(harm.damage, 9);
    assert.ok(harm.notes.some((n) => n.includes("Harmonia")));
  });

  it("PvE: sem bardoId, a Harmonia não vale mesmo com a flag ativa", () => {
    Math.random = () => 0.5;
    const enemy = enemyTarget();
    const def = guerreiroChar("def-1");
    const res = resolveEnemyAttack({
      attacker: enemy,
      defender: def,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 10,
      passiveState: harmoniaState(),
    });
    assert.equal(res.damage, 11);
  });
});
