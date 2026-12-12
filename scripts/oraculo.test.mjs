/**
 * Testes do Oráculo — Presságio (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 * A ligação na loja (prever gasta a ação do turno, resolução nas ações
 * reais) fica em src/lib/store-oraculo.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026):
 * - Premonição/Preparação de início de combate fica como está.
 * - Prever = ação do turno: escolhe 1 inimigo e o tipo da próxima
 *   ação dele ("ataque" / "movimento" / "skill").
 * - Acertou = +1 stack; fez outra coisa = sem stack, previsão expira.
 * - Com 3 stacks, o próximo ataque DAQUELE inimigo contra o Oráculo
 *   é evitado automaticamente (dano 0) e os stacks zeram; só consome
 *   se o ataque acertaria.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Clérigo):
 *   node --test --loader /tmp/alias-loader.mjs scripts/oraculo.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as oraculoModule from "../src/lib/passives/class-rules-b.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const {
  classOraculoCombatStart,
  classOraculoPredict,
  classOraculoResolvePrediction,
  classOraculoTryDodge,
} = oraculoModule;

function char(id, classId, hp = 80, allocated = {}) {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "luz",
    brasaoXp: 0,
    equipment: {},
    allocated,
    skills: [],
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}

function enemy(id = "eco-1", atk = 20) {
  return {
    id,
    name: "Eco Oco",
    kind: "monster",
    level: 1,
    stats: { hp: 100, mp: 0, est: 0, san: 0, atk, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
    current: { hp: 100, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function freshState(oraculo) {
  const state = { entries: [] };
  classOraculoCombatStart(state, oraculo);
  return state;
}

function prepEntry(state, id) {
  return state.entries.find((e) => e.characterId === id && e.id === "class:oraculo:prep");
}

/** Arma e acerta previsões até o Oráculo ter `n` stacks contra `targetId`. */
function stacksAgainst(state, oraculo, targetId, n) {
  for (let i = 0; i < n; i++) {
    assert.equal(classOraculoPredict(state, oraculo, targetId, "ataque").armed, true);
    const r = classOraculoResolvePrediction(state, targetId, "ataque");
    assert.equal(r.length, 1);
    assert.equal(r[0].correct, true);
  }
  assert.equal(prepEntry(state, oraculo.id).stacks, n);
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Oráculo — Premonição/Preparação (intacta)", () => {
  it("início de combate entra em Preparação, sem stacks", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = { entries: [] };
    const note = classOraculoCombatStart(state, oraculo);
    assert.match(note, /Preparação/);
    const e = prepEntry(state, "ora-1");
    assert.equal(e.active, true);
    assert.equal(e.meta.preparacao, true);
    assert.equal(e.stacks ?? 0, 0);
  });

  it("outra classe não ganha Preparação", () => {
    const state = { entries: [] };
    assert.equal(classOraculoCombatStart(state, char("g-1", "guerreiro")), null);
    assert.equal(state.entries.length, 0);
  });
});

describe("Oráculo — prever e resolver", () => {
  it("acerto nos 3 tipos concede +1 stack cada", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    for (const kind of ["ataque", "movimento", "skill"]) {
      assert.equal(classOraculoPredict(state, oraculo, "eco-1", kind).armed, true);
      const r = classOraculoResolvePrediction(state, "eco-1", kind);
      assert.equal(r.length, 1);
      assert.equal(r[0].correct, true);
    }
    assert.equal(prepEntry(state, "ora-1").stacks, 3);
    assert.equal(prepEntry(state, "ora-1").meta.dodgeTargetId, "eco-1");
  });

  it("erro: sem stack e a previsão expira (não espera ação futura)", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    classOraculoPredict(state, oraculo, "eco-1", "movimento");
    const r = classOraculoResolvePrediction(state, "eco-1", "ataque");
    assert.equal(r[0].correct, false);
    assert.equal(prepEntry(state, "ora-1").stacks, 0);
    // Expirou: ele se mover depois não resolve mais nada.
    assert.deepEqual(classOraculoResolvePrediction(state, "eco-1", "movimento"), []);
  });

  it("ação de outro combatente não resolve a previsão", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    classOraculoPredict(state, oraculo, "eco-1", "ataque");
    assert.deepEqual(classOraculoResolvePrediction(state, "outro-1", "ataque"), []);
    assert.equal(prepEntry(state, "ora-1").meta.predictTargetId, "eco-1");
  });

  it("prever de novo substitui a previsão pendente", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    classOraculoPredict(state, oraculo, "eco-1", "ataque");
    classOraculoPredict(state, oraculo, "eco-2", "skill");
    assert.deepEqual(classOraculoResolvePrediction(state, "eco-1", "ataque"), []);
    const r = classOraculoResolvePrediction(state, "eco-2", "skill");
    assert.equal(r[0].correct, true);
  });

  it("previsão inválida não arma: si mesmo, outra classe, tipo errado", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    assert.equal(classOraculoPredict(state, oraculo, "ora-1", "ataque").armed, false);
    assert.equal(classOraculoPredict(state, char("g-1", "guerreiro"), "eco-1", "ataque").armed, false);
    assert.equal(classOraculoPredict(state, oraculo, "eco-1", "fugir").armed, false);
    assert.equal(prepEntry(state, "ora-1").meta.predictTargetId, undefined);
  });

  it("acertar já com 3 stacks mantém 3 e troca o inimigo da esquiva", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "eco-1", 3);
    classOraculoPredict(state, oraculo, "eco-2", "ataque");
    classOraculoResolvePrediction(state, "eco-2", "ataque");
    assert.equal(prepEntry(state, "ora-1").stacks, 3);
    assert.equal(prepEntry(state, "ora-1").meta.dodgeTargetId, "eco-2");
  });
});

