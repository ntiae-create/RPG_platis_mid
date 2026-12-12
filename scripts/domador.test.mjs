/**
 * Testes da mecânica do Domador — Laço Bestial (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões registradas na proposta nº 10 (Parte 2) — o Jota ainda não
 * respondeu, então ficam marcadas para correção:
 * - A criatura vinculada é um aliado na arena e RECEBE de verdade 20%
 *   do dano sofrido pelo Domador (o Domador fica com 80% — mesmo
 *   padrão do compartilhamento do Paladino, com arredondamento para
 *   baixo na parcela da criatura).
 * - "Próximos" para o +2 AGI = até 3 casas (Manhattan) da criatura.
 * - Criatura derrotada → Fúria de Domador por 3 turnos (+3 ATK/+3 AGI)
 *   e o vínculo termina.
 *
 * Roda com o loader de alias (mesmo padrão dos demais testes de classe):
 *   node --test --loader /tmp/alias-loader.mjs scripts/domador.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as domadorModule from "../src/lib/passives/class-rules-c.ts";
import { emptyPassiveState } from "../src/lib/passives/index.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classDomadorShareDamage,
  classDomadorSetBond,
  classDomadorStatMods,
  classDomadorOnCreatureDefeated,
} = domadorModule;

// Dado determinístico nos resolvers (D20s vêm das opts).
Math.random = () => 0.5;

function domadorChar() {
  return {
    id: "dom-1",
    name: "Domador",
    raceId: "humano",
    classId: "domador",
    affinityId: "terra",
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

function bondedState() {
  const st = emptyPassiveState();
  classDomadorSetBond(st, domadorChar(), "criatura-1");
  return st;
}

describe("Domador — compartilhamento (classDomadorShareDamage)", () => {
  it("20% do dano sofrido vai para a criatura (arredondado para baixo)", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 50), { share: 10, creatureId: "criatura-1" });
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 7), { share: 1, creatureId: "criatura-1" });
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 4), { share: 0, creatureId: "criatura-1" });
  });

  it("sem vínculo → sem compartilhamento", () => {
    const st = emptyPassiveState();
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 50), { share: 0 });
  });

  it("vínculo de outro personagem não conta", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorShareDamage(st, "outro", 50), { share: 0 });
  });

  it("não-Domador não cria vínculo", () => {
    const st = emptyPassiveState();
    classDomadorSetBond(st, targetChar("x-1"), "criatura-1");
    assert.equal(st.entries.length, 0);
  });
});

describe("Domador — mods de atributo (classDomadorStatMods)", () => {
  it("perto da criatura → +2 AGI", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorStatMods(st, domadorChar(), true), { agi: 2 });
  });

  it("longe da criatura → sem bônus", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorStatMods(st, domadorChar(), false), {});
  });

  it("em Fúria → +3 ATK/+3 AGI (mesmo perto)", () => {
    const st = bondedState();
    classDomadorOnCreatureDefeated(st, "dom-1");
    assert.deepEqual(classDomadorStatMods(st, domadorChar(), false), { atk: 3, agi: 3 });
    assert.deepEqual(classDomadorStatMods(st, domadorChar(), true), { atk: 3, agi: 3 });
  });

  it("não-Domador → sem mods", () => {
    const st = bondedState();
    assert.deepEqual(classDomadorStatMods(st, targetChar("x-1"), true), {});
  });

  it("sem vínculo nenhum → sem mods", () => {
    const st = emptyPassiveState();
    assert.deepEqual(classDomadorStatMods(st, domadorChar(), true), {});
  });
});

describe("Domador — Fúria ao perder a criatura (classDomadorOnCreatureDefeated)", () => {
  it("ativa a Fúria por 3 turnos e encerra o vínculo", () => {
    const st = bondedState();
    const r = classDomadorOnCreatureDefeated(st, "dom-1");
    assert.equal(r.activated, true);
    assert.match(r.note, /Fúria de Domador/);
    const e = st.entries.find((x) => x.id === "class:domador:laco");
    assert.equal(e.turnsRemaining, 3);
    assert.equal(e.meta.fury, true);
    assert.equal(e.meta.creatureId, undefined);
    // Sem creatureId, não compartilha mais nada.
    assert.deepEqual(classDomadorShareDamage(st, "dom-1", 50), { share: 0 });
  });

  it("segunda chamada não reativa (idempotente)", () => {
    const st = bondedState();
    classDomadorOnCreatureDefeated(st, "dom-1");
    assert.equal(classDomadorOnCreatureDefeated(st, "dom-1").activated, false);
  });

  it("sem vínculo → nada ativa", () => {
    const st = emptyPassiveState();
    assert.equal(classDomadorOnCreatureDefeated(st, "dom-1").activated, false);
  });
});

describe("Domador — Laço/Fúria no PvP (resolveAttack, código real)", () => {
  it("perto da criatura → nota de +2 AGI", () => {
    const st = bondedState();
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      domadorNearCreature: true,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Laço Bestial: AGI +2")));
  });

  it("longe da criatura → sem nota", () => {
    const st = bondedState();
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      domadorNearCreature: false,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Laço Bestial")));
  });

  it("em Fúria → nota de +3/+3", () => {
    const st = bondedState();
    classDomadorOnCreatureDefeated(st, "dom-1");
    const r = resolveAttack({
      attacker: domadorChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Fúria de Domador: ATK +3")));
  });
});

describe("Domador — Laço/Fúria no PvE (resolveEnemyAttack, código real)", () => {
  it("perto da criatura → nota de +2 AGI", () => {
    const st = bondedState();
    const r = resolveEnemyAttack({
      attacker: domadorChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      domadorNearCreature: true,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Laço Bestial: AGI +2")));
  });

  it("em Fúria → nota de +3/+3", () => {
    const st = bondedState();
    classDomadorOnCreatureDefeated(st, "dom-1");
    const r = resolveEnemyAttack({
      attacker: domadorChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.some((n) => n.includes("Fúria de Domador: ATK +3")));
  });

  it("inimigo atacante não ganha mods de Domador", () => {
    const st = bondedState();
    const r = resolveEnemyAttack({
      attacker: enemyTarget("gob-9"),
      defender: domadorChar(),
      kind: "physical",
      attackerRoll: 11,
      defenderRoll: 5,
      passiveState: st,
      domadorNearCreature: true,
    });
    assert.equal(r.hit, true);
    assert.ok(!r.notes.some((n) => n.includes("Laço Bestial") || n.includes("Fúria de Domador")));
  });
});
