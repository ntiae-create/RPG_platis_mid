/**
 * Testes da mecânica do Mestre de Marionetes — Fios do Destino
 * (segundo HP da Marionete) + Marionete Sombraneco.
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e o tick de durações das
 * passivas (src/lib/passives/race-rules.ts, via index).
 *
 * Decisões do Jota (12/12/2026):
 * - A Marionete tem um segundo HP próprio, com máximo de ¼ do HP
 *   máximo do Mestre, e começa o combate cheia.
 * - O dano sofrido pelo Mestre DIVIDE: ¾ nele, ¼ no HP da Marionete
 *   (parcela = floor(¼), padrão Paladino/Domador, limitada ao HP que
 *   a Marionete ainda tem; a devolução da parcela é da loja).
 * - O segundo HP SUBSTITUI a transferência de 20% ao alvo vinculado
 *   (escolha delegada pelo Jota — sem mitigação dupla).
 * - HP da Marionete zerado = marionete perdida → Sombraneco
 *   desbloqueia (imobilizar 1 inimigo por 1 turno, ação da loja).
 *   Com a Marionete caída, o Mestre sofre o dano inteiro. Apenas 1
 *   Marionete ativa: criar outra só depois de perder a atual.
 *
 * Roda com o loader de alias (mesmo padrão dos demais testes de classe):
 *   node --test --loader /tmp/alias-loader.mjs scripts/mestre-de-marionetes.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as marioneteModule from "../src/lib/passives/class-rules-c.ts";
import {
  emptyPassiveState,
  tickPassiveDurations,
} from "../src/lib/passives/index.ts";

const {
  classMarioneteCombatStart,
  classMarioneteAbsorbDamage,
  classMarioneteRecreate,
  classMarioneteOnPuppetLost,
  classMarioneteSombranecoReady,
  classMarioneteConsumeSombraneco,
} = marioneteModule;

function mestreChar() {
  return {
    id: "mes-1",
    name: "Mestre de Marionetes",
    raceId: "humano",
    classId: "mestre-de-marionetes",
    affinityId: "trevas",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function outroChar(id = "out-1") {
  return {
    id,
    name: "Outro",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

/** Estado com a Marionete ativa e cheia (HP máximo do Mestre = 200 → 50). */
function startedState(maxHp = 200) {
  const st = emptyPassiveState();
  classMarioneteCombatStart(st, mestreChar(), maxHp);
  return st;
}

function fio(st) {
  return st.entries.find((x) => x.id === "class:marionete:fio");
}

describe("Mestre de Marionetes — segundo HP (classMarioneteCombatStart)", () => {
  it("começa cheia com ¼ do HP máximo do Mestre (floor)", () => {
    const st = emptyPassiveState();
    const note = classMarioneteCombatStart(st, mestreChar(), 200);
    assert.match(note, /Marionete ativa \(HP 50\)/);
    assert.equal(fio(st).active, true);
    assert.equal(fio(st).meta.puppetHp, 50);
    assert.equal(fio(st).meta.puppetMaxHp, 50);

    const st2 = emptyPassiveState();
    classMarioneteCombatStart(st2, mestreChar(), 201);
    assert.equal(fio(st2).meta.puppetMaxHp, 50, "floor(201/4) = 50");
  });

  it("HP máximo pequeno: mínimo 1 (não nasce derrotada)", () => {
    const st = emptyPassiveState();
    classMarioneteCombatStart(st, mestreChar(), 3);
    assert.equal(fio(st).meta.puppetHp, 1);
    assert.equal(fio(st).meta.puppetMaxHp, 1);
  });

  it("não-Mestre não ganha Marionete", () => {
    const st = emptyPassiveState();
    assert.equal(classMarioneteCombatStart(st, outroChar("x-1"), 200), null);
    assert.equal(st.entries.length, 0);
  });
});

describe("Mestre de Marionetes — divisão do dano (classMarioneteAbsorbDamage)", () => {
  it("¼ do dano vai ao HP da Marionete (floor); o Mestre fica com ¾", () => {
    const st = startedState();
    assert.deepEqual(classMarioneteAbsorbDamage(st, "mes-1", 40), {
      share: 10, puppetHp: 40, puppetMaxHp: 50, puppetLost: false,
    });
    assert.equal(fio(st).meta.puppetHp, 40);
    assert.deepEqual(classMarioneteAbsorbDamage(st, "mes-1", 7), {
      share: 1, puppetHp: 39, puppetMaxHp: 50, puppetLost: false,
    });
  });

  it("dano pequeno (1–3) não divide: floor(¼) = 0 (padrão Domador)", () => {
    const st = startedState();
    assert.equal(classMarioneteAbsorbDamage(st, "mes-1", 3).share, 0);
    assert.equal(fio(st).meta.puppetHp, 50);
  });

  it("parcela limitada ao HP que a Marionete ainda tem; zerar = perdida", () => {
    const st = startedState(20); // HP da Marionete = 5
    const r = classMarioneteAbsorbDamage(st, "mes-1", 100);
    assert.deepEqual(r, { share: 5, puppetHp: 0, puppetMaxHp: 5, puppetLost: true });
    assert.equal(fio(st).meta.puppetHp, 0);
  });

  it("sem Marionete ativa → sem divisão (dano inteiro no Mestre)", () => {
    const st = emptyPassiveState();
    assert.equal(classMarioneteAbsorbDamage(st, "mes-1", 40).share, 0);

    const st2 = startedState(20);
    classMarioneteAbsorbDamage(st2, "mes-1", 100); // zera o HP dela
    classMarioneteOnPuppetLost(st2, "mes-1");
    assert.equal(classMarioneteAbsorbDamage(st2, "mes-1", 40).share, 0);
  });

  it("não existe mais transferência de 20% ao alvo vinculado", () => {
    assert.equal(marioneteModule.classMarioneteShareToLinked, undefined);
    assert.equal(marioneteModule.classMarioneteSetLink, undefined);
  });
});

