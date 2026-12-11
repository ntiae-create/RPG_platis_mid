/**
 * Testes da mecânica do Gladiador — Arena Sangrenta, restrição de
 * bônus (11/12/2026). Importa o código REAL: o corpo da passiva no
 * payload gerado (src/lib/passives/class-rules-b.ts) e os dois
 * resolvers de combate (src/lib/combat.ts) — PvP (resolveAttack) e
 * PvE (resolveEnemyAttack).
 *
 * Decisão do Jota (11/12/2026): a restrição "não pode receber bônus
 * provenientes de outros inimigos" seria "como se roubasse o efeito
 * positivo de um inimigo". Leitura adotada: enquanto luta contra o
 * Adversário, efeito positivo (buff/recovery) que cairia em OUTRO
 * inimigo é roubado pelo Gladiador (a transferência em si é da loja,
 * em applyCombatStatusEffect — testada em store-gladiador.test.ts;
 * aqui a decisão pura classGladiadorCanSteal e o +20%/+2/+2 que já
 * funcionavam).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes do Lanceiro):
 *   node --test --loader /tmp/alias-loader.mjs scripts/gladiador.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as gladiadorModule from "../src/lib/passives/class-rules-b.ts";
import {
  resolveAttack,
  resolveEnemyAttack,
} from "../src/lib/combat.ts";

const {
  classGladiadorSetAdversary,
  classGladiadorOnHit,
  classGladiadorStatMods,
  classGladiadorCanSteal,
} = gladiadorModule;

function gladiadorChar() {
  return {
    id: "gla-1",
    name: "Gladiador",
    raceId: "humano",
    classId: "gladiador",
    affinityId: "fisico",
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

function stateWithAdversary(adversaryId = "gob-1", gla = gladiadorChar()) {
  const state = { entries: [] };
  classGladiadorSetAdversary(state, gla, adversaryId);
  return state;
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Gladiador — decisão do roubo (função pura)", () => {
  it("buff em outro inimigo (não o Adversário) → rouba", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gob-2", "buff"), true);
  });

  it("recovery em outro inimigo → rouba (efeito positivo)", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gob-2", "recovery"), true);
  });

  it("buff no próprio Adversário → NÃO rouba", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gob-1", "buff"), false);
  });

  it("debuff em outro inimigo → NÃO rouba", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gob-2", "debuff"), false);
  });

  it("cleanse em outro inimigo → NÃO rouba (só buff/recovery)", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gob-2", "cleanse"), false);
  });

  it("sem Adversário escolhido → NÃO rouba", () => {
    assert.equal(classGladiadorCanSteal({ entries: [] }, gladiadorChar(), "gob-2", "buff"), false);
  });

  it("não-Gladiador → NÃO rouba", () => {
    const state = stateWithAdversary("gob-1");
    const outro = { ...gladiadorChar(), id: "out-1", classId: "guerreiro" };
    classGladiadorSetAdversary(state, outro, "gob-1");
    assert.equal(classGladiadorCanSteal(state, outro, "gob-2", "buff"), false);
  });

  it("buff no próprio Gladiador → NÃO rouba de si mesmo", () => {
    const state = stateWithAdversary("gob-1");
    assert.equal(classGladiadorCanSteal(state, gladiadorChar(), "gla-1", "buff"), false);
  });

  it("trocar de Adversário muda quem está protegido do roubo", () => {
    const gla = gladiadorChar();
    const state = stateWithAdversary("gob-1", gla);
    classGladiadorSetAdversary(state, gla, "gob-2");
    assert.equal(classGladiadorCanSteal(state, gla, "gob-2", "buff"), false);
    assert.equal(classGladiadorCanSteal(state, gla, "gob-1", "buff"), true);
  });
});

describe("Gladiador — Adversário, +2/+2 e +20% (já funcionavam)", () => {
  it("com Adversário ativo: +2 ATK e +2 DEF; sem Adversário: nada", () => {
    const gla = gladiadorChar();
    assert.deepEqual(classGladiadorStatMods({ entries: [] }, gla), {});
    assert.deepEqual(classGladiadorStatMods(stateWithAdversary("gob-1", gla), gla), { atk: 2, def: 2 });
  });

  it("acerto no Adversário: +20%; em outro alvo: dano normal", () => {
    const gla = gladiadorChar();
    const state = stateWithAdversary("gob-1", gla);
    assert.equal(classGladiadorOnHit(state, gla, "gob-1").mult, 1.2);
    assert.equal(classGladiadorOnHit(state, gla, "gob-2").mult, 1);
  });

  it("PvP: acerto no Adversário (personagem) → +20% de dano", () => {
    Math.random = () => 0.5;
    const gla = gladiadorChar();
    const sem = resolveAttack({
      attacker: gla, defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const com = resolveAttack({
      attacker: gla, defender: targetChar(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: stateWithAdversary("tgt-1", gla),
    });
    assert.equal(com.hit, true);
    assert.ok(com.damage > sem.damage, `+20% no PvP (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Arena Sangrenta +20%")));
  });

  it("PvE: acerto no Adversário (inimigo) → +20% de dano", () => {
    Math.random = () => 0.5;
    const gla = gladiadorChar();
    const sem = resolveEnemyAttack({
      attacker: gla, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5, passiveState: { entries: [] },
    });
    const com = resolveEnemyAttack({
      attacker: gla, defender: enemyTarget(), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: stateWithAdversary("gob-1", gla),
    });
    assert.equal(com.hit, true);
    assert.ok(com.damage > sem.damage, `+20% no PvE (${sem.damage} → ${com.damage})`);
    assert.ok(com.notes.some((n) => n.includes("Arena Sangrenta +20%")));
  });

  it("PvE: acerto em outro inimigo (não o Adversário) → sem +20%", () => {
    Math.random = () => 0.5;
    const gla = gladiadorChar();
    const res = resolveEnemyAttack({
      attacker: gla, defender: enemyTarget("gob-2"), kind: "physical",
      attackerRoll: 12, defenderRoll: 5,
      passiveState: stateWithAdversary("gob-1", gla),
    });
    assert.equal(res.hit, true);
    assert.ok(!res.notes.some((n) => n.includes("Arena Sangrenta")));
  });
});
