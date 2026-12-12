/**
 * Testes da mecânica do Cavaleiro Celeste — Descida Celestial
 * (11/12/2026). Importa o código REAL: o corpo da passiva no payload
 * gerado (src/lib/passives/class-rules-c.ts) e os dois resolvers de
 * combate (src/lib/combat.ts) — PvP (resolveAttack) e PvE
 * (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): a Descida NÃO conta como ação — 1x por
 * turno, enquanto aéreo, ataque com +30% de dano e desce ao chão logo
 * depois, sem gastar a ação do turno. O estado aéreo já existia
 * (Ascensão no início do combate: +2 AGI, −30% corpo a corpo).
 * Leitura documentada: erro também pousa e gasta a Descida do turno
 * (a loja chama classCavaleiroCelesteLandDescida após a rolagem);
 * sem re-ascensão prevista — pousou, fica no chão.
 *
 * Roda com o loader de alias (mesmo padrão do Cavaleiro/Dançarino):
 *   node --test --loader /tmp/alias-loader.mjs scripts/cavaleiro-celeste.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as celesteModule from "../src/lib/passives/class-rules-c.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classCavaleiroCelesteCombatStart,
  classCavaleiroCelesteStatMods,
  classCavaleiroCelesteDamageTakenMult,
  classCavaleiroCelesteIsAirborne,
  classCavaleiroCelesteArmDescida,
  classCavaleiroCelesteConsumeDescida,
  classCavaleiroCelesteLandDescida,
  classCavaleiroCelesteResetTurn,
} = celesteModule;

function celesteChar() {
  return {
    id: "cel-1",
    name: "Celeste",
    raceId: "humano",
    classId: "cavaleiro-celeste",
    affinityId: "luz",
    brasaoXp: 0,
    equipment: {},
    allocated: { hp: 0, mp: 0, est: 0, san: 0, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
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

function enemyTarget(id = "gob-1", atk = 1) {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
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

function airborneState(ch = celesteChar()) {
  const state = { entries: [] };
  classCavaleiroCelesteCombatStart(state, ch);
  return state;
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Cavaleiro Celeste — Ascensão (estado aéreo existente)", () => {
  it("início do combate: aéreo, +2 AGI, −30% corpo a corpo (não mágico)", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), true);
    assert.deepEqual(classCavaleiroCelesteStatMods(state, cel), { agi: 2 });
    assert.equal(classCavaleiroCelesteDamageTakenMult(state, cel, "physical"), 0.7);
    assert.equal(classCavaleiroCelesteDamageTakenMult(state, cel, "magical"), 1);
  });

  it("não-Celeste não ascende nem arma Descida", () => {
    const guerreiro = { ...celesteChar(), classId: "guerreiro" };
    const state = { entries: [] };
    assert.equal(classCavaleiroCelesteCombatStart(state, guerreiro), null);
    assert.equal(classCavaleiroCelesteArmDescida(state, guerreiro), false);
    assert.equal(state.entries.length, 0);
  });
});

describe("Cavaleiro Celeste — Descida (corpo)", () => {
  it("armar + consumir: +30%, pousa e perde +2 AGI e −30%", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), true);
    const r = classCavaleiroCelesteConsumeDescida(state, cel);
    assert.equal(r.mult, 1.3);
    assert.match(r.note, /Descida Celestial \+30%/);
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), false, "pousou");
    assert.deepEqual(classCavaleiroCelesteStatMods(state, cel), {}, "sem +2 AGI no chão");
    assert.equal(classCavaleiroCelesteDamageTakenMult(state, cel, "physical"), 1, "sem −30% no chão");
    // Consumiu: não dispara de novo.
    assert.equal(classCavaleiroCelesteConsumeDescida(state, cel).mult, 1);
  });

  it("no chão não arma (precisa estar aéreo)", () => {
    const cel = celesteChar();
    const state = { entries: [] };
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), false);
  });

  it("armar duas vezes seguidas: a segunda é recusada", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), true);
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), false);
  });

  it("1x por turno: mesmo voltando ao ar, `used` bloqueia até o reset do turno", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    classCavaleiroCelesteConsumeDescida(state, cel);
    // Simula uma re-ascensão futura (efeito externo): volta ao ar no
    // mesmo turno — a flag `used` ainda bloqueia a 2ª Descida.
    const ar = state.entries.find((e) => e.id === "class:celeste:ar");
    ar.active = true;
    ar.meta = { aereo: true };
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), false, "já desceu neste turno");
    classCavaleiroCelesteResetTurn(state, cel);
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), true, "novo turno libera");
  });

  it("reset do turno não levanta quem pousou (sem re-ascensão)", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    classCavaleiroCelesteConsumeDescida(state, cel);
    classCavaleiroCelesteResetTurn(state, cel);
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), false);
    assert.equal(classCavaleiroCelesteArmDescida(state, cel), false, "no chão não desce");
  });

  it("erro: LandDescida pousa e gasta a Descida do turno", () => {
    const cel = celesteChar();
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    assert.equal(classCavaleiroCelesteLandDescida(state, cel), true);
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), false);
    const d = state.entries.find((e) => e.id === "class:celeste:descida");
    assert.equal(d.meta.used, true);
    assert.equal(d.meta.armed, false);
    // Sem Descida armada, LandDescida é no-op.
    assert.equal(classCavaleiroCelesteLandDescida(state, cel), false);
  });
});

describe("Cavaleiro Celeste — resolvers (PvP e PvE)", () => {
  it("PvP: acerto com Descida armada → +30% exato e pousa", () => {
    Math.random = () => 0.5;
    const cel = celesteChar();
    const semState = airborneState(cel);
    const sem = resolveAttack({
      attacker: cel,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: semState,
    });
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    const com = resolveAttack({
      attacker: cel,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(com.hit, true);
    assert.equal(com.damage, Math.round(sem.damage * 1.3), `+30% (${com.damage} vs ${sem.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Descida Celestial")));
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), false, "pousou após o acerto");
  });

  it("PvP: erro não consome nos resolvers (a loja pousa depois)", () => {
    Math.random = () => 0.5;
    const cel = celesteChar();
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    const res = resolveAttack({
      attacker: cel,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 2,
      defenderRoll: 19,
      passiveState: state,
    });
    assert.equal(res.hit, false);
    const d = state.entries.find((e) => e.id === "class:celeste:descida");
    assert.equal(d.meta.armed, true, "continua armada até a loja pousar");
  });

  it("PvE: acerto com Descida armada → +30% e pousa", () => {
    Math.random = () => 0.5;
    const cel = celesteChar();
    const sem = resolveEnemyAttack({
      attacker: cel,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: airborneState(cel),
    });
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    const com = resolveEnemyAttack({
      attacker: cel,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(com.hit, true);
    assert.equal(com.damage, Math.round(sem.damage * 1.3), `+30% no PvE (${com.damage} vs ${sem.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Descida Celestial")));
    assert.equal(classCavaleiroCelesteIsAirborne(state, cel), false);
  });

  it("PvE: Celeste aéreo defensor toma −30% corpo a corpo de inimigo", () => {
    Math.random = () => 0.5;
    const cel = celesteChar();
    const noAr = resolveEnemyAttack({
      attacker: enemyTarget("gob-atk", 20),
      defender: cel,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: airborneState(cel),
    });
    const noChao = resolveEnemyAttack({
      attacker: enemyTarget("gob-atk", 20),
      defender: cel,
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(noAr.hit, true);
    assert.equal(noAr.damage, Math.round(noChao.damage * 0.7), `−30% no PvE (${noAr.damage} vs ${noChao.damage})`);
    assert.ok(noAr.notes.some((n) => n.includes("-30%")));
  });

  it("PvE: erro não consome a Descida nos resolvers", () => {
    Math.random = () => 0.5;
    const cel = celesteChar();
    // Confronto com DEF (12/12/2026): com ATK alocado +20 o golpe
    // acertaria mesmo rolando 2 contra DEF 0; sem o bônus, erra.
    cel.allocated.atk = 0;
    const state = airborneState(cel);
    classCavaleiroCelesteArmDescida(state, cel);
    const res = resolveEnemyAttack({
      attacker: cel,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 2,
      defenderRoll: 19,
      passiveState: state,
    });
    assert.equal(res.hit, false);
    const d = state.entries.find((e) => e.id === "class:celeste:descida");
    assert.equal(d.meta.armed, true);
  });

  it("inimigo atacante não ganha Descida (sem classe)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const res = resolveEnemyAttack({
      attacker: enemyTarget("gob-atk"),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 14,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.ok(!res.notes.some((n) => n.includes("Descida")));
  });
});