describe("Mestre de Marionetes — perder a marionete (classMarioneteOnPuppetLost)", () => {
  it("HP zerado desbloqueia a Sombraneco e encerra a Marionete", () => {
    const st = startedState(20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    const r = classMarioneteOnPuppetLost(st, "mes-1");
    assert.equal(r.unlocked, true);
    assert.match(r.note, /Sombraneco/);
    assert.equal(fio(st).active, false);
    assert.equal(fio(st).meta.sombraneco, true);
    assert.equal(fio(st).meta.puppetHp, undefined);
  });

  it("Marionete ainda com HP → nada desbloqueia", () => {
    const st = startedState();
    assert.equal(classMarioneteOnPuppetLost(st, "mes-1").unlocked, false);
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), false);
  });

  it("segunda chamada não redesbloqueia (idempotente); sem entrada, nada", () => {
    const st = startedState(20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    classMarioneteOnPuppetLost(st, "mes-1");
    assert.equal(classMarioneteOnPuppetLost(st, "mes-1").unlocked, false);
    assert.equal(classMarioneteOnPuppetLost(emptyPassiveState(), "mes-1").unlocked, false);
  });

  it("a Sombraneco pronta não expira com o tick de turnos (sem duração fixa)", () => {
    const st = startedState(20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    classMarioneteOnPuppetLost(st, "mes-1");
    for (let i = 0; i < 5; i++) tickPassiveDurations(st, "mes-1");
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), true);
  });
});

describe("Mestre de Marionetes — nova Marionete (classMarioneteRecreate)", () => {
  it("com Marionete ativa não cria outra (apenas 1 ativa, sem curar de graça)", () => {
    const st = startedState();
    classMarioneteAbsorbDamage(st, "mes-1", 40); // HP 50 → 40
    assert.equal(classMarioneteRecreate(st, mestreChar(), 200).ok, false);
    assert.equal(fio(st).meta.puppetHp, 40);
  });

  it("depois de perder, cria outra cheia e descarta a Sombraneco pronta", () => {
    const st = startedState(20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    classMarioneteOnPuppetLost(st, "mes-1");
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), true);
    const r = classMarioneteRecreate(st, mestreChar(), 200);
    assert.deepEqual(r, { ok: true, puppetMaxHp: 50 });
    assert.equal(fio(st).active, true);
    assert.equal(fio(st).meta.puppetHp, 50);
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), false);
    // E a nova Marionete volta a dividir o dano.
    assert.equal(classMarioneteAbsorbDamage(st, "mes-1", 40).share, 10);
  });

  it("não-Mestre não cria Marionete", () => {
    const st = emptyPassiveState();
    assert.equal(classMarioneteRecreate(st, outroChar("x-1"), 200).ok, false);
    assert.equal(st.entries.length, 0);
  });
});

describe("Mestre de Marionetes — Sombraneco pronta/consumo", () => {
  function lostState() {
    const st = startedState(20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    classMarioneteOnPuppetLost(st, "mes-1");
    return st;
  }

  it("Ready: false com Marionete ativa, true ao perder, false depois de consumir", () => {
    const st = startedState();
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), false);
    const st2 = lostState();
    assert.equal(classMarioneteSombranecoReady(st2, "mes-1"), true);
    assert.equal(classMarioneteConsumeSombraneco(st2, "mes-1", "inimigo-1").ok, true);
    assert.equal(classMarioneteSombranecoReady(st2, "mes-1"), false);
  });

  it("consumir sem estar pronta → false", () => {
    assert.equal(classMarioneteConsumeSombraneco(startedState(), "mes-1", "inimigo-1").ok, false);
    assert.equal(classMarioneteConsumeSombraneco(emptyPassiveState(), "mes-1", "inimigo-1").ok, false);
  });

  it("consumir no próprio Mestre ou sem alvo → false (e segue pronta)", () => {
    const st = lostState();
    assert.equal(classMarioneteConsumeSombraneco(st, "mes-1", "mes-1").ok, false);
    assert.equal(classMarioneteConsumeSombraneco(st, "mes-1", "").ok, false);
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), true);
  });

  it("segundo consumo → false (1 uso por marionete perdida)", () => {
    const st = lostState();
    assert.equal(classMarioneteConsumeSombraneco(st, "mes-1", "inimigo-1").ok, true);
    assert.equal(classMarioneteConsumeSombraneco(st, "mes-1", "inimigo-2").ok, false);
  });

  it("perder outra marionete depois de consumir redesbloqueia (nova Marionete)", () => {
    const st = lostState();
    classMarioneteConsumeSombraneco(st, "mes-1", "inimigo-1");
    classMarioneteRecreate(st, mestreChar(), 20);
    classMarioneteAbsorbDamage(st, "mes-1", 100);
    assert.equal(classMarioneteOnPuppetLost(st, "mes-1").unlocked, true);
    assert.equal(classMarioneteSombranecoReady(st, "mes-1"), true);
  });
});
