/**
 * Testes da mecânica do Runomante — Runa Primordial (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): cada runa é um stack, bônus de +2% de
 * dano por runa (máx. +16% com as 8); Efeito da Morte no próximo ataque
 * ou habilidade (30% do HP atual do alvo, consome as 8 runas).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita, do Tank e do Cryomante):
 *   node --test --loader /tmp/alias-loader.mjs scripts/runomante.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as runoModule from "../src/lib/passives/class-rules-c.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const { classRunomanteOnSkill, classRunomanteConsumeDeath } = runoModule;

function runoChar(affinityId = "fogo") {
  return {
    id: "runo-1",
    name: "Runo",
    raceId: "humano",
    classId: "runomante",
    affinityId,
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function targetChar() {
  return {
    id: "tgt-1",
    name: "Alvo",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyTarget() {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 50, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function runeEntry(state) {
  return state.entries.find((e) => e.id === "class:runomante:runa");
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Runomante — Runa Primordial: acúmulo de runas (função real)", () => {
  it("não-Runomante não acumula nada", () => {
    const state = { entries: [] };
    const guerreiro = { ...runoChar(), classId: "guerreiro" };
    const r = classRunomanteOnSkill(state, guerreiro, "fogo");
    assert.equal(r.mult, 1);
    assert.equal(runeEntry(state), undefined);
  });

  it("1ª skill → 1/8, mult 1.02", () => {
    const state = { entries: [] };
    const r = classRunomanteOnSkill(state, runoChar(), "fogo");
    assert.equal(runeEntry(state)?.stacks, 1);
    assert.equal(r.mult, 1.02);
    assert.match(r.note, /Runa 1\/8/);
  });

  it("skill de mesma afinidade que a anterior não acumula", () => {
    const state = { entries: [] };
    classRunomanteOnSkill(state, runoChar(), "fogo");
    const r = classRunomanteOnSkill(state, runoChar(), "fogo");
    assert.equal(runeEntry(state)?.stacks, 1);
    assert.equal(r.mult, 1.02);
  });

  it("skill de afinidade diferente acumula", () => {
    const state = { entries: [] };
    classRunomanteOnSkill(state, runoChar(), "fogo");
    const r = classRunomanteOnSkill(state, runoChar(), "agua");
    assert.equal(runeEntry(state)?.stacks, 2);
    assert.equal(r.mult, 1.04);
  });

  it("4 runas → +8% (mult 1.08)", () => {
    const state = { entries: [] };
    let r;
    for (const aff of ["fogo", "agua", "terra", "vento"]) {
      r = classRunomanteOnSkill(state, runoChar(), aff);
    }
    assert.equal(runeEntry(state)?.stacks, 4);
    assert.equal(r.mult, 1.08);
  });

  it("8 runas → primed, nota de Efeito da Morte, mult 1.16", () => {
    const state = { entries: [] };
    let r;
    for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
      r = classRunomanteOnSkill(state, runoChar(), aff);
    }
    assert.equal(runeEntry(state)?.stacks, 8);
    assert.equal(runeEntry(state)?.meta.primed, true);
    assert.equal(r.mult, 1.16);
    assert.match(r.note, /Efeito da Morte/);
  });

  it("9ª afinidade diferente não passa de 8 e mantém o primed", () => {
    const state = { entries: [] };
    for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
      classRunomanteOnSkill(state, runoChar(), aff);
    }
    // Alterna de volta para uma afinidade já usada antes (diferente da última).
    const r = classRunomanteOnSkill(state, runoChar(), "fogo");
    assert.equal(runeEntry(state)?.stacks, 8);
    assert.equal(runeEntry(state)?.meta.primed, true);
    assert.equal(r.mult, 1.16);
  });

  it("sem afinidade (runeId vazio) não acumula", () => {
    const state = { entries: [] };
    const r = classRunomanteOnSkill(state, runoChar(), "");
    assert.equal(runeEntry(state)?.stacks, 0);
    assert.equal(r.mult, 1);
  });
});

describe("Runomante — Efeito da Morte: consumo (função real)", () => {
  function primedState() {
    const state = { entries: [] };
    for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
      classRunomanteOnSkill(state, runoChar(), aff);
    }
    return state;
  }

  it("sem primed → bônus 0 e stacks intactos", () => {
    const state = { entries: [] };
    classRunomanteOnSkill(state, runoChar(), "fogo");
    const r = classRunomanteConsumeDeath(state, runoChar(), 100);
    assert.equal(r.bonus, 0);
    assert.equal(runeEntry(state)?.stacks, 1);
  });

  it("primed → 30% do HP atual do alvo (HP 100 → +30)", () => {
    const state = primedState();
    const r = classRunomanteConsumeDeath(state, runoChar(), 100);
    assert.equal(r.bonus, 30);
    assert.match(r.note, /Efeito da Morte \+30/);
    assert.equal(runeEntry(state)?.stacks, 0);
    assert.equal(runeEntry(state)?.meta.primed, false);
  });

  it("30% arredonda para baixo (HP 33 → +9)", () => {
    const state = primedState();
    const r = classRunomanteConsumeDeath(state, runoChar(), 33);
    assert.equal(r.bonus, 9);
  });

  it("segundo consumo → 0 (runas já reiniciadas)", () => {
    const state = primedState();
    classRunomanteConsumeDeath(state, runoChar(), 100);
    const r = classRunomanteConsumeDeath(state, runoChar(), 100);
    assert.equal(r.bonus, 0);
  });

  it("não-Runomante não consome (mesmo com entrada primed de outro)", () => {
    const state = primedState();
    const guerreiro = { ...runoChar(), classId: "guerreiro" };
    const r = classRunomanteConsumeDeath(state, guerreiro, 100);
    assert.equal(r.bonus, 0);
    assert.equal(runeEntry(state)?.stacks, 8);
    assert.equal(runeEntry(state)?.meta.primed, true);
  });

  it("após o consumo, as runas voltam a acumular do zero", () => {
    const state = primedState();
    classRunomanteConsumeDeath(state, runoChar(), 100);
    const r = classRunomanteOnSkill(state, runoChar(), "fogo");
    assert.equal(runeEntry(state)?.stacks, 1);
    assert.equal(r.mult, 1.02);
  });
});

describe("Runomante — gancho no PvP (resolveAttack, código real)", () => {
  function primedState() {
    const state = { entries: [] };
    for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
      classRunomanteOnSkill(state, runoChar(), aff);
    }
    return state;
  }

  it("ataque com primed soma 30% do HP atual do alvo e zera as runas", () => {
    Math.random = () => 0.5; // dado de dano no meio; acerto forçado pelas rolagens
    const base = {
      attacker: runoChar(),
      defender: targetChar(), // HP atual 50 → bônus +15
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const primed = resolveAttack({ ...base, passiveState: primedState() });
    assert.equal(primed.hit, true);
    assert.equal(primed.damage - plain.damage, 15);
    assert.match(primed.notes.join(" "), /Efeito da Morte \+15/);
    assert.equal(runeEntry(primed.passiveState)?.stacks, 0);
    assert.equal(runeEntry(primed.passiveState)?.meta.primed, false);
  });

  it("erro não consome o primed (só consome em acerto)", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const r = resolveAttack({
      attacker: runoChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(runeEntry(r.passiveState)?.stacks, 8);
    assert.equal(runeEntry(r.passiveState)?.meta.primed, true);
  });

  it("sem primed, o dano é o normal (sem bônus)", () => {
    Math.random = () => 0.5;
    const base = {
      attacker: runoChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveAttack({ ...base, passiveState: { entries: [] } });
    const state = { entries: [] };
    classRunomanteOnSkill(state, runoChar(), "fogo");
    const one = resolveAttack({ ...base, passiveState: state });
    assert.equal(one.damage, plain.damage);
    assert.equal(runeEntry(one.passiveState)?.stacks, 1);
  });
});

describe("Runomante — gancho no PvE (resolveEnemyAttack, código real)", () => {
  function primedState() {
    const state = { entries: [] };
    for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
      classRunomanteOnSkill(state, runoChar(), aff);
    }
    return state;
  }

  it("ataque com primed soma 30% do HP atual do alvo e zera as runas", () => {
    Math.random = () => 0.5;
    const base = {
      attacker: runoChar(),
      defender: enemyTarget(), // HP atual 50 → bônus +15
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const primed = resolveEnemyAttack({ ...base, passiveState: primedState() });
    assert.equal(primed.hit, true);
    assert.equal(primed.damage - plain.damage, 15);
    assert.match(primed.notes.join(" "), /Efeito da Morte \+15/);
    assert.equal(runeEntry(primed.passiveState)?.stacks, 0);
    assert.ok(primed.passiveState);
  });

  it("erro no PvE não consome o primed", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const r = resolveEnemyAttack({
      attacker: runoChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(runeEntry(r.passiveState)?.stacks, 8);
    assert.equal(runeEntry(r.passiveState)?.meta.primed, true);
  });

  it("inimigo atacante não consome o Efeito da Morte", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const base = {
      attacker: enemyTarget(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    const withState = resolveEnemyAttack({ ...base, passiveState: state });
    assert.equal(withState.damage, plain.damage);
    assert.equal(runeEntry(withState.passiveState)?.stacks, 8);
    assert.equal(runeEntry(withState.passiveState)?.meta.primed, true);
  });
});
