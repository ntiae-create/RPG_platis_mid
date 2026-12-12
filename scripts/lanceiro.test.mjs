/**
 * Testes da mecânica do Lanceiro — Domínio da Lança (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): o ataque básico é de 2 quadrados — o
 * alcance da lança é 2 casas (Manhattan, como o jogo mede alcance no
 * grid). Se um inimigo entrar ou sair desse alcance, o próximo ataque
 * do Lanceiro causa +50% de dano. Quem arma é o movimento do inimigo
 * (loja); aqui o corpo puro e o consumo nos resolvers. Erro não
 * consome (mesmo padrão da Investida/Descida).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes do Cavaleiro):
 *   node --test --loader /tmp/alias-loader.mjs scripts/lanceiro.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as lanceiroModule from "../src/lib/passives/class-rules-b.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  LANCEIRO_SPEAR_RANGE,
  classLanceiroOnEnemyMove,
  classLanceiroConsumeDominio,
} = lanceiroModule;

const LANCEIRO_POS = { x: 5, y: 5 };

function lanceiroChar() {
  return {
    id: "lan-1",
    name: "Lanceiro",
    raceId: "humano",
    classId: "lanceiro",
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

function armByEntering(state, lan = lanceiroChar()) {
  // Inimigo a 3 casas (fora) → 2 casas (dentro, na fronteira).
  return classLanceiroOnEnemyMove(state, lan, "gob-1", LANCEIRO_POS, { x: 8, y: 5 }, { x: 7, y: 5 });
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Lanceiro — cruzamento da fronteira (função pura)", () => {
  it("alcance da lança é 2 casas (decisão do Jota)", () => {
    assert.equal(LANCEIRO_SPEAR_RANGE, 2);
  });

  it("inimigo entra no alcance (3 → 2 casas) → arma o +50%", () => {
    const state = { entries: [] };
    const r = armByEntering(state);
    assert.equal(r.armed, true);
    assert.equal(r.entered, true);
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, true);
  });

  it("inimigo sai do alcance (2 → 3 casas) → arma o +50%", () => {
    const state = { entries: [] };
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 7, y: 5 }, { x: 8, y: 5 },
    );
    assert.equal(r.armed, true);
    assert.equal(r.entered, false);
  });

  it("fronteira exata conta como dentro: 2 casas é dentro, 3 é fora", () => {
    const state = { entries: [] };
    // 2 → 2 (contorna dentro do alcance): não cruza.
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 7, y: 5 }, { x: 5, y: 7 },
    );
    assert.equal(r.armed, false);
    assert.equal(state.entries.length, 0);
  });

  it("distância é Manhattan: diagonal (2,2) está a 4, (1,1) está a 2", () => {
    const state = { entries: [] };
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 7, y: 7 }, { x: 6, y: 6 },
    );
    assert.equal(r.armed, true, "4 → 2 casas em Manhattan cruza a fronteira");
    assert.equal(r.entered, true);
  });

  it("mover dentro do alcance (1 → 2) não arma", () => {
    const state = { entries: [] };
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 6, y: 5 }, { x: 7, y: 5 },
    );
    assert.equal(r.armed, false);
    assert.equal(state.entries.length, 0);
  });

  it("mover fora do alcance (5 → 3) não arma", () => {
    const state = { entries: [] };
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 10, y: 5 }, { x: 8, y: 5 },
    );
    assert.equal(r.armed, false);
    assert.equal(state.entries.length, 0);
  });

  it("pulo por cima do alcance (fora → fora, passando perto) não arma", () => {
    const state = { entries: [] };
    const r = classLanceiroOnEnemyMove(
      state, lanceiroChar(), "gob-1", LANCEIRO_POS, { x: 2, y: 5 }, { x: 8, y: 5 },
    );
    assert.equal(r.armed, false, "só a casa de origem e a de destino contam");
  });

  it("cruzar de novo já armado não acumula (flag única)", () => {
    const state = { entries: [] };
    const lan = lanceiroChar();
    armByEntering(state, lan);
    classLanceiroOnEnemyMove(state, lan, "gob-1", LANCEIRO_POS, { x: 7, y: 5 }, { x: 8, y: 5 });
    assert.equal(state.entries.length, 1);
    assert.equal(classLanceiroConsumeDominio(state, lan).mult, 1.5);
    assert.equal(classLanceiroConsumeDominio(state, lan).mult, 1, "consumiu: não dispara de novo");
  });

  it("não-Lanceiro não arma nem consome", () => {
    const state = { entries: [] };
    const guerreiro = { ...lanceiroChar(), classId: "guerreiro" };
    assert.equal(armByEntering(state, guerreiro).armed, false);
    assert.equal(state.entries.length, 0);
    assert.equal(classLanceiroConsumeDominio(state, guerreiro).mult, 1);
  });

  it("sem posição (Lanceiro ou inimigo) não arma", () => {
    const state = { entries: [] };
    const lan = lanceiroChar();
    assert.equal(classLanceiroOnEnemyMove(state, lan, "gob-1", null, { x: 8, y: 5 }, { x: 7, y: 5 }).armed, false);
    assert.equal(classLanceiroOnEnemyMove(state, lan, "gob-1", LANCEIRO_POS, undefined, { x: 7, y: 5 }).armed, false);
    assert.equal(classLanceiroOnEnemyMove(state, lan, "gob-1", LANCEIRO_POS, { x: 8, y: 5 }, null).armed, false);
    assert.equal(state.entries.length, 0);
  });
});

describe("Lanceiro — resolvers (PvP e PvE)", () => {
  it("PvP: acerto com Domínio armado → +50% de dano", () => {
    Math.random = () => 0.5;
    const lan = lanceiroChar();
    const sem = resolveAttack({
      attacker: lan, defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const state = { entries: [] };
    armByEntering(state, lan);
    const com = resolveAttack({
      attacker: lan, defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state,
    });
    assert.equal(com.hit, true);
    assert.equal(com.damage, Math.round(sem.damage * 1.5), `+50% no PvP (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Domínio da Lança +50%")));
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, false, "consumiu no acerto");
  });

  it("PvP: sem Domínio armado → dano normal, sem nota", () => {
    Math.random = () => 0.5;
    const res = resolveAttack({
      attacker: lanceiroChar(), defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    assert.equal(res.hit, true);
    assert.ok(!res.notes.some((n) => n.includes("Domínio da Lança")));
  });

  it("PvP: erro não consome o Domínio", () => {
    Math.random = () => 0.5;
    const lan = lanceiroChar();
    const state = { entries: [] };
    armByEntering(state, lan);
    const res = resolveAttack({
      attacker: lan, defender: targetChar(), kind: "physical",
      attackerRoll: 2, defenderRoll: 19, passiveState: state,
    });
    assert.equal(res.hit, false);
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, true, "continua armado após o erro");
  });

  it("PvE: acerto com Domínio armado → +50% de dano", () => {
    Math.random = () => 0.5;
    const lan = lanceiroChar();
    const sem = resolveEnemyAttack({
      attacker: lan, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const state = { entries: [] };
    armByEntering(state, lan);
    const com = resolveEnemyAttack({
      attacker: lan, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state,
    });
    assert.equal(com.hit, true);
    assert.equal(com.damage, Math.round(sem.damage * 1.5), `+50% no PvE (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Domínio da Lança +50%")));
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, false, "consumiu no acerto");
  });

  it("PvE: erro não consome o Domínio", () => {
    Math.random = () => 0.5;
    const lan = lanceiroChar();
    // Confronto com DEF (12/12/2026): com ATK alocado +20 o golpe
    // acertaria mesmo rolando 2 contra DEF 0; sem o bônus, erra.
    lan.allocated.atk = 0;
    const state = { entries: [] };
    armByEntering(state, lan);
    const res = resolveEnemyAttack({
      attacker: lan, defender: enemyTarget(), kind: "physical",
      attackerRoll: 2, defenderRoll: 19, passiveState: state,
    });
    assert.equal(res.hit, false);
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, true);
  });

  it("inimigo atacante não ganha Domínio (sem classe)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    armByEntering(state);
    const res = resolveEnemyAttack({
      attacker: enemyTarget("gob-atk"), defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state,
    });
    assert.ok(!res.notes.some((n) => n.includes("Domínio da Lança")));
    const e = state.entries.find((x) => x.id === "class:lanceiro:dominio");
    assert.equal(e?.meta?.armed, true, "o Domínio do Lanceiro continua armado");
  });
});
