/**
 * Testes da mecânica do Cavaleiro — Investida Montada (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (11/12/2026):
 * - O empurrão é PRA LONGE do Cavaleiro (1 casa).
 * - OBSTÁCULO NÃO conta como colisão — só outro INIMIGO na casa de
 *   destino causa o dano adicional de 20% do ATK do Cavaleiro a ambos
 *   (o alvo empurrado e o inimigo com quem ele colidiu). Borda da arena
 *   ou aliado atrás só bloqueiam o empurrão, sem dano adicional.
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes do Dançarino e do Druida):
 *   node --test --loader /tmp/alias-loader.mjs scripts/cavaleiro.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as cavaleiroModule from "../src/lib/passives/class-rules-b.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classCavaleiroArmInvestida,
  classCavaleiroConsumeInvestida,
  classCavaleiroInvestidaPush,
} = cavaleiroModule;

function cavaleiroChar() {
  return {
    id: "cav-1",
    name: "Cavaleiro",
    raceId: "humano",
    classId: "cavaleiro",
    affinityId: "fisico",
    brasaoXp: 0,
    equipment: {},
    allocated: { hp: 0, mp: 0, est: 0, san: 0, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function targetChar(id = "tgt-1") {
  return {
    id,
    name: "Alvo",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyTarget(id = "gob-1") {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id,
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 50, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Cavaleiro — empurrão da Investida (função pura)", () => {
  it("casa livre à direita → empurra 1 casa para longe", () => {
    const r = classCavaleiroInvestidaPush({ x: 5, y: 5 }, { x: 6, y: 5 }, []);
    assert.deepEqual(r, { pushed: true, to: { x: 7, y: 5 } });
  });

  it("alvo à esquerda → empurra para a esquerda (pra longe)", () => {
    const r = classCavaleiroInvestidaPush({ x: 5, y: 5 }, { x: 4, y: 5 }, []);
    assert.deepEqual(r, { pushed: true, to: { x: 3, y: 5 } });
  });

  it("alvo na diagonal → empurra na diagonal", () => {
    const r = classCavaleiroInvestidaPush({ x: 5, y: 5 }, { x: 6, y: 6 }, []);
    assert.deepEqual(r, { pushed: true, to: { x: 7, y: 7 } });
  });

  it("alvo acima → empurra para cima", () => {
    const r = classCavaleiroInvestidaPush({ x: 5, y: 5 }, { x: 5, y: 4 }, []);
    assert.deepEqual(r, { pushed: true, to: { x: 5, y: 3 } });
  });

  it("outro inimigo na casa de destino → colisão, alvo não sai do lugar", () => {
    const r = classCavaleiroInvestidaPush(
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      [{ id: "gob-2", x: 7, y: 5, enemy: true }],
    );
    assert.equal(r.pushed, false);
    assert.equal(r.collisionId, "gob-2");
    assert.equal(r.to, undefined);
  });

  it("aliado atrás do alvo → bloqueia sem colisão (obstáculo não conta)", () => {
    const r = classCavaleiroInvestidaPush(
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      [{ id: "ali-1", x: 7, y: 5, enemy: false }],
    );
    assert.deepEqual(r, { pushed: false, blocked: "ally" });
  });

  it("borda da arena → bloqueia sem colisão (obstáculo não conta)", () => {
    const r = classCavaleiroInvestidaPush({ x: 14, y: 5 }, { x: 15, y: 5 }, []);
    assert.deepEqual(r, { pushed: false, blocked: "edge" });
  });

  it("mesma casa → sem direção, não empurra", () => {
    const r = classCavaleiroInvestidaPush({ x: 5, y: 5 }, { x: 5, y: 5 }, []);
    assert.deepEqual(r, { pushed: false, blocked: "same-cell" });
  });

  it("sem posição → não empurra", () => {
    assert.equal(classCavaleiroInvestidaPush(null, { x: 6, y: 5 }, []).pushed, false);
    assert.equal(classCavaleiroInvestidaPush({ x: 5, y: 5 }, undefined, []).pushed, false);
  });

  it("ocupante fora da casa de destino não interfere", () => {
    const r = classCavaleiroInvestidaPush(
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      [{ id: "gob-2", x: 7, y: 6, enemy: true }],
    );
    assert.deepEqual(r, { pushed: true, to: { x: 7, y: 5 } });
  });
});

describe("Cavaleiro — consumo da Investida (corpo)", () => {
  it("armada → +50% e dano de colisão = 20% do ATK (mínimo 1)", () => {
    const state = { entries: [] };
    const cav = cavaleiroChar();
    classCavaleiroArmInvestida(state, cav);
    const r = classCavaleiroConsumeInvestida(state, cav, 20);
    assert.equal(r.mult, 1.5);
    assert.equal(r.collisionDamage, 4);
    // Consumiu: o próximo consumo não dispara de novo.
    assert.equal(classCavaleiroConsumeInvestida(state, cav, 20).mult, 1);
  });

  it("ATK baixo → dano de colisão mínimo 1", () => {
    const state = { entries: [] };
    const cav = cavaleiroChar();
    classCavaleiroArmInvestida(state, cav);
    assert.equal(classCavaleiroConsumeInvestida(state, cav, 2).collisionDamage, 1);
  });

  it("não-Cavaleiro não arma nem consome", () => {
    const state = { entries: [] };
    const guerreiro = { ...cavaleiroChar(), classId: "guerreiro" };
    classCavaleiroArmInvestida(state, guerreiro);
    assert.equal(state.entries.length, 0);
    assert.equal(classCavaleiroConsumeInvestida(state, guerreiro, 20).mult, 1);
  });
});

describe("Cavaleiro — resolvers (PvP e PvE)", () => {
  it("PvP: acerto com Investida armada → flag de empurrão/colisão no resultado", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const cav = cavaleiroChar();
    classCavaleiroArmInvestida(state, cav);
    const res = resolveAttack({
      attacker: cav,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 18,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(res.hit, true);
    assert.ok(res.cavaleiroInvestida, "flag da Investida presente");
    assert.ok(res.cavaleiroInvestida.collisionDamage >= 1);
    assert.ok(res.notes.some((n) => n.includes("Investida")));
  });

  it("PvP: sem Investida armada → sem flag", () => {
    Math.random = () => 0.5;
    const res = resolveAttack({
      attacker: cavaleiroChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 18,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(res.hit, true);
    assert.equal(res.cavaleiroInvestida, undefined);
  });

  it("PvP: erro não consome a Investida nem gera flag", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const cav = cavaleiroChar();
    classCavaleiroArmInvestida(state, cav);
    const res = resolveAttack({
      attacker: cav,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 2,
      defenderRoll: 19,
      passiveState: state,
    });
    assert.equal(res.hit, false);
    assert.equal(res.cavaleiroInvestida, undefined);
    const e = state.entries.find((x) => x.id === "class:cavaleiro:investida");
    assert.equal(e?.meta?.armed, true, "continua armada após o erro");
  });

  it("PvE: acerto com Investida armada → +50% e flag (antes não disparava no PvE)", () => {
    Math.random = () => 0.5;
    const cav = cavaleiroChar();
    const semState = { entries: [] };
    const sem = resolveEnemyAttack({
      attacker: cav,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 18,
      defenderRoll: 5,
      passiveState: semState,
    });
    const state = { entries: [] };
    classCavaleiroArmInvestida(state, cav);
    const com = resolveEnemyAttack({
      attacker: cav,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 18,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(com.hit, true);
    assert.ok(com.cavaleiroInvestida, "flag da Investida presente no PvE");
    assert.ok(com.cavaleiroInvestida.collisionDamage >= 1);
    assert.ok(com.damage > sem.damage, `+50% no PvE (${com.damage} > ${sem.damage})`);
    assert.equal(sem.cavaleiroInvestida, undefined);
  });

  it("PvE: erro não consome a Investida", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const cav = cavaleiroChar();
    // Confronto com DEF (12/12/2026): com ATK alocado +20 o golpe
    // acertaria mesmo rolando 2 contra DEF 0; sem o bônus, erra.
    cav.allocated.atk = 0;
    classCavaleiroArmInvestida(state, cav);
    const res = resolveEnemyAttack({
      attacker: cav,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 2,
      defenderRoll: 19,
      passiveState: state,
    });
    assert.equal(res.hit, false);
    assert.equal(res.cavaleiroInvestida, undefined);
    const e = state.entries.find((x) => x.id === "class:cavaleiro:investida");
    assert.equal(e?.meta?.armed, true);
  });

  it("inimigo atacante não ganha Investida (sem classe)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const res = resolveEnemyAttack({
      attacker: enemyTarget("gob-atk"),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 18,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(res.cavaleiroInvestida, undefined);
  });
});
