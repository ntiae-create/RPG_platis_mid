/**
 * Testes do Invocador — Vínculo de Invocação + ALEISTER (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts). A ligação na loja (invocar
 * gasta ação + 10 MP, criatura entra e age depois do Invocador,
 * substituição, limpeza) fica em src/lib/store-invocador.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026): invocar é a ação do turno
 * com custo; 1 criatura aliada na arena controlada pelo Invocador;
 * diferente da anterior = +1 stack; 5 stacks + nível 20 = ALEISTER
 * com o dobro dos atributos básicos. Decisões da implementação
 * (documentadas em invocador.md): custo 10 MP (inclusive ALEISTER),
 * 4 criaturas com percentuais dos atributos do Invocador, máx. 1
 * ativa (nova substitui), ALEISTER consome os 5 stacks.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Necromante):
 *   node --test --loader /tmp/alias-loader.mjs scripts/invocador.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as invocadorModule from "../src/lib/passives/class-rules-b.ts";

const {
  INVOCADOR_SUMMON_MP_COST,
  INVOCADOR_MAX_STACKS,
  INVOCADOR_ALEISTER_LEVEL,
  INVOCADOR_MAX_ACTIVE,
  INVOCADOR_ALEISTER_ID,
  INVOCADOR_CREATURES,
  classInvocadorCreature,
  classInvocadorCreatureStats,
  classInvocadorAleisterStats,
  classInvocadorStacks,
  classInvocadorLast,
  classInvocadorCanAleister,
  classInvocadorOnSummon,
  classInvocadorConsumeAleister,
  classInvocadorRegisterSummon,
  classInvocadorSummons,
  classInvocadorIsSummon,
  classInvocadorRemoveSummon,
} = invocadorModule;

function char(id, classId = "invocador", level = 20) {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "magico",
    level,
    brasaoXp: 0,
    equipment: {},
    allocated: {},
    skills: [],
    current: { hp: 80, mp: 50, est: 0, san: 0 },
  };
}

const freshState = () => ({ entries: [] });
const OWNER = { hp: 200, mp: 100, est: 40, san: 60, atk: 40, atkMgc: 60, def: 20, res: 30, agi: 50, int: 70 };

describe("Invocador — lista de criaturas e custo (decisões documentadas)", () => {
  it("custo 10 MP, máx. 5 stacks, ALEISTER no nível 20, 1 ativa", () => {
    assert.equal(INVOCADOR_SUMMON_MP_COST, 10);
    assert.equal(INVOCADOR_MAX_STACKS, 5);
    assert.equal(INVOCADOR_ALEISTER_LEVEL, 20);
    assert.equal(INVOCADOR_MAX_ACTIVE, 1);
  });

  it("4 criaturas com ids únicos e percentuais completos", () => {
    assert.equal(INVOCADOR_CREATURES.length, 4);
    assert.equal(new Set(INVOCADOR_CREATURES.map((c) => c.id)).size, 4);
    for (const c of INVOCADOR_CREATURES) {
      assert.deepEqual(
        Object.keys(c.pct).sort(),
        ["agi", "atk", "atkMgc", "def", "est", "hp", "int", "mp", "res", "san"],
        `${c.id} tem percentual para todos os atributos`,
      );
    }
    assert.equal(classInvocadorCreature("lobo-espectral").name, "Lobo Espectral");
    assert.equal(classInvocadorCreature("nao-existe"), null);
  });

  it("atributos derivados: percentual dos do Invocador, para baixo", () => {
    assert.deepEqual(classInvocadorCreatureStats(OWNER, "lobo-espectral"), {
      hp: 100, mp: 25, est: 20, san: 30, atk: 30, atkMgc: 15, def: 10, res: 15, agi: 50, int: 35,
    });
    assert.deepEqual(classInvocadorCreatureStats(OWNER, "golem-de-pedra"), {
      hp: 200, mp: 25, est: 20, san: 30, atk: 20, atkMgc: 15, def: 20, res: 22, agi: 12, int: 17,
    });
    assert.deepEqual(classInvocadorCreatureStats(OWNER, "espirito-arcano"), {
      hp: 80, mp: 75, est: 10, san: 30, atk: 10, atkMgc: 45, def: 5, res: 22, agi: 37, int: 70,
    });
    assert.deepEqual(classInvocadorCreatureStats(OWNER, "guardiao-alado"), {
      hp: 150, mp: 50, est: 20, san: 45, atk: 20, atkMgc: 30, def: 15, res: 30, agi: 25, int: 35,
    });
    // Arredonda para baixo e HP nunca nasce zerado.
    const fraco = { ...OWNER, hp: 3, atk: 3 };
    assert.equal(classInvocadorCreatureStats(fraco, "espirito-arcano").hp, 1);
    assert.equal(classInvocadorCreatureStats(fraco, "lobo-espectral").atk, 2);
    assert.equal(classInvocadorCreatureStats(OWNER, "nao-existe"), null);
  });

  it("ALEISTER: dobro dos básicos, HP/MP/EST/SAN a 100%", () => {
    assert.deepEqual(classInvocadorAleisterStats(OWNER), {
      hp: 200, mp: 100, est: 40, san: 60,
      atk: 80, atkMgc: 120, def: 40, res: 60, agi: 100, int: 140,
    });
  });
});

describe("Invocador — stacks do Vínculo", () => {
  it("primeira conta; diferente +1; mesma não; teto 5", () => {
    const state = freshState();
    const inv = char("inv-1");
    let r = classInvocadorOnSummon(state, inv, "lobo-espectral");
    assert.equal(r.gained, true, "primeira invocação conta (não há anterior)");
    assert.equal(r.stacks, 1);
    r = classInvocadorOnSummon(state, inv, "lobo-espectral");
    assert.equal(r.gained, false, "mesma criatura não dá stack");
    assert.equal(r.stacks, 1);
    for (const id of ["golem-de-pedra", "espirito-arcano", "guardiao-alado", "lobo-espectral"]) {
      r = classInvocadorOnSummon(state, inv, id);
      assert.equal(r.gained, true);
    }
    assert.equal(r.stacks, 5);
    assert.equal(r.aleister, true, "5 stacks + nível 20 desbloqueia");
    assert.match(r.note, /ALEISTER desbloqueado/);
    r = classInvocadorOnSummon(state, inv, "golem-de-pedra");
    assert.equal(r.stacks, 5, "não passa do teto");
    assert.equal(classInvocadorStacks(state, inv.id), 5);
    assert.equal(classInvocadorLast(state, inv.id), "golem-de-pedra");
  });

  it("outra classe e criatura inválida não ganham stack", () => {
    const state = freshState();
    assert.equal(classInvocadorOnSummon(state, char("g-1", "guerreiro"), "lobo-espectral").note, null);
    const inv = char("inv-1");
    const r = classInvocadorOnSummon(state, inv, "dragao-inventado");
    assert.equal(r.note, null);
    assert.equal(classInvocadorStacks(state, inv.id), 0);
    assert.equal(classInvocadorLast(state, inv.id), "");
  });

  it("sem nível 20, 5 stacks não liberam o ALEISTER", () => {
    const state = freshState();
    const inv = char("inv-1", "invocador", 19);
    let r;
    for (const id of ["lobo-espectral", "golem-de-pedra", "espirito-arcano", "guardiao-alado", "lobo-espectral"]) {
      r = classInvocadorOnSummon(state, inv, id);
    }
    assert.equal(r.stacks, 5);
    assert.equal(r.aleister, false);
    assert.match(r.note, /ALEISTER exige nível 20/);
    assert.equal(classInvocadorCanAleister(state, inv), false);
    const fail = classInvocadorConsumeAleister(state, inv);
    assert.equal(fail.ok, false);
    assert.equal(classInvocadorStacks(state, inv.id), 5, "não consumiu nada");
    // Subiu de nível: libera.
    inv.level = 20;
    assert.equal(classInvocadorCanAleister(state, inv), true);
  });

  it("invocar o ALEISTER consome os 5 stacks e vira a anterior", () => {
    const state = freshState();
    const inv = char("inv-1");
    for (const id of ["lobo-espectral", "golem-de-pedra", "espirito-arcano", "guardiao-alado", "lobo-espectral"]) {
      classInvocadorOnSummon(state, inv, id);
    }
    const ok = classInvocadorConsumeAleister(state, inv);
    assert.equal(ok.ok, true);
    assert.equal(classInvocadorStacks(state, inv.id), 0, "stacks zeraram");
    assert.equal(classInvocadorLast(state, inv.id), INVOCADOR_ALEISTER_ID);
    assert.equal(classInvocadorCanAleister(state, inv), false, "precisa juntar de novo");
    // Novo ciclo: criatura comum já é diferente do ALEISTER.
    const r = classInvocadorOnSummon(state, inv, "lobo-espectral");
    assert.equal(r.gained, true);
    assert.equal(r.stacks, 1);
    // Sem stacks, consumir falha sem mexer.
    const fail = classInvocadorConsumeAleister(state, inv);
    assert.equal(fail.ok, false);
    assert.equal(classInvocadorStacks(state, inv.id), 1);
  });
});

describe("Invocador — registro da invocação ativa", () => {
  it("registra, lista por dono, remove e libera a vaga", () => {
    const state = freshState();
    const inv = char("inv-1");
    const outro = char("inv-2");
    classInvocadorRegisterSummon(state, inv, "sum-1", "lobo-espectral", "Lobo Espectral");
    classInvocadorRegisterSummon(state, outro, "sum-2", "aleister", "ALEISTER");
    assert.equal(classInvocadorSummons(state).length, 2);
    assert.deepEqual(classInvocadorSummons(state, inv.id), [
      { summonId: "sum-1", ownerId: "inv-1", creatureId: "lobo-espectral", creatureName: "Lobo Espectral" },
    ]);
    assert.equal(classInvocadorIsSummon(state, "sum-1"), true);
    assert.equal(classInvocadorIsSummon(state, "inv-1"), false);
    const removed = classInvocadorRemoveSummon(state, "sum-1");
    assert.equal(removed.removed, true);
    assert.equal(removed.ownerId, "inv-1");
    assert.equal(removed.creatureName, "Lobo Espectral");
    assert.equal(classInvocadorSummons(state, inv.id).length, 0);
    assert.equal(classInvocadorRemoveSummon(state, "sum-1").removed, false);
    // Outra classe não registra invocação.
    classInvocadorRegisterSummon(state, char("g-1", "guerreiro"), "sum-3", "lobo-espectral", "Lobo");
    assert.equal(classInvocadorIsSummon(state, "sum-3"), false);
  });
});
