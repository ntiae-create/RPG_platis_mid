/**
 * Testes do Xamã — Pacto dos Espíritos (12/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-c.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 * A ligação na loja (escolha no início da batalha, trava, reset e
 * Fúria Elemental na skill) fica em src/lib/store-xama.test.ts.
 *
 * Desenho do Jota (12/12/2026, ajuste do mesmo dia — substitui a
 * escolha permanente na ficha):
 * - Quando a batalha começa, o Xamã escolhe 1 dos 3 espíritos; o
 *   escolhido fica ativo até o fim da batalha, sem troca durante ela.
 *   Na batalha seguinte, escolhe de novo. A escolha vive no estado de
 *   combate (entrada "class:xama:espirito") — nada é salvo no
 *   personagem; o campo antigo `xamaSpirit` da ficha é ignorado.
 * - Sem escolha feita ainda na batalha, nenhum ramo fica ativo.
 * - Fera/Instinto Predador: +30% de dano contra inimigos com ≤50% HP.
 * - Guardião/Proteção Ancestral: golpe que deixaria o Xamã com ≤30% HP
 *   tem o dano reduzido em 40% (automático, sem limite de usos).
 * - Elemental/Fúria Elemental: skills de afinidade +20% de dano mágico.
 * - O corpo antigo (+1 ATK MGC por stack) foi descartado.
 *
 * Dado determinístico: Math.random = 0,5 → dado de dano =
 * 1 + floor(0,5 × lados). Atacante com ATK 24 (4 base + 20 alocados)
 * rola 13; inimigo com ATK 20 rola 11.
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Clérigo):
 *   node --test --loader /tmp/alias-loader.mjs scripts/xama.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as xamaModule from "../src/lib/passives/class-rules-c.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";
import { finalStats } from "../src/lib/stats.ts";

const {
  classXamaSpirit,
  classXamaChooseSpirit,
  classXamaFeraDamageMult,
  classXamaGuardiaoDamageTakenMult,
  classXamaElementalOnSkill,
} = xamaModule;

function char(id, classId, hp, allocated = {}, extra = {}) {
  return {
    id,
    name: id,
    raceId: "humano",
    classId,
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    allocated,
    current: { hp, mp: 0, est: 0, san: 0 },
    ...extra,
  };
}

/** Estado de combate novo com o espírito já escolhido para o Xamã. */
function stateWith(ch, spirit) {
  const state = { entries: [] };
  if (spirit) {
    const r = classXamaChooseSpirit(state, ch, spirit);
    assert.equal(r.ok, true);
  }
  return state;
}

/** Xamã atacante com ATK 24 (dado de dano 13 com Math.random = 0,5). */
function xamaAttacker() {
  return char("xama-1", "xama", 50, { atk: 20 });
}

/** Alvo personagem com HP máximo 100 (37 base + 63 alocados). */
function targetChar(hp) {
  const c = char("alvo-1", "guerreiro", hp, { hp: 63 });
  assert.equal(finalStats(c).hp, 100);
  return c;
}

/** Xamã defensor com HP máximo 100 (34 base + 66 alocados). */
function xamaDefender(hp) {
  const c = char("xama-def", "xama", hp, { hp: 66 });
  assert.equal(finalStats(c).hp, 100);
  return c;
}

