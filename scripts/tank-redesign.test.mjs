/**
 * Testes do redesenho da passiva do Tank — Muralha (11/12/2026).
 * Importa o código REAL: a função pura do payload gerado
 * (src/lib/passives/class-rules-a.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita — ver
 * conserto-passivas-classes.md §10):
 *   node --test --loader /tmp/alias-loader.mjs scripts/tank-redesign.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as tankModule from "../src/lib/passives/class-rules-a.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";
import { finalStats } from "../src/lib/stats.ts";

const { classTankDamageTakenMult } = tankModule;

function tankChar(hp) {
  return {
    id: "tank-1",
    name: "Tanque",
    raceId: "humano",
    classId: "tank",
    brasaoXp: 0,
    equipment: {},
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}

function attackerChar() {
  return {
    id: "atk-1",
    name: "Atacante",
    raceId: "humano",
    classId: "guerreiro",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyAttacker() {
  const stats = { hp: 30, mp: 0, est: 0, san: 0, atk: 10, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 30, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Tank — Muralha: tiers do multiplicador (função real)", () => {
  const MAX = 100;

  it("HP 100% → dano cheio (×1)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(100), MAX), 1);
  });

  it("HP 80% → dano cheio (×1)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(80), MAX), 1);
  });

  it("HP 51% → dano cheio (×1)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(51), MAX), 1);
  });

  it("fronteira: exatamente 50% → dano cheio (×1)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(50), MAX), 1);
  });

  it("HP 49% → metade (×0,5)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(49), MAX), 0.5);
  });

  it("HP 40% → metade (×0,5)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(40), MAX), 0.5);
  });

  it("HP 26% → metade (×0,5)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(26), MAX), 0.5);
  });

  it("fronteira: exatamente 25% → metade (×0,5)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(25), MAX), 0.5);
  });

  it("HP 24% → um quarto (×0,25)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(24), MAX), 0.25);
  });

  it("HP 20% → um quarto (×0,25)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(20), MAX), 0.25);
  });

  it("HP 1% → um quarto (×0,25)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(1), MAX), 0.25);
  });

  it("Tank morto (HP 0) → ×1 (não recebe dano)", () => {
    assert.equal(classTankDamageTakenMult(tankChar(0), MAX), 1);
  });

  it("não-Tank com pouco HP → ×1", () => {
    const guerreiro = { ...tankChar(10), classId: "guerreiro" };
    assert.equal(classTankDamageTakenMult(guerreiro, MAX), 1);
  });

  it("HP máximo inválido → ×1", () => {
    assert.equal(classTankDamageTakenMult(tankChar(10), 0), 1);
  });

  it("aura de +3 DEF não existe mais", () => {
    assert.equal("classTankAllyDefBonus" in tankModule, false);
    assert.equal(typeof tankModule.classTankAllyDefBonus, "undefined");
  });
});

describe("Tank — aplicação do dano (Math.round, como nos call sites)", () => {
  it("10 de dano com HP 40% → 5", () => {
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(40), 100)), 5);
  });

  it("7 de dano com HP 20% → 2 (arredonda 1,75)", () => {
    assert.equal(Math.round(7 * classTankDamageTakenMult(tankChar(20), 100)), 2);
  });

  it("10 de dano com HP 100% → 10", () => {
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(100), 100)), 10);
  });

  it("10 de dano com HP exatamente 50% → 10", () => {
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(50), 100)), 10);
  });

  it("10 de dano com HP exatamente 25% → 5", () => {
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(25), 100)), 5);
  });

  it("parcela assumida (Muralha): 10 com HP 20% → 3; 10 com HP 40% → 5", () => {
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(20), 100)), 3); // Math.round(2,5) = 3
    assert.equal(Math.round(10 * classTankDamageTakenMult(tankChar(40), 100)), 5);
  });
});

describe("Tank — gancho no PvE (resolveEnemyAttack, código real)", () => {
  it("Tank com HP cheio sofre o dano cheio, sem nota Muralha", () => {
    Math.random = () => 0.9; // damageDie = 1 + floor(0,9 × 10) = 10
    const maxHp = finalStats(tankChar(100)).hp;
    const res = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: tankChar(maxHp),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(res.hit, true);
    assert.equal(res.damage, 10);
    assert.equal(res.notes.some((n) => n.includes("Muralha")), false);
  });

  it("Tank com HP 40% sofre metade, com nota Muralha −50%", () => {
    Math.random = () => 0.9;
    const maxHp = finalStats(tankChar(100)).hp;
    const res = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: tankChar(Math.floor(maxHp * 0.4)),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(res.hit, true);
    assert.equal(res.damage, 5);
    assert.equal(res.notes.some((n) => n.includes("Muralha: −50%")), true);
  });

  it("Tank com HP 20% sofre um quarto, com nota Muralha −75%", () => {
    Math.random = () => 0.9;
    const maxHp = finalStats(tankChar(100)).hp;
    const res = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: tankChar(Math.floor(maxHp * 0.2)),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(res.hit, true);
    assert.equal(res.damage, 3); // Math.round(10 × 0,25) = 3
    assert.equal(res.notes.some((n) => n.includes("Muralha: −75%")), true);
  });
});

describe("Tank — gancho no PvP (resolveAttack, código real)", () => {
  it("Tank com HP 40% sofre metade do dano do Tank com HP cheio", () => {
    Math.random = () => 0.9; // mesmo dado nas duas rolagens
    const maxHp = finalStats(tankChar(100)).hp;
    const base = { attacker: attackerChar(), kind: "physical", attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] } };
    const full = resolveAttack({ ...base, defender: tankChar(maxHp) });
    const low = resolveAttack({ ...base, defender: tankChar(Math.floor(maxHp * 0.4)) });
    assert.equal(full.hit, true);
    assert.equal(low.hit, true);
    assert.equal(low.damage, Math.round(full.damage * 0.5));
    assert.equal(full.notes.some((n) => n.includes("Muralha")), false);
    assert.equal(low.notes.some((n) => n.includes("Muralha: −50%")), true);
  });
});
