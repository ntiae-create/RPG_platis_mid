/**
 * Testes do Ronin — Vingança dos 47 (11/12/2026). Importa o código
 * REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE
 * (resolveEnemyAttack). A ligação na loja (bloco de abate do
 * rollCombat) é testada em src/lib/store-ronin.test.ts.
 *
 * Decisão do Jota (11/12/2026): o "inimigo responsável" é QUEM DEU O
 * GOLPE FINAL no aliado. Leitura adotada: aliado derrotado → o Ronin
 * marca o responsável e causa +25% de dano contra ele até ele ser
 * derrotado (a marca limpa aí, morto por quem for). Se outro aliado
 * cair com a marca ativa, a marca NÃO troca — a descrição diz que a
 * Vingança não pode ser interrompida até o alvo ser derrotado; só
 * depois de cumprida uma nova queda marca um novo responsável. A
 * Postura de Espera e o crítico garantido já funcionavam e não foram
 * tocados (regressão no fim deste arquivo).
 *
 *   node --test --loader /tmp/alias-loader.mjs scripts/ronin.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as roninModule from "../src/lib/passives/class-rules-c.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const {
  classRoninOnTurnStart,
  classRoninConsume,
  classRoninVengeanceOnAllyDefeated,
  classRoninVengeanceDamageMult,
  classRoninVengeanceTarget,
  classRoninVengeanceOnDefeated,
} = roninModule;

function roninChar(id = "ron-1", hp = 50) {
  return {
    id, name: "Ronin", raceId: "humano", classId: "ronin",
    affinityId: "fisico", brasaoXp: 0, equipment: {},
    allocated: { hp: 0, mp: 0, est: 0, san: 0, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}
function allyChar(id = "ali-1") {
  return { ...roninChar(id), name: "Aliado", classId: "guerreiro" };
}
function enemyTarget(id = "gob-1") {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id, name: "Goblin", kind: "monster", level: 1, stats,
    current: { hp: 50, mp: 0, est: 0, san: 0 }, skills: [],
  };
}
function markedState(killerId = "gob-1", ronin = roninChar()) {
  const state = { entries: [] };
  classRoninVengeanceOnAllyDefeated(state, ronin, "ali-1", killerId);
  return state;
}

const origRandom = Math.random;
afterEach(() => { Math.random = origRandom; });

describe("Ronin — Vingança dos 47: marca do responsável (golpe final)", () => {
  it("aliado derrotado → marca quem deu o golpe final", () => {
    const state = { entries: [] };
    const ronin = roninChar();
    const r = classRoninVengeanceOnAllyDefeated(state, ronin, "ali-1", "gob-1");
    assert.equal(r.marked, true);
    assert.match(r.note, /Vingança dos 47/);
    assert.equal(classRoninVengeanceTarget(state, ronin), "gob-1");
    const e = state.entries.find((x) => x.id === "class:ronin:vinganca");
    assert.equal(e.active, true);
    assert.equal(e.meta.fallenId, "ali-1");
  });

  it("+25% contra o responsável; dano normal contra outro alvo", () => {
    const ronin = roninChar();
    const state = markedState("gob-1", ronin);
    assert.equal(classRoninVengeanceDamageMult(state, ronin, "gob-1").mult, 1.25);
    assert.match(classRoninVengeanceDamageMult(state, ronin, "gob-1").note, /\+25%/);
    assert.equal(classRoninVengeanceDamageMult(state, ronin, "gob-2").mult, 1);
    assert.equal(classRoninVengeanceDamageMult({ entries: [] }, ronin, "gob-1").mult, 1);
  });

  it("não-Ronin não marca nem ganha +25%", () => {
    const state = { entries: [] };
    const aliado = allyChar();
    assert.equal(classRoninVengeanceOnAllyDefeated(state, aliado, "ali-2", "gob-1").marked, false);
    const marcado = markedState("gob-1");
    assert.equal(classRoninVengeanceDamageMult(marcado, aliado, "gob-1").mult, 1);
    assert.equal(classRoninVengeanceTarget(marcado, aliado), null);
  });

  it("outro aliado cai com a marca ativa → marca NÃO troca (não interrompe)", () => {
    const ronin = roninChar();
    const state = markedState("gob-1", ronin);
    const r = classRoninVengeanceOnAllyDefeated(state, ronin, "ali-2", "gob-2");
    assert.equal(r.marked, false);
    assert.equal(r.kept, true);
    assert.equal(classRoninVengeanceTarget(state, ronin), "gob-1");
  });

  it("responsável derrotado → marca limpa; nova queda marca novo responsável", () => {
    const ronin = roninChar();
    const state = markedState("gob-1", ronin);
    assert.deepEqual(classRoninVengeanceOnDefeated(state, "gob-1"), ["ron-1"]);
    assert.equal(classRoninVengeanceTarget(state, ronin), null);
    assert.equal(classRoninVengeanceDamageMult(state, ronin, "gob-1").mult, 1);
    const r = classRoninVengeanceOnAllyDefeated(state, ronin, "ali-2", "gob-2");
    assert.equal(r.marked, true);
    assert.equal(classRoninVengeanceTarget(state, ronin), "gob-2");
  });

  it("derrotado que não é o responsável não limpa a marca", () => {
    const ronin = roninChar();
    const state = markedState("gob-1", ronin);
    assert.deepEqual(classRoninVengeanceOnDefeated(state, "gob-2"), []);
    assert.equal(classRoninVengeanceTarget(state, ronin), "gob-1");
  });

  it("dois Ronins marcam o mesmo responsável; a queda dele limpa os dois", () => {
    const state = { entries: [] };
    const r1 = roninChar("ron-1");
    const r2 = roninChar("ron-2");
    classRoninVengeanceOnAllyDefeated(state, r1, "ali-1", "gob-1");
    classRoninVengeanceOnAllyDefeated(state, r2, "ali-1", "gob-1");
    assert.equal(classRoninVengeanceTarget(state, r1), "gob-1");
    assert.equal(classRoninVengeanceTarget(state, r2), "gob-1");
    assert.deepEqual(classRoninVengeanceOnDefeated(state, "gob-1").sort(), ["ron-1", "ron-2"]);
  });

  it("Ronin caído não marca; Ronin caído é aliado para outro Ronin", () => {
    const state = { entries: [] };
    assert.equal(
      classRoninVengeanceOnAllyDefeated(state, roninChar("ron-1", 0), "ali-1", "gob-1").marked,
      false,
    );
    const outro = roninChar("ron-2");
    assert.equal(
      classRoninVengeanceOnAllyDefeated(state, outro, "ron-1", "gob-1").marked,
      true,
      "o Ronin que caiu conta como aliado derrotado",
    );
    assert.equal(classRoninVengeanceTarget(state, outro), "gob-1");
  });

  it("o Ronin não marca a si mesmo (nem como caído, nem como responsável)", () => {
    const ronin = roninChar();
    assert.equal(
      classRoninVengeanceOnAllyDefeated({ entries: [] }, ronin, "ron-1", "gob-1").marked,
      false,
    );
    assert.equal(
      classRoninVengeanceOnAllyDefeated({ entries: [] }, ronin, "ali-1", "ron-1").marked,
      false,
    );
  });
});

describe("Ronin — Vingança dos 47 nos resolvers (PvP e PvE)", () => {
  it("PvP: acerto no responsável (personagem) → +25% de dano", () => {
    Math.random = () => 0.5;
    const ronin = roninChar();
    const sem = resolveAttack({
      attacker: ronin, defender: allyChar("rival-1"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const com = resolveAttack({
      attacker: ronin, defender: allyChar("rival-1"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: markedState("rival-1", ronin),
    });
    assert.equal(com.hit, true);
    assert.ok(com.damage > sem.damage, `+25% no PvP (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Vingança dos 47 +25%")));
  });

  it("PvP: acerto em outro personagem → sem +25%", () => {
    Math.random = () => 0.5;
    const ronin = roninChar();
    const res = resolveAttack({
      attacker: ronin, defender: allyChar("rival-2"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: markedState("rival-1", ronin),
    });
    assert.equal(res.hit, true);
    assert.ok(!res.notes.some((n) => n.includes("Vingança")));
  });

  it("PvE: acerto no responsável (inimigo) → +25% de dano, com log", () => {
    Math.random = () => 0.5;
    const ronin = roninChar();
    const sem = resolveEnemyAttack({
      attacker: ronin, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const com = resolveEnemyAttack({
      attacker: ronin, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: markedState("gob-1", ronin),
    });
    assert.equal(com.hit, true);
    assert.ok(com.damage > sem.damage, `+25% no PvE (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Vingança dos 47 +25%")));
    assert.ok(com.log.some((l) => l.text.includes("Vingança dos 47 +25%")));
  });

  it("PvE: acerto em outro inimigo → sem +25%; erro não consome a marca", () => {
    Math.random = () => 0.5;
    const ronin = roninChar();
    // Confronto com DEF (12/12/2026): com ATK alocado +20 o "erro"
    // (3 contra 15, DEF 0) acertaria; sem o bônus, erra de verdade
    // e o acerto no outro inimigo (12 contra 5) continua valendo.
    ronin.allocated.atk = 0;
    const state = markedState("gob-1", ronin);
    const outro = resolveEnemyAttack({
      attacker: ronin, defender: enemyTarget("gob-2"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state,
    });
    assert.ok(!outro.notes.some((n) => n.includes("Vingança")));
    const erro = resolveEnemyAttack({
      attacker: ronin, defender: enemyTarget("gob-1"), kind: "physical",
      attackerRoll: 3, defenderRoll: 15, passiveState: state,
    });
    assert.equal(erro.hit, false);
    assert.equal(classRoninVengeanceTarget(state, ronin), "gob-1", "marca continua após erro");
  });

  it("Postura de Espera + Vingança no mesmo golpe: os dois bônus valem (PvP)", () => {
    Math.random = () => 0.5;
    const ronin = roninChar();
    const state = markedState("rival-1", ronin);
    classRoninOnTurnStart(state, ronin, false); // arma a Postura
    const res = resolveAttack({
      attacker: ronin, defender: allyChar("rival-1"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: state,
    });
    assert.ok(res.notes.some((n) => n.includes("Ronin +50%")), "Postura +50%");
    assert.ok(res.notes.some((n) => n.includes("Vingança dos 47 +25%")), "Vingança +25%");
    assert.equal(classRoninVengeanceTarget(state, ronin), "rival-1", "Vingança não consome");
  });
});

describe("Ronin — Postura de Espera e crítico garantido (regressão)", () => {
  it("sem atacar no turno → Postura arma; próximo ataque +50% e consome", () => {
    const ronin = roninChar();
    const state = { entries: [] };
    assert.match(classRoninOnTurnStart(state, ronin, false), /Postura de Espera/);
    const uso = classRoninConsume(state, ronin, 1);
    assert.equal(uso.mult, 1.5);
    assert.equal(uso.forceCrit, false);
    assert.equal(classRoninConsume(state, ronin, 1).mult, 1, "consumida: segundo ataque normal");
  });

  it("alvo com ≤30% de HP → crítico garantido no ataque da Postura", () => {
    const ronin = roninChar();
    const state = { entries: [] };
    classRoninOnTurnStart(state, ronin, false);
    const uso = classRoninConsume(state, ronin, 0.3);
    assert.equal(uso.mult, 1.5);
    assert.equal(uso.forceCrit, true);
  });

  it("atacou no turno → não entra em Postura", () => {
    const ronin = roninChar();
    const state = { entries: [] };
    assert.equal(classRoninOnTurnStart(state, ronin, true), null);
    assert.equal(classRoninConsume(state, ronin, 0.1).mult, 1);
  });
});