function enemy(hp, atk = 20) {
  return {
    id: "eco-1",
    name: "Eco Oco",
    kind: "monster",
    level: 1,
    stats: { hp: 100, mp: 0, est: 0, san: 0, atk, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 },
    current: { hp, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});
function fixedDice() {
  Math.random = () => 0.5;
}

describe("Xamã — escolha do espírito na batalha (função real)", () => {
  it("escolher no início da batalha ativa o ramo escolhido", () => {
    for (const spirit of ["fera", "guardiao", "elemental"]) {
      const x = char("x", "xama", 10);
      const state = { entries: [] };
      assert.equal(classXamaSpirit(state, x), null);
      const r = classXamaChooseSpirit(state, x, spirit);
      assert.equal(r.ok, true);
      assert.match(r.note, /escolhido para esta batalha/);
      assert.equal(classXamaSpirit(state, x), spirit);
    }
  });

  it("escolhido, fica travado: troca durante a batalha é recusada", () => {
    const x = char("x", "xama", 10);
    const state = stateWith(x, "fera");
    assert.equal(classXamaChooseSpirit(state, x, "guardiao").ok, false);
    assert.equal(classXamaChooseSpirit(state, x, "elemental").ok, false);
    assert.equal(classXamaChooseSpirit(state, x, "fera").ok, false);
    assert.equal(classXamaSpirit(state, x), "fera");
  });

  it("estado novo (próxima batalha) não tem espírito: escolhe de novo", () => {
    const x = char("x", "xama", 10);
    const battle1 = stateWith(x, "fera");
    assert.equal(classXamaSpirit(battle1, x), "fera");
    // Fim da batalha limpa o estado; a próxima nasce vazia.
    const battle2 = { entries: [] };
    assert.equal(classXamaSpirit(battle2, x), null);
    assert.equal(classXamaChooseSpirit(battle2, x, "guardiao").ok, true);
    assert.equal(classXamaSpirit(battle2, x), "guardiao");
  });

  it("espírito inválido ou outra classe não escolhe", () => {
    const x = char("x", "xama", 10);
    const state = { entries: [] };
    assert.equal(classXamaChooseSpirit(state, x, "dragao").ok, false);
    assert.equal(classXamaSpirit(state, x), null);
    const g = char("g", "guerreiro", 10);
    assert.equal(classXamaChooseSpirit(state, g, "fera").ok, false);
    assert.equal(classXamaSpirit(state, g), null);
  });

  it("campo antigo da ficha (xamaSpirit) é ignorado — nada permanente", () => {
    // Ficha salva antiga com espírito permanente: sem escolha nesta
    // batalha, nenhum ramo fica ativo.
    const x = char("x", "xama", 10, {}, { xamaSpirit: "fera" });
    const state = { entries: [] };
    assert.equal(classXamaSpirit(state, x), null);
    assert.equal(classXamaFeraDamageMult(state, x, 0.1).mult, 1);
  });
});

describe("Xamã — Fera/Instinto Predador (função real)", () => {
  it("+30% contra alvo com 50% ou menos de HP (fronteira exata)", () => {
    const x = char("x", "xama", 10);
    const state = stateWith(x, "fera");
    assert.equal(classXamaFeraDamageMult(state, x, 0.5).mult, 1.3);
    assert.equal(classXamaFeraDamageMult(state, x, 0.1).mult, 1.3);
    assert.equal(classXamaFeraDamageMult(state, x, 0.51).mult, 1);
    assert.equal(classXamaFeraDamageMult(state, x, 1).mult, 1);
  });

  it("outro espírito ou sem escolha na batalha não ganha o bônus", () => {
    const x = char("x", "xama", 10);
    assert.equal(classXamaFeraDamageMult(stateWith(x, "guardiao"), x, 0.1).mult, 1);
    assert.equal(classXamaFeraDamageMult(stateWith(x, "elemental"), x, 0.1).mult, 1);
    assert.equal(classXamaFeraDamageMult({ entries: [] }, x, 0.1).mult, 1);
  });
});

describe("Xamã — Guardião/Proteção Ancestral (função real)", () => {
  it("−40% no golpe que deixaria com 30% ou menos de HP (fronteira exata)", () => {
    const x = char("x", "xama", 100);
    const state = stateWith(x, "guardiao");
    // 100 − 70 = 30 = 30% do máximo → reduz.
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 100, 100, 70).mult, 0.6);
    // 100 − 69 = 31 > 30% → não reduz.
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 100, 100, 69).mult, 1);
    // Golpe letal também é reduzido (deixaria abaixo de 30%).
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 40, 100, 50).mult, 0.6);
  });

  it("já na faixa de ≤30% HP, todo golpe que acerta é reduzido", () => {
    const x = char("x", "xama", 20);
    const state = stateWith(x, "guardiao");
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 20, 100, 1).mult, 0.6);
  });

  it("dano 0, defensor morto, outro espírito ou sem escolha = sem redução", () => {
    const x = char("x", "xama", 100);
    const state = stateWith(x, "guardiao");
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 100, 100, 0).mult, 1);
    assert.equal(classXamaGuardiaoDamageTakenMult(state, x, 0, 100, 10).mult, 1);
    assert.equal(classXamaGuardiaoDamageTakenMult(stateWith(x, "fera"), x, 100, 100, 70).mult, 1);
    assert.equal(classXamaGuardiaoDamageTakenMult({ entries: [] }, x, 100, 100, 70).mult, 1);
  });
});

describe("Xamã — Elemental/Fúria Elemental (função real)", () => {
  it("+20% em skill de afinidade de dano mágico", () => {
    const x = char("x", "xama", 10);
    const state = stateWith(x, "elemental");
    assert.equal(classXamaElementalOnSkill(state, x, "fogo", "ataque-magico").mult, 1.2);
    assert.equal(classXamaElementalOnSkill(state, x, "magico", "ataque-magico").mult, 1.2);
  });

  it("skill física, skill sem dano mágico ou afinidade física não ganha", () => {
    const x = char("x", "xama", 10);
    const state = stateWith(x, "elemental");
    assert.equal(classXamaElementalOnSkill(state, x, "fogo", "ataque").mult, 1);
    assert.equal(classXamaElementalOnSkill(state, x, "fisico", "ataque-magico").mult, 1);
    assert.equal(classXamaElementalOnSkill(state, x, "luz", "heal").mult, 1);
    assert.equal(classXamaElementalOnSkill(state, x, null, "ataque-magico").mult, 1);
  });

  it("outro espírito ou sem escolha na batalha não ganha o bônus", () => {
    const x = char("x", "xama", 10);
    assert.equal(classXamaElementalOnSkill(stateWith(x, "fera"), x, "fogo", "ataque-magico").mult, 1);
    assert.equal(classXamaElementalOnSkill({ entries: [] }, x, "fogo", "ataque-magico").mult, 1);
  });
});

