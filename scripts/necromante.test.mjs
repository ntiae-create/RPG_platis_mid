/**
 * Testes do Necromante — Servos da Morte (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts). A ligação na loja (reviver
 * gasta a ação do turno, Servo entra na arena e age depois do
 * Necromante, aliado volta com 10 HP, limpeza no fim do combate)
 * fica em src/lib/store-necromante.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026):
 * - Almas já contavam certo (1 por golpe final do Necromante, máx.
 *   15; Ceifador/Necromante que coleta apaga a Alma para o outro) —
 *   a contagem não muda, só entra o consumo.
 * - 3 Almas (consome 3): reviver inimigo derrotado como Servo com
 *   50% dos atributos, máx. 3 Servos.
 * - 15 Almas (consome as 15): reviver aliado derrotado com 10 HP.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Armadilheiro):
 *   node --test --loader /tmp/alias-loader.mjs scripts/necromante.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as necromanteModule from "../src/lib/passives/class-rules-b.ts";

const {
  NECROMANTE_MAX_ALMAS,
  NECROMANTE_SERVO_ALMA_COST,
  NECROMANTE_MAX_SERVOS,
  NECROMANTE_ALLY_ALMA_COST,
  NECROMANTE_ALLY_REVIVE_HP,
  classNecromanteOnKill,
  classCeifadorOnKill,
  classNecromanteAlmas,
  classNecromanteSpendAlmas,
  classNecromanteServoStats,
  classNecromanteRegisterCorpse,
  classNecromanteCorpses,
  classNecromanteConsumeCorpse,
  classNecromanteRegisterServo,
  classNecromanteServos,
  classNecromanteIsServo,
  classNecromanteRemoveServo,
} = necromanteModule;

function char(id, classId = "necromante") {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "trevas",
    brasaoXp: 0,
    equipment: {},
    allocated: {},
    skills: [],
    current: { hp: 80, mp: 0, est: 0, san: 0 },
  };
}

const freshState = () => ({ entries: [] });

function giveAlmas(state, ch, n) {
  for (let i = 0; i < n; i += 1) classNecromanteOnKill(state, ch);
}

describe("Necromante — Almas contam como antes (regressão)", () => {
  it("1 Alma por golpe final, máx. 15", () => {
    const state = freshState();
    const necro = char("necro-1");
    assert.equal(classNecromanteAlmas(state, necro.id), 0);
    const r = classNecromanteOnKill(state, necro);
    assert.match(r.note, /Alma 1\/15/);
    giveAlmas(state, necro, 30);
    assert.equal(classNecromanteAlmas(state, necro.id), NECROMANTE_MAX_ALMAS);
    const e = state.entries.find((x) => x.id === "class:necromante:almas");
    assert.equal(e.maxStacks, 15);
  });

  it("outra classe não coleta Alma; Ceifador registra a própria colheita", () => {
    const state = freshState();
    assert.equal(classNecromanteOnKill(state, char("g-1", "guerreiro")).note, null);
    const ceifador = char("ceif-1", "ceifador");
    const r = classCeifadorOnKill(40, state, ceifador);
    assert.equal(r.healPool, 20);
    const colheita = state.entries.find((x) => x.id === "class:ceifador:colheita");
    assert.equal(colheita.active, true);
    // A Alma daquele cadáver foi do Ceifador: Necromante continua com 0.
    assert.equal(classNecromanteAlmas(state, "necro-1"), 0);
  });

  it("nota avisa quando pode reviver Servo (3) e aliado (15)", () => {
    const state = freshState();
    const necro = char("necro-1");
    giveAlmas(state, necro, 2);
    assert.match(classNecromanteOnKill(state, necro).note, /pode reviver Servo \(consome 3 Almas\)/);
    giveAlmas(state, necro, 11);
    assert.match(classNecromanteOnKill(state, necro).note, /pode reviver aliado com 10 HP \(consome 15 Almas\)/);
  });
});

describe("Necromante — consumo de Almas", () => {
  it("Servo consome 3; sem Almas suficientes não gasta nada", () => {
    const state = freshState();
    const necro = char("necro-1");
    giveAlmas(state, necro, 2);
    const fail = classNecromanteSpendAlmas(state, necro, NECROMANTE_SERVO_ALMA_COST);
    assert.equal(fail.ok, false);
    assert.equal(classNecromanteAlmas(state, necro.id), 2, "não gastou");
    giveAlmas(state, necro, 4);
    const ok = classNecromanteSpendAlmas(state, necro, NECROMANTE_SERVO_ALMA_COST);
    assert.equal(ok.ok, true);
    assert.equal(ok.almas, 3);
    assert.equal(classNecromanteAlmas(state, necro.id), 3);
  });

  it("aliado consome as 15", () => {
    const state = freshState();
    const necro = char("necro-1");
    giveAlmas(state, necro, 15);
    const ok = classNecromanteSpendAlmas(state, necro, NECROMANTE_ALLY_ALMA_COST);
    assert.equal(ok.ok, true);
    assert.equal(classNecromanteAlmas(state, necro.id), 0);
    assert.equal(NECROMANTE_ALLY_REVIVE_HP, 10);
  });

  it("quem não é Necromante não gasta Almas", () => {
    const state = freshState();
    assert.equal(classNecromanteSpendAlmas(state, char("g-1", "guerreiro"), 3).ok, false);
  });
});

describe("Necromante — Servo com 50% dos atributos", () => {
  it("metade de todos os atributos (para baixo, HP mín. 1)", () => {
    const stats = { hp: 200, mp: 41, est: 20, san: 51, atk: 40, atkMgc: 21, def: 10, res: 7, agi: 8, int: 12 };
    assert.deepEqual(classNecromanteServoStats(stats), {
      hp: 100, mp: 20, est: 10, san: 25, atk: 20, atkMgc: 10, def: 5, res: 3, agi: 4, int: 6,
    });
    assert.equal(classNecromanteServoStats({ ...stats, hp: 1 }).hp, 1);
  });
});

describe("Necromante — cadáveres e Servos registrados", () => {
  it("cadáver registra, lista e é consumido ao reviver (não revive de novo)", () => {
    const state = freshState();
    classNecromanteRegisterCorpse(state, "enemy-1", "Eco Oco", "enemy");
    classNecromanteRegisterCorpse(state, "ally-1", "Aliado", "character");
    assert.deepEqual(classNecromanteCorpses(state), [
      { id: "enemy-1", name: "Eco Oco", kind: "enemy" },
      { id: "ally-1", name: "Aliado", kind: "character" },
    ]);
    assert.equal(classNecromanteConsumeCorpse(state, "enemy-1"), true);
    assert.equal(classNecromanteConsumeCorpse(state, "enemy-1"), false, "já consumido");
    assert.deepEqual(classNecromanteCorpses(state).map((c) => c.id), ["ally-1"]);
  });

  it("Servos registram por dono; remover libera a vaga (máx. 3)", () => {
    const state = freshState();
    const necro = char("necro-1");
    const outro = char("necro-2");
    for (let i = 1; i <= NECROMANTE_MAX_SERVOS; i += 1) {
      classNecromanteRegisterServo(state, necro, `servo-${i}`, `enemy-${i}`, `Inimigo ${i}`);
    }
    classNecromanteRegisterServo(state, outro, "servo-x", "enemy-x", "Inimigo X");
    assert.equal(classNecromanteServos(state, necro.id).length, 3);
    assert.equal(classNecromanteServos(state).length, 4);
    assert.equal(classNecromanteIsServo(state, "servo-1"), true);
    assert.equal(classNecromanteIsServo(state, "enemy-1"), false);
    const removed = classNecromanteRemoveServo(state, "servo-1");
    assert.deepEqual(removed, { removed: true, ownerId: necro.id });
    assert.equal(classNecromanteServos(state, necro.id).length, 2, "vaga liberada");
    assert.equal(classNecromanteRemoveServo(state, "servo-1").removed, false);
  });
});
