/**
 * Testes da mecânica do Ilusionista — Inversão Sensorial + Mundo
 * Invertido (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts), os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE
 * (resolveEnemyAttack) —, a conta de atributos com status
 * (applyCombatStatusStats), o espelho de movimento da arena
 * (mirrorArenaPos) e o executor de comandos de skill.
 *
 * Padrão aprovado pelo Jota (12/12/2026): ao acertar um inimigo,
 * aplica Inversão Sensorial por 2 turnos (movimento espelhado em
 * relação à casa atual), só 1 inimigo por vez (acertar outro
 * substitui), um novo acerto renova. Ao atingir o 4º inimigo
 * diferente, o Mundo Invertido troca os atributos básicos do alvo
 * atual (ATK↔DEF, ATK MGC↔RES, AGI↔INT) na conta de combate
 * enquanto a inversão durar, sem mudar a ficha.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Druida):
 *   node --test --loader /tmp/alias-loader.mjs scripts/ilusionista.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as cModule from "../src/lib/passives/class-rules-c.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
  applyCombatStatusStats,
} from "../src/lib/combat.ts";
import { mirrorArenaPos } from "../src/lib/combat-arena.ts";
import { executeSkillCommands } from "../src/lib/skill-command-executor.ts";
import { STATUS_EFFECTS } from "../src/data/types.ts";
import { finalStats } from "../src/lib/stats.ts";

const { classIlusionistaOnHit, classIlusionistaSwapStats } = cModule;

function ilusionistaChar(id = "ilu-1") {
  return {
    id,
    name: "Ilusionista",
    raceId: "humano",
    classId: "ilusionista",
    affinityId: "magico",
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
  const stats = { hp: 200, mp: 0, est: 0, san: 0, atk: 2, atkMgc: 3, def: 20, res: 9, agi: 4, int: 11 };
  return {
    id,
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 200, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function invEntry(state, targetId) {
  return state.entries.find(
    (e) => e.characterId === targetId && e.id === "class:ilusionista:inv",
  );
}

function countEntry(state, iluId = "ilu-1") {
  return state.entries.find(
    (e) => e.characterId === iluId && e.id === "class:ilusionista:count",
  );
}

describe("Ilusionista — corpo da passiva (função real)", () => {
  it("acerto aplica inversão 2 turnos e conta 1/4, sem Mundo Invertido", () => {
    const state = { entries: [] };
    const r = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-1");
    assert.equal(r.applyInversao, true);
    assert.equal(r.mundoInvertido, false);
    assert.equal(r.targetCount, 1);
    assert.equal(r.replacedTargetId, null);
    const e = invEntry(state, "tgt-1");
    assert.equal(e.active, true);
    assert.equal(e.turnsRemaining, 2);
    assert.equal(e.meta.sourceId, "ilu-1");
    assert.equal(countEntry(state).stacks, 1);
  });

  it("acertar outro inimigo substitui o alvo (só 1 por vez)", () => {
    const state = { entries: [] };
    classIlusionistaOnHit(state, ilusionistaChar(), "tgt-1");
    const r = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-2");
    assert.equal(r.replacedTargetId, "tgt-1");
    assert.equal(r.targetCount, 2);
    assert.equal(invEntry(state, "tgt-1").active, false, "alvo anterior desativado");
    assert.equal(invEntry(state, "tgt-2").active, true);
  });

  it("acertar o mesmo de novo renova os 2 turnos sem contar de novo", () => {
    const state = { entries: [] };
    classIlusionistaOnHit(state, ilusionistaChar(), "tgt-1");
    invEntry(state, "tgt-1").turnsRemaining = 1;
    const r = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-1");
    assert.equal(r.targetCount, 1, "mesmo inimigo não conta 2x");
    assert.equal(r.replacedTargetId, null);
    assert.equal(invEntry(state, "tgt-1").turnsRemaining, 2, "duração renovada");
  });

  it("4º inimigo diferente liga o Mundo Invertido; 5º move a troca", () => {
    const state = { entries: [] };
    for (const id of ["tgt-1", "tgt-2", "tgt-3"]) {
      const r = classIlusionistaOnHit(state, ilusionistaChar(), id);
      assert.equal(r.mundoInvertido, false, `${id} ainda sem Mundo Invertido`);
    }
    const r4 = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-4");
    assert.equal(r4.mundoInvertido, true, "4º diferente liga o Mundo Invertido");
    assert.equal(r4.targetCount, 4);
    assert.equal(countEntry(state).meta.mundo, true);
    assert.equal(invEntry(state, "tgt-4").meta.mundo, true);

    const r5 = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-5");
    assert.equal(r5.mundoInvertido, true, "continua ligado no 5º alvo");
    assert.equal(r5.replacedTargetId, "tgt-4", "inversão + troca passam para o novo alvo");
    assert.equal(invEntry(state, "tgt-4").active, false);
    assert.equal(countEntry(state).stacks, 4, "contador visual trava em 4/4");
  });

  it("repetir alvos não fecha os 4 diferentes", () => {
    const state = { entries: [] };
    for (const id of ["tgt-1", "tgt-2", "tgt-1", "tgt-2", "tgt-3"]) {
      classIlusionistaOnHit(state, ilusionistaChar(), id);
    }
    const r = classIlusionistaOnHit(state, ilusionistaChar(), "tgt-3");
    assert.equal(r.targetCount, 3);
    assert.equal(r.mundoInvertido, false);
  });

  it("outra classe não aplica nada; dois Ilusionistas não se cancelam", () => {
    const state = { entries: [] };
    const guerreiro = { ...ilusionistaChar("gue-1"), classId: "guerreiro" };
    const r = classIlusionistaOnHit(state, guerreiro, "tgt-1");
    assert.equal(r.applyInversao, false);
    assert.equal(state.entries.length, 0);

    classIlusionistaOnHit(state, ilusionistaChar("ilu-1"), "tgt-1");
    const r2 = classIlusionistaOnHit(state, ilusionistaChar("ilu-2"), "tgt-2");
    assert.equal(r2.replacedTargetId, null, "o 2º Ilusionista não substitui o alvo do 1º");
    assert.equal(invEntry(state, "tgt-1").active, true, "inversão do 1º continua ativa");
    assert.equal(invEntry(state, "tgt-2").active, true);
  });
});

describe("Ilusionista — Mundo Invertido (troca de atributos)", () => {
  const base = { hp: 100, mp: 10, est: 10, san: 10, atk: 10, atkMgc: 8, def: 4, res: 2, agi: 12, int: 6 };

  it("classIlusionistaSwapStats troca ATK↔DEF, ATK MGC↔RES, AGI↔INT sem mudar o resto", () => {
    const swapped = classIlusionistaSwapStats(base);
    assert.deepEqual(swapped, { ...base, atk: 4, def: 10, atkMgc: 2, res: 8, agi: 6, int: 12 });
    assert.equal(base.atk, 10, "ficha/base intacta");
  });

  it("inversão com power 1 troca a base na conta de combate; buffs somam depois", () => {
    const effects = [
      { id: "inversao", targetId: "tgt-1", sourceId: "ilu-1", stacks: 1, duration: 2, power: 1 },
      { id: "atk", targetId: "tgt-1", stacks: 1, duration: 2 },
      { id: "weakness", targetId: "tgt-1", stacks: 1, duration: 2 },
    ];
    const stats = applyCombatStatusStats(base, "tgt-1", effects);
    assert.equal(stats.atk, 4 + 2, "ATK vira o DEF base (4) + buff de +2 ATK");
    assert.equal(stats.def, 10 - 3, "DEF vira o ATK base (10) − Fraqueza");
    assert.equal(stats.atkMgc, 2);
    assert.equal(stats.res, 8);
    assert.equal(stats.agi, 6);
    assert.equal(stats.int, 12);
    assert.equal(base.atk, 10, "base não é alterada");
  });

  it("inversão comum (power 0/sem power/percentual) NÃO troca atributos", () => {
    for (const power of [0, undefined, 100]) {
      const stats = applyCombatStatusStats(base, "tgt-1", [
        { id: "inversao", targetId: "tgt-1", stacks: 1, duration: 2, power },
      ]);
      assert.equal(stats.atk, 10, `power ${power} não troca`);
      assert.equal(stats.def, 4);
    }
    const semEfeito = applyCombatStatusStats(base, "tgt-1", []);
    assert.equal(semEfeito.atk, 10, "fim da inversão encerra a troca");
  });
});

describe("Ilusionista — movimento espelhado (mirrorArenaPos)", () => {
  it("direita vira esquerda e frente vira trás, em relação à casa atual", () => {
    assert.deepEqual(mirrorArenaPos({ x: 5, y: 5 }, { x: 8, y: 5 }), { x: 2, y: 5 });
    assert.deepEqual(mirrorArenaPos({ x: 5, y: 5 }, { x: 5, y: 2 }), { x: 5, y: 8 });
    assert.deepEqual(mirrorArenaPos({ x: 5, y: 5 }, { x: 7, y: 3 }), { x: 3, y: 7 });
    assert.deepEqual(mirrorArenaPos({ x: 5, y: 5 }, { x: 5, y: 5 }), { x: 5, y: 5 });
  });

  it("espelho fora do grid para na borda; já na borda, volta para a própria casa", () => {
    assert.deepEqual(mirrorArenaPos({ x: 1, y: 5 }, { x: 4, y: 5 }), { x: 0, y: 5 });
    assert.deepEqual(mirrorArenaPos({ x: 14, y: 10 }, { x: 11, y: 7 }), { x: 15, y: 11 });
    assert.deepEqual(mirrorArenaPos({ x: 0, y: 5 }, { x: 3, y: 5 }), { x: 0, y: 5 });
  });
});

describe("Ilusionista — efeito inversao registrado", () => {
  it("efeito existe: debuff, sem stack, descrição com espelho e Mundo Invertido", () => {
    const def = STATUS_EFFECTS.inversao;
    assert.ok(def, "inversao em STATUS_EFFECTS");
    assert.equal(def.category, "debuff");
    assert.equal(def.maxStacks, 1);
    assert.match(def.description, /espelhado/);
    assert.match(def.description, /Mundo Invertido/);
  });

  it("comando /inversao aplica o efeito por 2 turnos (executor)", () => {
    const out = executeSkillCommands("/inversao", { defender: targetChar(), currentEffects: [] });
    const inv = out.effects.find((e) => e.id === "inversao" && e.targetId === "tgt-1");
    assert.ok(inv, "inversao aplicada pelo comando");
    assert.equal(inv.duration, 2);
  });

  it("limpeza remove a inversão (debuff comum) e encerra a troca junto", () => {
    const out = executeSkillCommands("/limpeza", {
      defender: targetChar(),
      currentEffects: [
        { id: "inversao", targetId: "tgt-1", stacks: 1, duration: 2, power: 1 },
      ],
    });
    assert.ok(!out.effects.some((e) => e.id === "inversao"), "inversão removida na limpeza");
  });
});

describe("Ilusionista — resolvers PvP e PvE", () => {
  it("PvP: acerto aplica inversão, erro não aplica nem conta; 4º diferente liga o Mundo", () => {
    const state = { entries: [] };
    const miss = resolveAttack({
      attacker: ilusionistaChar(),
      defender: targetChar("tgt-1"),
      kind: "physical",
      attackerRoll: 1,
      defenderRoll: 20,
      passiveState: state,
    });
    assert.equal(miss.hit, false);
    assert.equal(miss.applyInversao ?? false, false);
    assert.equal(countEntry(state), undefined, "erro não conta");

    for (const id of ["tgt-1", "tgt-2", "tgt-3"]) {
      const hit = resolveAttack({
        attacker: ilusionistaChar(),
        defender: targetChar(id),
        kind: "physical",
        attackerRoll: 20,
        defenderRoll: 1,
        passiveState: state,
      });
      assert.equal(hit.hit, true);
      assert.equal(hit.applyInversao, true);
      assert.equal(hit.mundoInvertido, false);
    }
    const hit4 = resolveAttack({
      attacker: ilusionistaChar(),
      defender: targetChar("tgt-4"),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: state,
    });
    assert.equal(hit4.applyInversao, true);
    assert.equal(hit4.mundoInvertido, true, "4º inimigo diferente no PvP");
    assert.equal(hit4.replacedInversaoTargetId, "tgt-3");
    assert.ok(hit4.log.some((l) => l.text.includes("Mundo Invertido")), "log visível");
  });

  it("PvE: acerto contra inimigo aplica inversão e conta; erro não conta", () => {
    const state = { entries: [] };
    const miss = resolveEnemyAttack({
      attacker: ilusionistaChar(),
      defender: enemyTarget("gob-1"),
      kind: "physical",
      attackerRoll: 1,
      defenderRoll: 20,
      passiveState: state,
    });
    assert.equal(miss.applyInversao ?? false, false);
    assert.equal(countEntry(state), undefined);

    for (const id of ["gob-1", "gob-2", "gob-3", "gob-4"]) {
      const hit = resolveEnemyAttack({
        attacker: ilusionistaChar(),
        defender: enemyTarget(id),
        kind: "physical",
        attackerRoll: 20,
        defenderRoll: 1,
        passiveState: state,
      });
      assert.equal(hit.applyInversao, true, `acerto em ${id} aplica inversão no PvE`);
      assert.equal(hit.mundoInvertido, id === "gob-4");
    }
    assert.equal(countEntry(state).stacks, 4);
  });

  it("PvE: inimigo com Mundo Invertido ataca com o ATK trocado (dado de dano)", () => {
    const enemy = enemyTarget("gob-1"); // atk 2, def 20
    const normal = resolveEnemyAttack({
      attacker: enemy,
      defender: ilusionistaChar(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
      statusEffects: [],
    });
    assert.equal(normal.damageSides, 2, "sem inversão, dado = ATK 2");

    const invertido = resolveEnemyAttack({
      attacker: enemy,
      defender: ilusionistaChar(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
      statusEffects: [
        { id: "inversao", targetId: "gob-1", sourceId: "ilu-1", stacks: 1, duration: 2, power: 1 },
      ],
    });
    assert.equal(invertido.damageSides, 20, "com Mundo Invertido, dado = DEF 20 no lugar do ATK");
    assert.equal(enemy.stats.atk, 2, "ficha do inimigo intacta");
  });

  it("PvP: personagem com Mundo Invertido ataca com os atributos trocados", () => {
    const attacker = targetChar("tgt-1");
    const base = finalStats(attacker);
    const res = resolveAttack({
      attacker,
      defender: ilusionistaChar(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
      statusEffects: [
        { id: "inversao", targetId: "tgt-1", sourceId: "ilu-1", stacks: 1, duration: 2, power: 1 },
      ],
    });
    assert.equal(res.damageSides, Math.max(1, base.def), "dado de dano usa o DEF como ATK");
  });
});
