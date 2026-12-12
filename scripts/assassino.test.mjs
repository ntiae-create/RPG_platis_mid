/**
 * Testes da mecânica do Assassino — Ponto Fraco (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-a.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões registradas na proposta nº 9 (Parte 2) — o Jota ainda não
 * respondeu, então ficam marcadas para correção:
 * - "Costas" = o atacante ocupa a casa oposta à direção que o defensor
 *   olhou por último (último movimento ou ataque dele, gravado na
 *   entrada `class:assassino:direcao`). Sem direção gravada, sem bônus.
 *   Só a casa exatamente oposta conta.
 * - Furtividade não existe no jogo hoje: o caminho `fromStealth` fica
 *   ligado (leitura `classAssassinIsStealth`) para valer quando uma
 *   skill/raça conceder o estado — por enquanto só o backstab aplica.
 *
 * Roda com o loader de alias (mesmo padrão dos demais testes de classe):
 *   node --test --loader /tmp/alias-loader.mjs scripts/assassino.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as assassinModule from "../src/lib/passives/class-rules-a.ts";
import { emptyPassiveState } from "../src/lib/passives/index.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classAssassinDamageMult,
  classAssassinRecordFacing,
  classAssassinFacing,
  classAssassinFromBehind,
  classAssassinIsStealth,
} = assassinModule;

// Dado de dano determinístico nos resolvers (D20s vêm das opts).
Math.random = () => 0.5;

function assassinChar() {
  return {
    id: "ass-1",
    name: "Assassino",
    raceId: "humano",
    classId: "assassino",
    affinityId: "trevas",
    brasaoXp: 0,
    equipment: {},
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

describe("Assassino — classAssassinDamageMult (corpo)", () => {
  it("furtividade → +25%", () => {
    const r = classAssassinDamageMult(assassinChar(), true);
    assert.equal(r.mult, 1.25);
    assert.match(r.note, /furtividade/);
  });

  it("pelas costas → +25% (sem furtividade)", () => {
    const r = classAssassinDamageMult(assassinChar(), false, true);
    assert.equal(r.mult, 1.25);
    assert.match(r.note, /pelas costas/);
  });

  it("costas + furtividade → +25% uma vez só", () => {
    const r = classAssassinDamageMult(assassinChar(), true, true);
    assert.equal(r.mult, 1.25);
  });

  it("nem costas nem furtividade → sem bônus", () => {
    assert.equal(classAssassinDamageMult(assassinChar(), false).mult, 1);
    assert.equal(classAssassinDamageMult(assassinChar(), false, false).mult, 1);
  });

  it("não-Assassino nunca ganha o bônus", () => {
    assert.equal(classAssassinDamageMult(targetChar(), true, true).mult, 1);
  });
});

describe("Assassino — direção gravada (RecordFacing/Facing)", () => {
  it("movimento horizontal grava o sinal do eixo", () => {
    const st = emptyPassiveState();
    assert.equal(classAssassinRecordFacing(st, "x", { x: 1, y: 2 }, { x: 4, y: 2 }), true);
    assert.deepEqual(classAssassinFacing(st, "x"), { dx: 1, dy: 0 });
  });

  it("movimento vertical para cima grava dy=-1", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "x", { x: 3, y: 5 }, { x: 3, y: 2 });
    assert.deepEqual(classAssassinFacing(st, "x"), { dx: 0, dy: -1 });
  });

  it("movimento diagonal grava os dois eixos", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "x", { x: 3, y: 5 }, { x: 5, y: 4 });
    assert.deepEqual(classAssassinFacing(st, "x"), { dx: 1, dy: -1 });
  });

  it("movimento de 0 casas não grava e mantém a direção anterior", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "x", { x: 1, y: 1 }, { x: 2, y: 1 });
    assert.equal(classAssassinRecordFacing(st, "x", { x: 2, y: 1 }, { x: 2, y: 1 }), false);
    assert.deepEqual(classAssassinFacing(st, "x"), { dx: 1, dy: 0 });
  });

  it("sem registro → Facing null; posições ausentes não gravam", () => {
    const st = emptyPassiveState();
    assert.equal(classAssassinFacing(st, "x"), null);
    assert.equal(classAssassinRecordFacing(st, "x", null, { x: 1, y: 1 }), false);
    assert.equal(classAssassinRecordFacing(st, "x", { x: 1, y: 1 }, undefined), false);
    assert.equal(classAssassinFacing(st, "x"), null);
  });
});

describe("Assassino — classAssassinFromBehind", () => {
  it("casa exatamente oposta à direção conta como costas", () => {
    const st = emptyPassiveState();
    // Defensor em (5,5) olhando para a direita (+x): costas em (4,5).
    classAssassinRecordFacing(st, "def", { x: 3, y: 5 }, { x: 5, y: 5 });
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 5 }, { x: 5, y: 5 }), true);
  });

  it("frente e lado não contam", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "def", { x: 3, y: 5 }, { x: 5, y: 5 });
    assert.equal(classAssassinFromBehind(st, "def", { x: 6, y: 5 }, { x: 5, y: 5 }), false);
    assert.equal(classAssassinFromBehind(st, "def", { x: 5, y: 4 }, { x: 5, y: 5 }), false);
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 4 }, { x: 5, y: 5 }), false);
  });

  it("direção diagonal: só a casa diagonal oposta conta", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "def", { x: 3, y: 3 }, { x: 5, y: 5 });
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 4 }, { x: 5, y: 5 }), true);
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 5 }, { x: 5, y: 5 }), false);
  });

  it("sem direção gravada ou sem posições → sem bônus", () => {
    const st = emptyPassiveState();
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 5 }, { x: 5, y: 5 }), false);
    classAssassinRecordFacing(st, "def", { x: 3, y: 5 }, { x: 5, y: 5 });
    assert.equal(classAssassinFromBehind(st, "def", null, { x: 5, y: 5 }), false);
    assert.equal(classAssassinFromBehind(st, "def", { x: 4, y: 5 }, null), false);
    assert.equal(classAssassinFromBehind(st, "def", undefined, undefined), false);
  });
});

describe("Assassino — classAssassinIsStealth (caminho ligado, sem concedente)", () => {
  it("sem o estado → false", () => {
    const st = emptyPassiveState();
    assert.equal(classAssassinIsStealth(st, "ass-1"), false);
  });

  it("com o estado ativo → true (o caminho fromStealth passa a valer)", () => {
    const st = emptyPassiveState();
    st.entries.push({
      id: "class:assassino:furtividade",
      characterId: "ass-1",
      origin: "class",
      name: "Furtividade",
      stacks: 0,
      maxStacks: null,
      turnsRemaining: null,
      active: true,
      meta: {},
    });
    assert.equal(classAssassinIsStealth(st, "ass-1"), true);
    assert.equal(classAssassinIsStealth(st, "outro"), false);
  });
});

describe("Assassino — Ponto Fraco no PvP (resolveAttack, código real)", () => {
  function pvpAttack({ fromBehindOpt, attackerPos, defenderPos, faceDefenderRight }) {
    const st = emptyPassiveState();
    if (faceDefenderRight) {
      classAssassinRecordFacing(st, "tgt-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    }
    return resolveAttack({
      attacker: assassinChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      attackerPos,
      defenderPos,
      fromBehind: fromBehindOpt,
    });
  }

  it("atacando da casa oposta à direção do defensor → dano ×1,25", () => {
    const front = pvpAttack({ attackerPos: { x: 6, y: 5 }, defenderPos: { x: 5, y: 5 }, faceDefenderRight: true });
    const back = pvpAttack({ attackerPos: { x: 4, y: 5 }, defenderPos: { x: 5, y: 5 }, faceDefenderRight: true });
    assert.equal(front.hit, true);
    assert.equal(back.hit, true);
    assert.ok(!front.notes.some((n) => n.includes("Ponto Fraco")), "de frente: sem Ponto Fraco");
    assert.ok(back.notes.some((n) => n.includes("Ponto Fraco +25% (pelas costas)")), "de costas: Ponto Fraco na nota");
    assert.equal(back.damage, Math.round(front.damage * 1.25));
  });

  it("defensor sem direção gravada → sem bônus mesmo na casa oposta", () => {
    const r = pvpAttack({ attackerPos: { x: 4, y: 5 }, defenderPos: { x: 5, y: 5 }, faceDefenderRight: false });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Ponto Fraco")));
  });

  it("sem posições no grid → sem bônus pelas costas", () => {
    const r = pvpAttack({ faceDefenderRight: true });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Ponto Fraco")));
  });

  it("flag fromBehind explícita aplica o bônus (atalho do resolver)", () => {
    const r = pvpAttack({ fromBehindOpt: true });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Ponto Fraco +25% (pelas costas)")));
  });

  it("fromStealth continua aplicando +25% (caminho pré-existente)", () => {
    const st = emptyPassiveState();
    const r = resolveAttack({
      attacker: assassinChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      fromStealth: true,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Ponto Fraco +25% (furtividade)")));
  });

  it("erro não aplica o bônus (nota ausente, dano 0)", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "tgt-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    const r = resolveAttack({
      attacker: assassinChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 11,
      passiveState: st,
      attackerPos: { x: 4, y: 5 },
      defenderPos: { x: 5, y: 5 },
    });
    assert.equal(r.hit, false);
    assert.equal(r.damage, 0);
    assert.ok(!r.notes.some((n) => n.includes("Ponto Fraco")));
  });

  it("atacante não-Assassino pelas costas → sem bônus", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "tgt-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    const r = resolveAttack({
      attacker: targetChar("atk-1"),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      attackerPos: { x: 4, y: 5 },
      defenderPos: { x: 5, y: 5 },
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Ponto Fraco")));
  });
});

describe("Assassino — Ponto Fraco no PvE (resolveEnemyAttack, código real)", () => {
  it("Assassino contra inimigo, da casa oposta → +25% e linha no log", () => {
    const st = emptyPassiveState();
    // Inimigo em (5,5) olhando para a direita: costas em (4,5).
    classAssassinRecordFacing(st, "gob-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    const front = resolveEnemyAttack({
      attacker: assassinChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      attackerPos: { x: 6, y: 5 },
      defenderPos: { x: 5, y: 5 },
    });
    const st2 = emptyPassiveState();
    classAssassinRecordFacing(st2, "gob-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    const back = resolveEnemyAttack({
      attacker: assassinChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st2,
      attackerPos: { x: 4, y: 5 },
      defenderPos: { x: 5, y: 5 },
    });
    assert.equal(front.hit, true);
    assert.equal(back.hit, true);
    assert.ok(!front.notes.some((n) => n.includes("Ponto Fraco")));
    assert.ok(back.notes.some((n) => n.includes("Ponto Fraco +25% (pelas costas)")));
    assert.ok(back.log.some((l) => l.text.includes("Ponto Fraco")));
    assert.equal(back.damage, Math.round(front.damage * 1.25));
  });

  it("inimigo atacante nunca ganha Ponto Fraco", () => {
    const st = emptyPassiveState();
    classAssassinRecordFacing(st, "ass-1", { x: 3, y: 5 }, { x: 5, y: 5 });
    const r = resolveEnemyAttack({
      attacker: enemyTarget("gob-9"),
      defender: assassinChar(),
      kind: "physical",
      // Confronto com DEF (12/12/2026): ATK 1 do inimigo contra
      // DEF 8 do Assassino — rolagem 14 acerta (15 × 13).
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: st,
      attackerPos: { x: 4, y: 5 },
      defenderPos: { x: 5, y: 5 },
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Ponto Fraco")));
  });

  it("furtividade no PvE também aplica (mesmo caminho do PvP)", () => {
    const r = resolveEnemyAttack({
      attacker: assassinChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: emptyPassiveState(),
      fromStealth: true,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Ponto Fraco +25% (furtividade)")));
  });
});
