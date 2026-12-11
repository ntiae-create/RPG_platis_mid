/**
 * Testes da mecânica do Cryomante — Coração Glacial (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts), os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack) —
 * e o cálculo de stats com status (applyCombatStatusStats).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita e do Tank):
 *   node --test --loader /tmp/alias-loader.mjs scripts/cryomante.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as cryoModule from "../src/lib/passives/class-rules-b.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
  applyCombatStatusStats,
} from "../src/lib/combat.ts";
import { tickPassiveDurations } from "../src/lib/passives/race-rules.ts";
import { STATUS_EFFECTS } from "../src/data/types.ts";
import { AFFINITIES } from "../src/data/affinities.ts";

const { classCryomanteOnHit } = cryoModule;

function cryoChar(affinityId = "agua") {
  return {
    id: "cryo-1",
    name: "Crio",
    raceId: "humano",
    classId: "cryomante",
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

function congEntry(state) {
  return state.entries.find((e) => e.id === "class:cryomante:cong:cryo-1");
}

function resfriadoEntry(state, targetId = "tgt-1") {
  return state.entries.find(
    (e) => e.characterId === targetId && e.id === "class:cryomante:resfriado",
  );
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Cryomante — Coração Glacial: pilhas de Congelamento (função real)", () => {
  it("não-Cryomante não acumula nada", () => {
    const state = { entries: [] };
    const guerreiro = { ...cryoChar(), classId: "guerreiro" };
    const r = classCryomanteOnHit(state, guerreiro, "tgt-1");
    assert.equal(r.applyFreeze, false);
    assert.equal(congEntry(state), undefined);
  });

  it("1 acerto → 1/3, sem freeze", () => {
    const state = { entries: [] };
    const r = classCryomanteOnHit(state, cryoChar(), "tgt-1");
    assert.equal(r.applyFreeze, false);
    assert.equal(congEntry(state)?.stacks, 1);
  });

  it("2 acertos → 2/3, sem freeze", () => {
    const state = { entries: [] };
    classCryomanteOnHit(state, cryoChar(), "tgt-1");
    const r = classCryomanteOnHit(state, cryoChar(), "tgt-1");
    assert.equal(r.applyFreeze, false);
    assert.equal(congEntry(state)?.stacks, 2);
  });

  it("3º acerto → applyFreeze true e pilhas zeradas", () => {
    const state = { entries: [] };
    classCryomanteOnHit(state, cryoChar(), "tgt-1");
    classCryomanteOnHit(state, cryoChar(), "tgt-1");
    const r = classCryomanteOnHit(state, cryoChar(), "tgt-1");
    assert.equal(r.applyFreeze, true);
    assert.equal(congEntry(state)?.stacks, 0);
    assert.match(r.notes.join(" "), /Congelado 1 turno/);
  });

  it("Vento também acumula (Cryomante é vento e água)", () => {
    const state = { entries: [] };
    classCryomanteOnHit(state, cryoChar("vento"), "tgt-1");
    classCryomanteOnHit(state, cryoChar("vento"), "tgt-1");
    const r = classCryomanteOnHit(state, cryoChar("vento"), "tgt-1");
    assert.equal(r.applyFreeze, true);
    assert.equal(congEntry(state)?.stacks, 0);
  });

  it("outra afinidade não acumula (só Água ou Vento)", () => {
    const state = { entries: [] };
    for (const aff of ["fogo", "terra", "luz", "trevas", "fisico", "magico"]) {
      const r = classCryomanteOnHit(state, cryoChar(aff), "tgt-1");
      assert.equal(r.applyFreeze, false);
    }
    assert.equal(congEntry(state), undefined);
  });

  it("'gelo' não existe como afinidade no jogo (só as 8 do catálogo)", () => {
    assert.equal(AFFINITIES.some((a) => a.id === "gelo"), false);
    assert.deepEqual(
      AFFINITIES.map((a) => a.id).sort(),
      ["agua", "fisico", "fogo", "luz", "magico", "terra", "trevas", "vento"],
    );
  });
});

describe("Cryomante — janela do Resfriado (função real)", () => {
  it("com a entrada de Resfriado ativa, os acertos não acumulam", () => {
    const state = { entries: [] };
    state.entries.push({
      id: "class:cryomante:resfriado",
      characterId: "tgt-1",
      origin: "class",
      name: "Resfriado",
      stacks: 0,
      maxStacks: 1,
      turnsRemaining: 3,
      active: true,
      meta: {},
    });
    for (let i = 0; i < 3; i++) {
      const r = classCryomanteOnHit(state, cryoChar(), "tgt-1");
      assert.equal(r.applyFreeze, false);
    }
    assert.equal(congEntry(state), undefined);
    assert.match(
      classCryomanteOnHit(state, cryoChar(), "tgt-1").notes.join(" "),
      /Resfriado/,
    );
  });

  it("depois que a entrada expira (3 ticks), acumula e congela de novo", () => {
    const state = { entries: [] };
    state.entries.push({
      id: "class:cryomante:resfriado",
      characterId: "tgt-1",
      origin: "class",
      name: "Resfriado",
      stacks: 0,
      maxStacks: 1,
      turnsRemaining: 3,
      active: true,
      meta: {},
    });
    tickPassiveDurations(state, "tgt-1");
    tickPassiveDurations(state, "tgt-1");
    tickPassiveDurations(state, "tgt-1");
    assert.equal(resfriadoEntry(state)?.active, false);
    classCryomanteOnHit(state, cryoChar(), "tgt-1");
    classCryomanteOnHit(state, cryoChar(), "tgt-1");
    const r = classCryomanteOnHit(state, cryoChar(), "tgt-1");
    assert.equal(r.applyFreeze, true);
  });
});

describe("Cryomante — Resfriado −2 AGI (status real)", () => {
  const base = { hp: 50, mp: 0, est: 0, san: 0, atk: 10, atkMgc: 10, def: 5, res: 5, agi: 10, int: 5 };

  it("o status resfriado existe no catálogo", () => {
    assert.ok(STATUS_EFFECTS.resfriado);
    assert.equal(STATUS_EFFECTS.resfriado.description, "-2 AGI por 2 turnos.");
    assert.equal(STATUS_EFFECTS.resfriado.category, "debuff");
  });

  it("1 stack de Resfriado → −2 AGI", () => {
    const eff = [{ id: "resfriado", targetId: "tgt-1", stacks: 1, duration: 2 }];
    assert.equal(applyCombatStatusStats(base, "tgt-1", eff).agi, 8);
  });

  it("2 stacks de Resfriado → −4 AGI", () => {
    const eff = [{ id: "resfriado", targetId: "tgt-1", stacks: 2, duration: 2 }];
    assert.equal(applyCombatStatusStats(base, "tgt-1", eff).agi, 6);
  });

  it("Resfriado soma com Lentidão (−2 cada)", () => {
    const eff = [
      { id: "resfriado", targetId: "tgt-1", stacks: 1, duration: 2 },
      { id: "slow", targetId: "tgt-1", stacks: 1, duration: 2 },
    ];
    assert.equal(applyCombatStatusStats(base, "tgt-1", eff).agi, 6);
  });

  it("Resfriado em outro alvo não afeta", () => {
    const eff = [{ id: "resfriado", targetId: "outro", stacks: 1, duration: 2 }];
    assert.equal(applyCombatStatusStats(base, "tgt-1", eff).agi, 10);
  });

  it("AGI nunca fica negativa", () => {
    const eff = [{ id: "resfriado", targetId: "tgt-1", stacks: 9, duration: 2 }];
    assert.equal(applyCombatStatusStats({ ...base, agi: 1 }, "tgt-1", eff).agi, 0);
  });
});

describe("Cryomante — gancho no PvP (resolveAttack, código real)", () => {
  it("3 acertos → applyFreeze só no 3º", () => {
    Math.random = () => 0.5; // dado de dano no meio; acerto forçado pelas rolagens
    const state = { entries: [] };
    const base = {
      attacker: cryoChar(),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveAttack(base);
    assert.equal(r1.hit, true);
    assert.equal(r1.applyFreeze, false);
    const r2 = resolveAttack({ ...base, passiveState: r1.passiveState });
    assert.equal(r2.applyFreeze, false);
    const r3 = resolveAttack({ ...base, passiveState: r2.passiveState });
    assert.equal(r3.applyFreeze, true);
    assert.match(r3.notes.join(" "), /Cryomante: aplicar Freeze 1 turno/);
  });

  it("Cryomante de Fogo não congela no PvP", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: cryoChar("fogo"),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    };
    for (let i = 0; i < 3; i++) {
      const r = resolveAttack({ ...base, passiveState: state });
      assert.equal(r.applyFreeze, false);
    }
  });
});

describe("Cryomante — gancho no PvE (resolveEnemyAttack, código real)", () => {
  it("3 acertos → applyFreeze só no 3º, e o estado é devolvido", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: cryoChar(),
      defender: enemyTarget(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveEnemyAttack(base);
    assert.equal(r1.hit, true);
    assert.equal(r1.applyFreeze, false);
    assert.ok(r1.passiveState);
    const r2 = resolveEnemyAttack({ ...base, passiveState: r1.passiveState });
    assert.equal(r2.applyFreeze, false);
    const r3 = resolveEnemyAttack({ ...base, passiveState: r2.passiveState });
    assert.equal(r3.applyFreeze, true);
    assert.match(r3.notes.join(" "), /Cryomante: aplicar Freeze 1 turno/);
  });

  it("Cryomante de Fogo não congela no PvE", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    for (let i = 0; i < 3; i++) {
      const r = resolveEnemyAttack({
        attacker: cryoChar("fogo"),
        defender: enemyTarget(),
        kind: "magical",
        attackerRoll: 15,
        defenderRoll: 5,
        passiveState: state,
      });
      assert.equal(r.applyFreeze, false);
    }
  });

  it("atacante inimigo (sem classe) não dispara o gancho", () => {
    Math.random = () => 0.5;
    const r = resolveEnemyAttack({
      attacker: enemyTarget(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(r.applyFreeze, false);
  });
});