describe("Oráculo — esquiva automática aos 3 stacks (corpo)", () => {
  it("só contra o inimigo previsto, consome os stacks uma vez", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "eco-1", 3);
    assert.equal(classOraculoTryDodge(state, oraculo, "eco-2").dodged, false);
    assert.equal(prepEntry(state, "ora-1").stacks, 3);
    assert.equal(classOraculoTryDodge(state, oraculo, "eco-1").dodged, true);
    assert.equal(prepEntry(state, "ora-1").stacks, 0);
    assert.equal(classOraculoTryDodge(state, oraculo, "eco-1").dodged, false);
  });

  it("com menos de 3 stacks não esquiva", () => {
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "eco-1", 2);
    assert.equal(classOraculoTryDodge(state, oraculo, "eco-1").dodged, false);
    assert.equal(prepEntry(state, "ora-1").stacks, 2);
  });
});

describe("Oráculo — esquiva nos resolvers", () => {
  it("PvP: ataque que acertaria vira dano 0 e zera os stacks", () => {
    Math.random = () => 0.5;
    const oraculo = char("ora-1", "oraculo");
    const rival = char("riv-1", "guerreiro", 80, { atk: 20 });
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "riv-1", 3);
    const res = resolveAttack({
      attacker: rival, defender: oraculo, kind: "physical",
      attackerRoll: 18, defenderRoll: 5, passiveState: state,
    });
    assert.equal(res.hit, false);
    assert.equal(res.damage, 0);
    assert.equal(prepEntry(state, "ora-1").stacks, 0);
    assert.match(res.log.map((l) => l.text).join("\n"), /evita automaticamente \(dano 0\)/);
  });

  it("PvP: erro do inimigo não consome os stacks; outro atacante acerta normal", () => {
    Math.random = () => 0.5;
    const oraculo = char("ora-1", "oraculo");
    // Confronto com DEF (12/12/2026): o rival erra de verdade —
    // ATK 8 rolando 3 contra DEF 8 do Oráculo rolando 15 (11 × 23).
    // Com ATK alocado +20 ele acertaria e a esquiva consumiria.
    const rival = char("riv-1", "guerreiro", 80, { atk: 0 });
    const outro = char("out-1", "guerreiro", 80, { atk: 20 });
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "riv-1", 3);
    const miss = resolveAttack({
      attacker: rival, defender: oraculo, kind: "physical",
      attackerRoll: 3, defenderRoll: 15, passiveState: state,
    });
    assert.equal(miss.damage, 0);
    assert.equal(prepEntry(state, "ora-1").stacks, 3);
    const hitOther = resolveAttack({
      attacker: outro, defender: oraculo, kind: "physical",
      attackerRoll: 18, defenderRoll: 5, passiveState: state,
    });
    assert.equal(hitOther.hit, true);
    assert.ok(hitOther.damage > 0);
    assert.equal(prepEntry(state, "ora-1").stacks, 3);
  });

  it("PvE: ataque do inimigo previsto vira dano 0 e zera os stacks", () => {
    Math.random = () => 0.5;
    const oraculo = char("ora-1", "oraculo");
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "eco-1", 3);
    const res = resolveEnemyAttack({
      attacker: enemy("eco-1"), defender: oraculo, kind: "physical",
      attackerRoll: 18, defenderRoll: 5, passiveState: state,
    });
    assert.equal(res.hit, false);
    assert.equal(res.damage, 0);
    assert.equal(prepEntry(state, "ora-1").stacks, 0);
  });

  it("PvE: sem 3 stacks o inimigo acerta normal; Oráculo atacando não é afetado", () => {
    Math.random = () => 0.5;
    const oraculo = char("ora-1", "oraculo", 80, { atk: 20 });
    const state = freshState(oraculo);
    stacksAgainst(state, oraculo, "eco-1", 2);
    const taken = resolveEnemyAttack({
      attacker: enemy("eco-1"), defender: oraculo, kind: "physical",
      attackerRoll: 18, defenderRoll: 5, passiveState: state,
    });
    assert.equal(taken.hit, true);
    assert.ok(taken.damage > 0);
    const dealt = resolveEnemyAttack({
      attacker: oraculo, defender: enemy("eco-1"), kind: "physical",
      attackerRoll: 18, defenderRoll: 5, passiveState: state,
    });
    assert.equal(dealt.hit, true);
    assert.ok(dealt.damage > 0);
    assert.equal(prepEntry(state, "ora-1").stacks, 2);
  });
});
