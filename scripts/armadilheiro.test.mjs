/**
 * Testes do Armadilheiro — Armadilha Mortal (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts). A ligação na loja (preparar
 * gasta a ação do turno, pisar no movimento dispara, só o mestre
 * escolhe o tipo e aplica o efeito) fica em
 * src/lib/store-armadilheiro.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026):
 * - Preparar = ação do turno: 1 armadilha escondida numa casa do
 *   grid, máx. 3 ativas por Armadilheiro.
 * - Dispara quando QUALQUER personagem pisa na casa (aliado, inimigo
 *   ou o próprio Armadilheiro) e a armadilha é destruída.
 * - O tipo é escolhido na ativação, pelo mestre da mesa: a
 *   armadilha disparada fica pendente — Explosiva (25% do ATK),
 *   Imobilizadora (−4 AGI por 2 turnos), Serrilha (Sangramento 2t).
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Oráculo):
 *   node --test --loader /tmp/alias-loader.mjs scripts/armadilheiro.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as armadilheiroModule from "../src/lib/passives/class-rules-c.ts";

const {
  ARMADILHA_TIPOS,
  classArmadilheiroPrepare,
  classArmadilheiroTraps,
  classArmadilheiroStepOn,
  classArmadilheiroPendings,
  classArmadilheiroResolve,
} = armadilheiroModule;

function char(id, classId = "armadilheiro") {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "vento",
    brasaoXp: 0,
    equipment: {},
    allocated: {},
    skills: [],
    current: { hp: 80, mp: 0, est: 0, san: 0 },
  };
}

const freshState = () => ({ entries: [] });

describe("Armadilheiro — preparar", () => {
  it("prepara escondida na casa e conta 1/3", () => {
    const state = freshState();
    const r = classArmadilheiroPrepare(state, char("arm-1"), 4, 5);
    assert.equal(r.ok, true);
    assert.equal(r.count, 1);
    assert.deepEqual(classArmadilheiroTraps(state, "arm-1"), [
      { trapId: r.trapId, ownerId: "arm-1", x: 4, y: 5 },
    ]);
    const prep = state.entries.find((e) => e.id === "class:armadilha:prep");
    assert.equal(prep.stacks, 1);
    assert.equal(prep.maxStacks, 3);
  });

  it("máx. 3 ativas: a 4ª não prepara", () => {
    const state = freshState();
    const ch = char("arm-1");
    assert.equal(classArmadilheiroPrepare(state, ch, 1, 1).ok, true);
    assert.equal(classArmadilheiroPrepare(state, ch, 2, 1).ok, true);
    assert.equal(classArmadilheiroPrepare(state, ch, 3, 1).ok, true);
    const r = classArmadilheiroPrepare(state, ch, 4, 1);
    assert.equal(r.ok, false);
    assert.equal(r.count, 3);
    assert.equal(classArmadilheiroTraps(state, "arm-1").length, 3);
  });

  it("não empilha duas próprias na mesma casa; outro Armadilheiro pode", () => {
    const state = freshState();
    assert.equal(classArmadilheiroPrepare(state, char("arm-1"), 4, 5).ok, true);
    assert.equal(classArmadilheiroPrepare(state, char("arm-1"), 4, 5).ok, false);
    assert.equal(classArmadilheiroPrepare(state, char("arm-2"), 4, 5).ok, true);
    assert.equal(classArmadilheiroTraps(state).length, 2);
  });

  it("outra classe e casa inválida não preparam", () => {
    const state = freshState();
    assert.equal(classArmadilheiroPrepare(state, char("g-1", "guerreiro"), 1, 1).ok, false);
    assert.equal(classArmadilheiroPrepare(state, char("arm-1"), -1, 1).ok, false);
    assert.equal(classArmadilheiroPrepare(state, char("arm-1"), 1.5, 1).ok, false);
    assert.equal(classArmadilheiroTraps(state).length, 0);
  });
});

describe("Armadilheiro — pisar dispara e destrói", () => {
  it("qualquer um dispara (inimigo, aliado e o próprio dono)", () => {
    for (const victim of ["eco-1", "aliado-1", "arm-1"]) {
      const state = freshState();
      classArmadilheiroPrepare(state, char("arm-1"), 4, 5);
      const pendings = classArmadilheiroStepOn(state, victim, 4, 5, { "arm-1": 40 });
      assert.equal(pendings.length, 1, victim);
      assert.equal(pendings[0].victimId, victim);
      assert.equal(pendings[0].ownerId, "arm-1");
      assert.equal(pendings[0].atk, 40, "ATK fotografado no disparo");
      assert.equal(classArmadilheiroTraps(state).length, 0, "destruída");
      assert.equal(classArmadilheiroPendings(state).length, 1, "pendente p/ o mestre");
      const prep = state.entries.find((e) => e.id === "class:armadilha:prep");
      assert.equal(prep.stacks, 0, "contagem libera vaga");
    }
  });

  it("pisar em outra casa não dispara; depois de disparar, pisar de novo não redispara", () => {
    const state = freshState();
    classArmadilheiroPrepare(state, char("arm-1"), 4, 5);
    assert.equal(classArmadilheiroStepOn(state, "eco-1", 4, 6, { "arm-1": 40 }).length, 0);
    assert.equal(classArmadilheiroTraps(state).length, 1);
    assert.equal(classArmadilheiroStepOn(state, "eco-1", 4, 5, { "arm-1": 40 }).length, 1);
    assert.equal(classArmadilheiroStepOn(state, "eco-2", 4, 5, { "arm-1": 40 }).length, 0);
  });

  it("duas armadilhas de donos diferentes na mesma casa disparam as duas", () => {
    const state = freshState();
    classArmadilheiroPrepare(state, char("arm-1"), 4, 5);
    classArmadilheiroPrepare(state, char("arm-2"), 4, 5);
    const pendings = classArmadilheiroStepOn(state, "eco-1", 4, 5, { "arm-1": 40, "arm-2": 20 });
    assert.equal(pendings.length, 2);
    assert.deepEqual(pendings.map((p) => p.atk).sort((a, b) => a - b), [20, 40]);
    assert.equal(classArmadilheiroTraps(state).length, 0);
  });

  it("vaga liberada permite preparar outra (volta ao máx. 3)", () => {
    const state = freshState();
    const ch = char("arm-1");
    classArmadilheiroPrepare(state, ch, 1, 1);
    classArmadilheiroPrepare(state, ch, 2, 1);
    classArmadilheiroPrepare(state, ch, 3, 1);
    classArmadilheiroStepOn(state, "eco-1", 1, 1, { "arm-1": 40 });
    assert.equal(classArmadilheiroPrepare(state, ch, 4, 1).ok, true);
    assert.equal(classArmadilheiroTraps(state, "arm-1").length, 3);
  });
});

describe("Armadilheiro — mestre escolhe o tipo na ativação", () => {
  function triggered(atk = 40) {
    const state = freshState();
    classArmadilheiroPrepare(state, char("arm-1"), 4, 5);
    const [pending] = classArmadilheiroStepOn(state, "eco-1", 4, 5, { "arm-1": atk });
    return { state, pending };
  }

  it("os 3 tipos existem no padrão aprovado", () => {
    assert.deepEqual(ARMADILHA_TIPOS.map((t) => t.tipo), ["explosiva", "imobilizadora", "serrilha"]);
  });

  it("Explosiva: 25% do ATK fotografado (arredondado, mín. 1)", () => {
    const { state, pending } = triggered(40);
    const r = classArmadilheiroResolve(state, pending.pendingId, "explosiva");
    assert.equal(r.ok, true);
    assert.equal(r.damage, 10);
    assert.equal(r.victimId, "eco-1");
    assert.equal(classArmadilheiroPendings(state).length, 0, "pendente consumida");
    const weak = triggered(3);
    assert.equal(classArmadilheiroResolve(weak.state, weak.pending.pendingId, "explosiva").damage, 1);
  });

  it("Imobilizadora e Serrilha resolvem sem dano direto (efeito é da loja)", () => {
    for (const tipo of ["imobilizadora", "serrilha"]) {
      const { state, pending } = triggered();
      const r = classArmadilheiroResolve(state, pending.pendingId, tipo);
      assert.equal(r.ok, true, tipo);
      assert.equal(r.tipo, tipo);
      assert.equal(r.damage, 0);
      assert.equal(classArmadilheiroPendings(state).length, 0);
    }
  });

  it("tipo inválido ou pendente inexistente não resolve nem consome", () => {
    const { state, pending } = triggered();
    assert.equal(classArmadilheiroResolve(state, pending.pendingId, "congelante").ok, false);
    assert.equal(classArmadilheiroPendings(state).length, 1, "continua pendente");
    assert.equal(classArmadilheiroResolve(state, "class:armadilha:pendente:999", "explosiva").ok, false);
    assert.equal(classArmadilheiroResolve(state, pending.pendingId, "explosiva").ok, true);
    assert.equal(classArmadilheiroResolve(state, pending.pendingId, "explosiva").ok, false, "não resolve 2x");
  });
});