describe("Xamã — PvP (resolveAttack)", () => {
  it("Fera: +30% contra alvo com ≤50% HP; acima disso, dano normal", () => {
    fixedDice();
    const atk = xamaAttacker();
    const low = resolveAttack({
      attacker: atk, defender: targetChar(50),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(atk, "fera"),
    });
    assert.equal(low.damage, 17); // 13 × 1,3 = 16,9 → 17
    assert.ok(low.notes.some((n) => n.includes("Instinto Predador")));

    const high = resolveAttack({
      attacker: atk, defender: targetChar(51),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(atk, "fera"),
    });
    assert.equal(high.damage, 13);
    assert.ok(!high.notes.some((n) => n.includes("Instinto Predador")));
  });

  it("sem escolha na batalha: nenhum bônus contra alvo com pouca vida", () => {
    fixedDice();
    const res = resolveAttack({
      attacker: xamaAttacker(), defender: targetChar(10),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: { entries: [] },
    });
    assert.equal(res.damage, 13);
  });

  it("Guardião: −40% no golpe que deixaria ≤30% HP; acima, dano cheio", () => {
    fixedDice();
    const attacker = char("atk-1", "guerreiro", 50, { atk: 12 }); // ATK 20 → dado 11
    const def = xamaDefender(40);
    const hit = resolveAttack({
      attacker, defender: def,
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(def, "guardiao"),
    });
    assert.equal(hit.damage, 7); // 40 − 11 = 29 ≤ 30 → 11 × 0,6 = 6,6 → 7
    assert.ok(hit.notes.some((n) => n.includes("Proteção Ancestral")));

    const safeDef = xamaDefender(42);
    const safe = resolveAttack({
      attacker, defender: safeDef,
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(safeDef, "guardiao"),
    });
    assert.equal(safe.damage, 11); // 42 − 11 = 31 > 30 → sem redução
    assert.ok(!safe.notes.some((n) => n.includes("Proteção Ancestral")));
  });

  it("Guardião sem limite de usos: reduz golpes seguidos", () => {
    fixedDice();
    const attacker = char("atk-1", "guerreiro", 50, { atk: 12 });
    const def = xamaDefender(40);
    const state = stateWith(def, "guardiao");
    for (const hp of [40, 33, 26]) {
      const res = resolveAttack({
        attacker, defender: xamaDefender(hp),
        kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: state,
      });
      assert.equal(res.damage, 7);
    }
  });

  it("corpo antigo descartado: acertar sem escolher não acumula stack nem cria entrada", () => {
    fixedDice();
    const state = { entries: [] };
    for (let i = 0; i < 3; i++) {
      const res = resolveAttack({
        attacker: xamaAttacker(), defender: targetChar(100),
        kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: state,
      });
      assert.equal(res.damage, 13);
      assert.ok(!res.notes.some((n) => /Espírito \d\/3/.test(n)));
    }
    assert.ok(!state.entries.some((e) => e.id === "class:xama:espirito"));
  });
});

describe("Xamã — PvE (resolveEnemyAttack)", () => {
  it("Fera: +30% contra inimigo com ≤50% HP; acima disso, dano normal", () => {
    fixedDice();
    const atk = xamaAttacker();
    const low = resolveEnemyAttack({
      attacker: atk, defender: enemy(50),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(atk, "fera"),
    });
    assert.equal(low.damage, 17);
    assert.ok(low.notes.some((n) => n.includes("Instinto Predador")));

    const high = resolveEnemyAttack({
      attacker: atk, defender: enemy(51),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(atk, "fera"),
    });
    assert.equal(high.damage, 13);
  });

  it("Guardião: −40% no golpe do inimigo que deixaria ≤30% HP", () => {
    fixedDice();
    const def = xamaDefender(40);
    const hit = resolveEnemyAttack({
      attacker: enemy(100), defender: def,
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(def, "guardiao"),
    });
    assert.equal(hit.damage, 7);
    assert.ok(hit.notes.some((n) => n.includes("Proteção Ancestral")));

    const safeDef = xamaDefender(42);
    const safe = resolveEnemyAttack({
      attacker: enemy(100), defender: safeDef,
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(safeDef, "guardiao"),
    });
    assert.equal(safe.damage, 11);
  });

  it("sem escolha na batalha: Fera e Guardião não disparam no PvE", () => {
    fixedDice();
    const atk = resolveEnemyAttack({
      attacker: xamaAttacker(), defender: enemy(10),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: { entries: [] },
    });
    assert.equal(atk.damage, 13);
    const def = resolveEnemyAttack({
      attacker: enemy(100), defender: xamaDefender(40),
      kind: "physical", attackerRoll: 14, defenderRoll: 1, passiveState: { entries: [] },
    });
    assert.equal(def.damage, 11);
  });

  it("Elemental não vale em ataque básico mágico (só habilidade)", () => {
    fixedDice();
    const atk = xamaAttacker();
    const res = resolveEnemyAttack({
      attacker: atk, defender: enemy(100),
      kind: "magical", attackerRoll: 14, defenderRoll: 1, passiveState: stateWith(atk, "elemental"),
    });
    assert.ok(!res.notes.some((n) => n.includes("Fúria Elemental")));
  });
});
