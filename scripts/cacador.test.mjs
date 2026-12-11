/**
 * Testes do Caçador — Rastro de Sangue (11/12/2026). Importa o
 * código REAL do payload gerado (src/lib/passives/class-rules-a.ts).
 *
 * Decisão do Jota (11/12/2026): o Rastro revela o inimigo escondido
 * SÓ para o Caçador (aliados não veem, sem bônus — bônus contra
 * revelado é do Batedor, nº 21, fora deste lote). O `hiddenEntities`
 * da loja é do mapa de exploração e não serve ao combate; o estado
 * escondido aqui é o mínimo (combatSetHidden/combatIsHidden) sobre o
 * estado passivo do combate. A ligação na loja/painel é testada em
 * src/lib/store-cacador.test.ts.
 *
 *   node --test --loader /tmp/alias-loader.mjs scripts/cacador.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as cacadorModule from "../src/lib/passives/class-rules-a.ts";

const {
  classCacadorOnHit,
  combatSetHidden,
  combatIsHidden,
  classCacadorRastroReveals,
  classCacadorRastroScan,
  classCacadorCanSee,
} = cacadorModule;

function cacadorChar(id = "cac-1", hp = 50) {
  return {
    id, name: "Caçador", raceId: "humano", classId: "cacador",
    affinityId: "fisico", brasaoXp: 0, equipment: {},
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}
function allyChar(id = "ali-1") {
  return { ...cacadorChar(id), name: "Aliado", classId: "guerreiro" };
}
function hiddenState(targetId = "gob-1") {
  const state = { entries: [] };
  combatSetHidden(state, targetId, true);
  return state;
}

describe("Caçador — estado escondido mínimo", () => {
  it("marcar/desmarcar escondido", () => {
    const state = { entries: [] };
    assert.equal(combatIsHidden(state, "gob-1"), false);
    combatSetHidden(state, "gob-1", true);
    assert.equal(combatIsHidden(state, "gob-1"), true);
    combatSetHidden(state, "gob-1", false);
    assert.equal(combatIsHidden(state, "gob-1"), false);
  });

  it("não escondido: todo mundo vê (inclusive sem espectador)", () => {
    const state = { entries: [] };
    assert.equal(classCacadorCanSee(state, allyChar(), "gob-1", 10, 100), true);
    assert.equal(classCacadorCanSee(state, null, "gob-1", 10, 100), true);
  });
});

describe("Caçador — Rastro de Sangue (≤50% HP, só pra ele)", () => {
  it("escondido a 50% exatos → Caçador vê", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "gob-1", 50, 100), true);
    assert.equal(classCacadorCanSee(state, cacadorChar(), "gob-1", 50, 100), true);
  });

  it("escondido abaixo de 50% → Caçador vê", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "gob-1", 1, 100), true);
  });

  it("escondido acima de 50% → Caçador NÃO vê", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "gob-1", 51, 100), false);
    assert.equal(classCacadorCanSee(state, cacadorChar(), "gob-1", 51, 100), false);
  });

  it("aliado (não-Caçador) NÃO vê o escondido nem a ≤50% — só pra ele", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, allyChar(), "gob-1", 10, 100), false);
    assert.equal(classCacadorCanSee(state, allyChar(), "gob-1", 10, 100), false);
    assert.equal(classCacadorCanSee(state, null, "gob-1", 10, 100), false);
  });

  it("outro Caçador também vê pelo próprio Rastro (registro é de cada um)", () => {
    const state = hiddenState();
    assert.equal(classCacadorCanSee(state, cacadorChar("cac-2"), "gob-1", 10, 100), true);
  });

  it("alvo não escondido a ≤50% → Rastro não se aplica (já está visível)", () => {
    const state = { entries: [] };
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "gob-1", 10, 100), false);
  });

  it("alvo morto escondido → não detecta", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "gob-1", 0, 100), false);
  });

  it("Caçador caído → não detecta", () => {
    const state = hiddenState();
    assert.equal(classCacadorRastroReveals(state, cacadorChar("cac-1", 0), "gob-1", 10, 100), false);
  });

  it("Caçador escondido não se revela a si mesmo pelo Rastro", () => {
    const state = hiddenState("cac-1");
    assert.equal(classCacadorRastroReveals(state, cacadorChar(), "cac-1", 10, 100), false);
  });
});

describe("Caçador — varredura/registro do Rastro", () => {
  it("scan registra só no Caçador e devolve os recém-revelados uma vez", () => {
    const state = hiddenState();
    const cac = cacadorChar();
    const targets = [{ id: "gob-1", hp: 40, maxHp: 100 }];
    assert.deepEqual(classCacadorRastroScan(state, cac, targets), ["gob-1"]);
    const reg = state.entries.find((e) => e.id === "class:cacador:rastro:gob-1");
    assert.equal(reg.characterId, "cac-1", "registro no Caçador, não no alvo");
    assert.equal(reg.active, true);
    assert.deepEqual(classCacadorRastroScan(state, cac, targets), [], "segunda varredura não re-revela");
  });

  it("scan acima de 50% não registra; ao cair a ≤50% registra", () => {
    const state = hiddenState();
    const cac = cacadorChar();
    assert.deepEqual(classCacadorRastroScan(state, cac, [{ id: "gob-1", hp: 80, maxHp: 100 }]), []);
    assert.deepEqual(classCacadorRastroScan(state, cac, [{ id: "gob-1", hp: 50, maxHp: 100 }]), ["gob-1"]);
  });

  it("curou acima de 50% → registro desativa e volta a não ver", () => {
    const state = hiddenState();
    const cac = cacadorChar();
    classCacadorRastroScan(state, cac, [{ id: "gob-1", hp: 40, maxHp: 100 }]);
    classCacadorRastroScan(state, cac, [{ id: "gob-1", hp: 90, maxHp: 100 }]);
    const reg = state.entries.find((e) => e.id === "class:cacador:rastro:gob-1");
    assert.equal(reg.active, false);
    assert.equal(classCacadorCanSee(state, cac, "gob-1", 90, 100), false);
  });

  it("sair do esconderijo desativa o registro do Rastro", () => {
    const state = hiddenState();
    const cac = cacadorChar();
    classCacadorRastroScan(state, cac, [{ id: "gob-1", hp: 40, maxHp: 100 }]);
    combatSetHidden(state, "gob-1", false);
    const reg = state.entries.find((e) => e.id === "class:cacador:rastro:gob-1");
    assert.equal(reg.active, false);
    assert.equal(classCacadorCanSee(state, allyChar(), "gob-1", 40, 100), true, "revelado de verdade: todos veem");
  });

  it("scan de não-Caçador não registra nada", () => {
    const state = hiddenState();
    assert.deepEqual(classCacadorRastroScan(state, allyChar(), [{ id: "gob-1", hp: 10, maxHp: 100 }]), []);
    assert.equal(state.entries.some((e) => e.id.startsWith("class:cacador:rastro:")), false);
  });
});

describe("Caçador — Marca continua como estava (regressão)", () => {
  it("primeiro acerto marca +20% por 3 turnos; seguintes +20%", () => {
    const state = { entries: [] };
    const cac = cacadorChar();
    assert.equal(classCacadorOnHit(state, cac, "gob-1").damageMult, 1.2);
    assert.equal(classCacadorOnHit(state, cac, "gob-1").damageMult, 1.2);
    assert.equal(classCacadorOnHit(state, allyChar(), "gob-1").damageMult, 1);
  });
});
