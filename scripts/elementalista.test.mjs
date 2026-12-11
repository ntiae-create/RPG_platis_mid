/**
 * Testes da mecânica do Elementalista — efeitos simultâneos de duas
 * afinidades (11/12/2026). Importa o código REAL: o corpo da passiva no
 * payload gerado (src/lib/passives/class-rules-c.ts).
 *
 * Decisão do Jota (11/12/2026): os efeitos são os MESMOS do Mago ("é
 * praticamente um mago com nome e tipos de skills diferentes") — só
 * visuais, sem duração e sem debuff mecânico, nomes do estágio 1 da
 * tabela oficial do Platis_Raizes:
 *   fogo Queimadura · agua Molhado · terra Lentidão · vento Rajada ·
 *   luz Clarão · trevas Escuridão · fisico Impacto · magico Centelha.
 * Ao usar uma skill de afinidade, mostram-se juntos o efeito da
 * afinidade atual e o da afinidade usada antes dela. A sequência, o
 * +10% e a Convergência (+20% aos 4 diferentes consecutivos) já
 * existiam e continuam como estavam.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Mago):
 *   node --test --loader /tmp/alias-loader.mjs scripts/elementalista.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as cModule from "../src/lib/passives/class-rules-c.ts";

const { classElementalistaOnSkill } = cModule;

const EXPECTED_VISUAL = {
  fogo: "Queimadura",
  agua: "Molhado",
  terra: "Lentidão",
  vento: "Rajada",
  luz: "Clarão",
  trevas: "Escuridão",
  fisico: "Impacto",
  magico: "Centelha",
};
const AFFINITIES = Object.keys(EXPECTED_VISUAL);

function elemChar() {
  return {
    id: "elem-1",
    name: "Elementalista",
    raceId: "humano",
    classId: "elementalista",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 30, est: 0, san: 0 },
  };
}

function entry(state) {
  return state.entries.find((e) => e.id === "class:elem:conv");
}

describe("Elementalista — efeitos simultâneos (corpo)", () => {
  it("primeira skill mostra só o visual da afinidade atual", () => {
    const state = { entries: [] };
    const r = classElementalistaOnSkill(state, elemChar(), "agua");
    assert.equal(r.mult, 1.1);
    assert.deepEqual(r.visualEffects, ["Molhado"]);
    assert.equal(entry(state).meta.last, "agua");
    assert.equal(entry(state).meta.chain, 1);
  });

  it("segunda skill de afinidade diferente mostra atual + anterior juntos", () => {
    const state = { entries: [] };
    classElementalistaOnSkill(state, elemChar(), "fogo");
    const r = classElementalistaOnSkill(state, elemChar(), "agua");
    assert.deepEqual(r.visualEffects, ["Molhado", "Queimadura"]);
    assert.equal(entry(state).meta.last, "agua");
    assert.equal(entry(state).meta.chain, 2);
  });

  it("os 8 visuais são os mesmos do Mago, sempre em par atual + anterior", () => {
    const state = { entries: [] };
    let previous = null;
    for (const aff of AFFINITIES) {
      const r = classElementalistaOnSkill(state, elemChar(), aff);
      const expected = previous
        ? [EXPECTED_VISUAL[aff], EXPECTED_VISUAL[previous]]
        : [EXPECTED_VISUAL[aff]];
      assert.deepEqual(r.visualEffects, expected, `afinidade ${aff}`);
      previous = aff;
    }
  });

  it("mesma afinidade da anterior não duplica o visual e reseta a sequência", () => {
    const state = { entries: [] };
    classElementalistaOnSkill(state, elemChar(), "fogo");
    classElementalistaOnSkill(state, elemChar(), "agua");
    const r = classElementalistaOnSkill(state, elemChar(), "agua");
    assert.deepEqual(r.visualEffects, ["Molhado"]);
    assert.equal(entry(state).meta.chain, 0);
  });

  it("4 afinidades diferentes consecutivas ativam a Convergência com o par visual", () => {
    const state = { entries: [] };
    classElementalistaOnSkill(state, elemChar(), "fogo");
    classElementalistaOnSkill(state, elemChar(), "agua");
    classElementalistaOnSkill(state, elemChar(), "terra");
    const r = classElementalistaOnSkill(state, elemChar(), "vento");
    assert.equal(r.mult, 1.2);
    assert.match(r.note ?? "", /Convergência/);
    assert.deepEqual(r.visualEffects, ["Rajada", "Lentidão"]);
    // A sequência reseta após a Convergência (chain 0), mas a última
    // afinidade continua lembrada para o próximo par visual.
    assert.equal(entry(state).meta.chain, 0);
    assert.equal(entry(state).meta.last, "vento");
    const next = classElementalistaOnSkill(state, elemChar(), "luz");
    assert.deepEqual(next.visualEffects, ["Clarão", "Rajada"]);
    assert.equal(next.mult, 1.1);
  });

  it("só visual: o retorno não carrega status, duração nem debuff", () => {
    const state = { entries: [] };
    classElementalistaOnSkill(state, elemChar(), "trevas");
    const r = classElementalistaOnSkill(state, elemChar(), "magico");
    assert.deepEqual(Object.keys(r).sort(), ["mult", "note", "visualEffects"]);
    assert.deepEqual(r.visualEffects, ["Centelha", "Escuridão"]);
  });

  it("afinidade desconhecida ou vazia não mostra visual", () => {
    const state = { entries: [] };
    classElementalistaOnSkill(state, elemChar(), "fogo");
    assert.deepEqual(classElementalistaOnSkill(state, elemChar(), "gelo").visualEffects, []);
    assert.deepEqual(classElementalistaOnSkill(state, elemChar(), "").visualEffects, []);
  });

  it("anterior desconhecida no estado mostra só o visual atual", () => {
    const state = {
      entries: [
        {
          id: "class:elem:conv",
          characterId: "elem-1",
          origin: "class",
          name: "Convergência Elemental",
          stacks: 1,
          maxStacks: null,
          turnsRemaining: null,
          active: true,
          meta: { last: "gelo", chain: 1 },
        },
      ],
    };
    const r = classElementalistaOnSkill(state, elemChar(), "fisico");
    assert.deepEqual(r.visualEffects, ["Impacto"]);
  });

  it("outra classe não recebe visual nem cria estado", () => {
    const state = { entries: [] };
    const r = classElementalistaOnSkill(state, { ...elemChar(), classId: "mago" }, "fogo");
    assert.equal(r.mult, 1);
    assert.equal(r.visualEffects, undefined);
    assert.equal(state.entries.length, 0);
  });
});
