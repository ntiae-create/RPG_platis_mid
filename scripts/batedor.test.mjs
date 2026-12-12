/**
 * Testes do Batedor — Olhos do Predador + integração do Rastro do
 * Caçador (12/12/2026). Importa o código REAL: o corpo no payload
 * gerado (src/lib/passives/class-rules-a.ts) e os dois resolvers de
 * combate (src/lib/combat.ts) — PvP (resolveAttack) e PvE
 * (resolveEnemyAttack). A ligação na loja/painel é testada em
 * src/lib/store-batedor.test.ts.
 *
 * Padrão aprovado pelo Jota (12/12/2026): estados escondido (mestre
 * marca — skill de furtividade fica para depois) e revelado (2
 * turnos); Batedor detecta escondidos a até 6 casas e revela aos
 * aliados ("aliados próximos" = todos os aliados, o motor não tem
 * times); aliados +20% contra revelado; Batedor sem penalidade de
 * precisão contra escondidos. Penalidade de precisão contra
 * escondido não revelado: rolagem < 12 falha — mesmo valor da
 * Cegueira, a única penalidade de precisão que o motor já tinha
 * (valor escolhido para o Jota confirmar). Caçador continua vendo
 * escondido a ≤50% HP só pra ele, sem bônus, e a Marca dele segue
 * intacta (empilha com o +20% do revelado).
 *
 *   node --test --loader /tmp/alias-loader.mjs scripts/batedor.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as batedorModule from "../src/lib/passives/class-rules-a.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const {
  combatSetHidden,
  combatIsHidden,
  combatIsRevealed,
  classBatedorDetects,
  classBatedorScan,
  classBatedorDamageMult,
  combatHiddenPrecisionMisses,
  classCacadorCanSee,
  classCacadorOnHit,
  BATEDOR_DETECT_RANGE,
  BATEDOR_REVEAL_TURNS,
  HIDDEN_PRECISION_FAIL_BELOW,
} = batedorModule;

function char(id, classId, hp = 50) {
  return {
    id, name: id, raceId: "humano", classId,
    affinityId: "fisico", brasaoXp: 0, equipment: {},
    allocated: { hp: 0, mp: 0, est: 0, san: 0, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}
const batedor = (id = "bat-1", hp = 50) => char(id, "batedor", hp);
const cacador = (id = "cac-1", hp = 50) => char(id, "cacador", hp);
const aliado = (id = "ali-1", hp = 50) => char(id, "guerreiro", hp);

function hiddenState(targetId = "gob-1") {
  const state = { entries: [] };
  combatSetHidden(state, targetId, true);
  return state;
}
function revealedState(targetId = "gob-1") {
  const state = hiddenState(targetId);
  classBatedorScan(state, batedor(), [{ id: targetId, hp: 80, pos: { x: 5, y: 2 } }], { x: 1, y: 2 });
  return state;
}
function enemy(id = "gob-1", hp = 100) {
  return {
    id, name: "Goblin",
    stats: { hp: 100, mp: 0, est: 0, san: 50, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
  };
}

describe("Batedor — detecção a até 6 casas", () => {
  it("constantes do padrão aprovado", () => {
    assert.equal(BATEDOR_DETECT_RANGE, 6);
    assert.equal(BATEDOR_REVEAL_TURNS, 2);
    assert.equal(HIDDEN_PRECISION_FAIL_BELOW, 12);
  });

  it("a 6 casas detecta; a 7 não", () => {
    const state = hiddenState();
    assert.equal(classBatedorDetects(state, batedor(), "gob-1", 80, 6), true);
    assert.equal(classBatedorDetects(state, batedor(), "gob-1", 80, 7), false);
  });

  it("scan fora do alcance não revela; dentro revela por 2 turnos", () => {
    const state = hiddenState();
    const bat = batedor();
    assert.deepEqual(
      classBatedorScan(state, bat, [{ id: "gob-1", hp: 80, pos: { x: 14, y: 2 } }], { x: 1, y: 2 }),
      [],
      "13 casas: fora do alcance",
    );
    assert.equal(combatIsRevealed(state, "gob-1"), false);
    assert.deepEqual(
      classBatedorScan(state, bat, [{ id: "gob-1", hp: 80, pos: { x: 7, y: 2 } }], { x: 1, y: 2 }),
      ["gob-1"],
      "6 casas: detecta e revela",
    );
    const e = state.entries.find((x) => x.id === "combat:revealed");
    assert.equal(e.characterId, "gob-1", "revelado vive no alvo");
    assert.equal(e.active, true);
    assert.equal(e.turnsRemaining, 2);
    assert.equal(e.meta.by, "bat-1");
  });

  it("distância é Manhattan (diagonal conta os dois eixos)", () => {
    const state = hiddenState();
    // dx=3, dy=3 → 6 casas: detecta. dx=4, dy=3 → 7: não.
    assert.deepEqual(
      classBatedorScan(state, batedor(), [{ id: "gob-1", hp: 80, pos: { x: 4, y: 5 } }], { x: 1, y: 2 }),
      ["gob-1"],
    );
    const state2 = hiddenState();
    assert.deepEqual(
      classBatedorScan(state2, batedor(), [{ id: "gob-1", hp: 80, pos: { x: 5, y: 5 } }], { x: 1, y: 2 }),
      [],
    );
  });

  it("scan não renova revelação ativa nem re-revela", () => {
    const state = revealedState();
    const e = state.entries.find((x) => x.id === "combat:revealed");
    e.turnsRemaining = 1;
    assert.deepEqual(
      classBatedorScan(state, batedor(), [{ id: "gob-1", hp: 80, pos: { x: 5, y: 2 } }], { x: 1, y: 2 }),
      [],
    );
    assert.equal(e.turnsRemaining, 1, "duração não renovada");
  });

  it("não detecta: não escondido, morto, Batedor caído, si mesmo, não-Batedor", () => {
    assert.equal(classBatedorDetects({ entries: [] }, batedor(), "gob-1", 80, 3), false);
    const state = hiddenState();
    assert.equal(classBatedorDetects(state, batedor(), "gob-1", 0, 3), false, "morto");
    assert.equal(classBatedorDetects(state, batedor("bat-1", 0), "gob-1", 80, 3), false, "caído");
    assert.equal(classBatedorDetects(state, aliado(), "gob-1", 80, 3), false, "não-Batedor");
    const selfState = hiddenState("bat-1");
    assert.equal(classBatedorDetects(selfState, batedor(), "bat-1", 80, 0), false, "si mesmo");
    assert.deepEqual(
      classBatedorScan(state, aliado(), [{ id: "gob-1", hp: 80, pos: { x: 3, y: 2 } }], { x: 1, y: 2 }),
      [],
    );
  });

  it("sair do esconderijo derruba o revelado", () => {
    const state = revealedState();
    combatSetHidden(state, "gob-1", false);
    assert.equal(combatIsHidden(state, "gob-1"), false);
    assert.equal(combatIsRevealed(state, "gob-1"), false);
  });
});

describe("Batedor — visibilidade e integração com o Rastro", () => {
  it("revelado: aliados veem (inclusive sem espectador identificado)", () => {
    const state = revealedState();
    assert.equal(classCacadorCanSee(state, aliado(), "gob-1", 80, 100), true);
    assert.equal(classCacadorCanSee(state, null, "gob-1", 80, 100), true);
  });

  it("escondido não revelado: aliado não vê; Caçador a ≤50% vê só ele", () => {
    const state = hiddenState();
    assert.equal(classCacadorCanSee(state, aliado(), "gob-1", 40, 100), false);
    assert.equal(classCacadorCanSee(state, cacador(), "gob-1", 40, 100), true);
    assert.equal(classCacadorCanSee(state, cacador(), "gob-1", 60, 100), false, ">50% não vê");
  });
});

describe("Batedor — +20% contra revelado", () => {
  it("aliado e o próprio Batedor ganham +20%; sem revelado, nada", () => {
    const state = revealedState();
    assert.equal(classBatedorDamageMult(state, aliado(), "gob-1").mult, 1.2);
    assert.equal(classBatedorDamageMult(state, batedor(), "gob-1").mult, 1.2);
    assert.equal(classBatedorDamageMult(hiddenState(), aliado(), "gob-1").mult, 1);
    assert.equal(classBatedorDamageMult(state, aliado("gob-1"), "gob-1").mult, 1, "si mesmo não");
  });

  it("PvE: aliado causa +20% contra inimigo revelado", () => {
    Math.random = () => 0.5;
    const base = resolveEnemyAttack({
      attacker: aliado(), defender: enemy(), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: hiddenState(),
    });
    Math.random = () => 0.5;
    const rev = resolveEnemyAttack({
      attacker: aliado(), defender: enemy(), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: revealedState(),
    });
    assert.equal(base.hit, true);
    assert.equal(rev.damage, Math.round(base.damage * 1.2));
    assert.match(rev.notes.join(" "), /Olhos do Predador: \+20%/);
  });

  it("PvE: inimigo atacando personagem revelado NÃO ganha o bônus", () => {
    Math.random = () => 0.5;
    const base = resolveEnemyAttack({
      attacker: enemy("gob-2"), defender: aliado(), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: { entries: [] },
    });
    Math.random = () => 0.5;
    const rev = resolveEnemyAttack({
      attacker: enemy("gob-2"), defender: aliado(), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: revealedState("ali-1"),
    });
    assert.equal(rev.damage, base.damage);
  });

  it("PvP: +20% contra rival revelado, empilhando com a Marca do Caçador", () => {
    Math.random = () => 0.5;
    const plain = resolveAttack({
      attacker: cacador(), defender: aliado("riv-1"), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: { entries: [] },
    });
    Math.random = () => 0.5;
    const both = resolveAttack({
      attacker: cacador(), defender: aliado("riv-1"), kind: "physical",
      attackerRoll: 14, defenderRoll: 1, passiveState: revealedState("riv-1"),
    });
    // `plain` já carrega a Marca (×1,2); com o revelado entra outro
    // ×1,2 por cima — os dois empilham.
    assert.equal(both.damage, Math.round(plain.damage * 1.2));
    assert.match(both.notes.join(" "), /Marca do Caçador/);
    assert.match(both.notes.join(" "), /Olhos do Predador/);
  });
});

describe("Precisão contra escondido (rolagem < 12 falha)", () => {
  it("função pura: aliado sofre; Batedor, revelado e Rastro isentam", () => {
    const state = hiddenState();
    assert.equal(combatHiddenPrecisionMisses(state, aliado(), "gob-1", 11, 80, 100), true);
    assert.equal(combatHiddenPrecisionMisses(state, aliado(), "gob-1", 12, 80, 100), false);
    assert.equal(combatHiddenPrecisionMisses(state, batedor(), "gob-1", 5, 80, 100), false, "Batedor isento");
    assert.equal(combatHiddenPrecisionMisses(state, cacador(), "gob-1", 5, 40, 100), false, "Rastro isenta");
    assert.equal(combatHiddenPrecisionMisses(state, cacador(), "gob-1", 5, 80, 100), true, "sem Rastro, sofre");
    assert.equal(combatHiddenPrecisionMisses(revealedState(), aliado(), "gob-1", 5, 80, 100), false, "revelado isenta");
    assert.equal(combatHiddenPrecisionMisses(state, null, "gob-1", 5, 80, 100), true, "inimigo PvE sofre");
    assert.equal(combatHiddenPrecisionMisses({ entries: [] }, aliado(), "gob-1", 5, 80, 100), false, "não escondido");
  });

  it("PvE: aliado erra escondido com 11; Batedor acerta com 11; aliado acerta revelado com 11", () => {
    Math.random = () => 0.5;
    const miss = resolveEnemyAttack({
      attacker: aliado(), defender: enemy(), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState(),
    });
    assert.equal(miss.hit, false);
    assert.match(miss.notes.join(" "), /Escondido: ataque falhou \(precisão/);

    Math.random = () => 0.5;
    const batHit = resolveEnemyAttack({
      attacker: batedor(), defender: enemy(), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState(),
    });
    assert.equal(batHit.hit, true, "Batedor sem penalidade");

    Math.random = () => 0.5;
    const revHit = resolveEnemyAttack({
      attacker: aliado(), defender: enemy(), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: revealedState(),
    });
    assert.equal(revHit.hit, true, "revelado não impõe penalidade");
  });

  it("PvE: inimigo erra personagem escondido com 11 (penalidade vale pros dois lados)", () => {
    Math.random = () => 0.5;
    const miss = resolveEnemyAttack({
      attacker: enemy("gob-2"), defender: aliado(), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState("ali-1"),
    });
    assert.equal(miss.hit, false);
  });

  it("PvP: rival escondido impõe penalidade; Batedor e Caçador com Rastro acertam", () => {
    Math.random = () => 0.5;
    const miss = resolveAttack({
      attacker: aliado(), defender: char("riv-1", "guerreiro", 50), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState("riv-1"),
    });
    assert.equal(miss.hit, false);

    Math.random = () => 0.5;
    const batHit = resolveAttack({
      attacker: batedor(), defender: char("riv-1", "guerreiro", 50), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState("riv-1"),
    });
    assert.equal(batHit.hit, true);

    // Rival a ≤50% do HP máximo: Rastro revela só pro Caçador e isenta a precisão.
    Math.random = () => 0.5;
    const cacHit = resolveAttack({
      attacker: cacador(), defender: char("riv-1", "guerreiro", 5), kind: "physical",
      attackerRoll: 11, defenderRoll: 1, passiveState: hiddenState("riv-1"),
    });
    assert.equal(cacHit.hit, true, "Caçador com Rastro ativo não sofre penalidade");
  });
});

describe("Caçador — Marca intacta (regressão)", () => {
  it("primeiro acerto marca +20% por 3 turnos; seguintes +20%", () => {
    const state = { entries: [] };
    assert.equal(classCacadorOnHit(state, cacador(), "gob-1").damageMult, 1.2);
    assert.equal(classCacadorOnHit(state, cacador(), "gob-1").damageMult, 1.2);
    assert.equal(classCacadorOnHit(state, aliado(), "gob-1").damageMult, 1);
  });
});
