/**
 * Testes da mecânica do Druida — Comunhão Natural (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): "Natureza" é apenas o nome do stack —
 * não é filtro por afinidade nem lista de skills. Os ataques básicos e
 * as skills do Druida dão +1 stack de Natureza. Aos 3 stacks, a Comunhão
 * dispara: cura 10% do HP máx + 10% do MP máx e +2 INT por 2 turnos,
 * e os stacks zeram. O bônus de terreno (+2 DEF/+2 RES em terreno
 * natural) já funcionava e não muda.
 *
 * Conta por acerto (mesmo padrão do Monge/Cryomante): um erro não dá
 * stack. A cura e o +2 INT são consumidos pela loja (res.druidaComunhao)
 * — aqui o resolver só sinaliza o disparo; a aplicação é coberta no
 * teste da loja (src/lib/store-druida.test.ts).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes do Monge, do Mago, do
 * Cryomante e do Runomante):
 *   node --test --loader /tmp/alias-loader.mjs scripts/druida.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as druidaModule from "../src/lib/passives/class-rules-b.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
  applyCombatStatusStats,
} from "../src/lib/combat.ts";
import { finalStats } from "../src/lib/stats.ts";

const { classDruidaOnHit, classDruidaStatMods } = druidaModule;

function druidaChar() {
  return {
    id: "dru-1",
    name: "Druida",
    raceId: "humano",
    classId: "druida",
    affinityId: "terra",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function targetChar() {
  return {
    id: "tgt-1",
    name: "Alvo",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyTarget() {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 50, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function natEntry(state) {
  return state.entries.find((e) => e.id === "class:druida:natureza");
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Druida — Comunhão Natural: stacks de Natureza (função real)", () => {
  it("não-Druida não ganha stack nem dispara", () => {
    const state = { entries: [] };
    const guerreiro = { ...druidaChar(), classId: "guerreiro" };
    const r = classDruidaOnHit(state, guerreiro);
    assert.equal(r.comunhao, false);
    assert.deepEqual(r.notes, []);
    assert.equal(natEntry(state), undefined);
  });

  it("1º acerto → 1/3; 2º → 2/3; sem Comunhão", () => {
    const state = { entries: [] };
    const ch = druidaChar();
    const r1 = classDruidaOnHit(state, ch);
    assert.equal(r1.comunhao, false);
    assert.equal(natEntry(state)?.stacks, 1);
    assert.ok(r1.notes.join(" ").includes("Natureza 1/3"));
    const r2 = classDruidaOnHit(state, ch);
    assert.equal(r2.comunhao, false);
    assert.equal(natEntry(state)?.stacks, 2);
    assert.ok(r2.notes.join(" ").includes("Natureza 2/3"));
  });

  it("3º acerto → Comunhão dispara e os stacks zeram", () => {
    const state = { entries: [] };
    const ch = druidaChar();
    classDruidaOnHit(state, ch);
    classDruidaOnHit(state, ch);
    const r3 = classDruidaOnHit(state, ch);
    assert.equal(r3.comunhao, true);
    assert.equal(natEntry(state)?.stacks, 0);
    assert.ok(r3.notes.join(" ").includes("Comunhão com a Natureza"));
  });

  it("após a Comunhão, o próximo acerto volta a 1/3", () => {
    const state = { entries: [] };
    const ch = druidaChar();
    classDruidaOnHit(state, ch);
    classDruidaOnHit(state, ch);
    classDruidaOnHit(state, ch);
    const r4 = classDruidaOnHit(state, ch);
    assert.equal(r4.comunhao, false);
    assert.equal(natEntry(state)?.stacks, 1);
  });
});

describe("Druida — bônus de terreno continua funcionando (função real)", () => {
  it("terreno natural → +2 DEF e +2 RES; sem ele → nada", () => {
    assert.deepEqual(classDruidaStatMods(druidaChar(), true), { def: 2, res: 2 });
    assert.deepEqual(classDruidaStatMods(druidaChar(), false), {});
  });

  it("não-Druida em terreno natural → nada", () => {
    const guerreiro = { ...druidaChar(), classId: "guerreiro" };
    assert.deepEqual(classDruidaStatMods(guerreiro, true), {});
  });
});

describe("Druida — Comunhão no PvP (resolveAttack, código real)", () => {
  it("3 acertos básicos → druidaComunhao no 3º; os 2 primeiros, não", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: druidaChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveAttack(base);
    assert.equal(r1.hit, true);
    assert.equal(r1.druidaComunhao, false);
    assert.ok(r1.notes.join(" ").includes("Natureza 1/3"));
    const r2 = resolveAttack({ ...base, passiveState: r1.passiveState });
    assert.equal(r2.hit, true);
    assert.equal(r2.druidaComunhao, false);
    assert.ok(r2.notes.join(" ").includes("Natureza 2/3"));
    const r3 = resolveAttack({ ...base, passiveState: r2.passiveState });
    assert.equal(r3.hit, true);
    assert.equal(r3.druidaComunhao, true);
    assert.ok(r3.notes.join(" ").includes("Comunhão com a Natureza"));
    assert.equal(natEntry(r3.passiveState)?.stacks, 0);
  });

  it("skill ofensiva que acerta também dá stack", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const skill = {
      id: "druida-golpe",
      slot: 0,
      name: "Golpe da Natureza",
      affinity: "terra",
      description: "skill de teste do Druida",
      type: "ataque",
      cost: { hp: 0, mp: 0, est: 0 },
      target: "unico",
      areaCount: 0,
      areaSquares: 0,
      direction: "cima",
      range: 5,
      duration: 0,
      cooldown: 0,
      status: "approved",
    };
    const r = resolveAttack({
      attacker: druidaChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      skill,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.ok(r.notes.join(" ").includes("Natureza 1/3"));
    assert.equal(natEntry(r.passiveState)?.stacks, 1);
  });

  it("erro não dá stack (só conta acerto)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveAttack({
      attacker: druidaChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(r.druidaComunhao, false);
    assert.equal(natEntry(r.passiveState)?.stacks ?? 0, 0);
  });
});

describe("Druida — Comunhão no PvE (resolveEnemyAttack, código real)", () => {
  it("3 acertos básicos → druidaComunhao no 3º; os 2 primeiros, não", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: druidaChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    };
    const r1 = resolveEnemyAttack(base);
    assert.equal(r1.hit, true);
    assert.equal(r1.druidaComunhao, false);
    const r2 = resolveEnemyAttack({ ...base, passiveState: r1.passiveState });
    assert.equal(r2.hit, true);
    assert.equal(r2.druidaComunhao, false);
    const r3 = resolveEnemyAttack({ ...base, passiveState: r2.passiveState });
    assert.equal(r3.hit, true);
    assert.equal(r3.druidaComunhao, true);
    assert.ok(r3.notes.join(" ").includes("Comunhão com a Natureza"));
    assert.equal(natEntry(r3.passiveState)?.stacks, 0);
  });

  it("erro no PvE não dá stack", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveEnemyAttack({
      attacker: druidaChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(r.druidaComunhao, false);
    assert.equal(natEntry(r.passiveState)?.stacks ?? 0, 0);
  });

  it("inimigo atacante não ganha stack de Natureza", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const r = resolveEnemyAttack({
      attacker: enemyTarget(),
      defender: druidaChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.equal(r.druidaComunhao, false);
    assert.equal(natEntry(r.passiveState), undefined);
  });
});

describe("Druida — +2 INT da Comunhão vale via status 'int' com power 2", () => {
  it("status int power 2 soma +2 no INT (o Bardo usa power 1 para +1)", () => {
    const ch = druidaChar();
    const base = finalStats(ch);
    const buffed = applyCombatStatusStats(base, ch.id, [
      {
        id: "int",
        targetId: ch.id,
        sourceId: ch.id,
        stacks: 1,
        duration: 2,
        power: 2,
      },
    ]);
    assert.equal(buffed.int, base.int + 2);
  });
});
