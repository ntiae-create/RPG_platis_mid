/**
 * Testes da mecânica do Monge — Disciplina Corporal (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-a.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (11/12/2026):
 * - Meditação é adiar o turno: perde a vez, mas ataca no fim da rodada,
 *   ainda na mesma rodada, com o bônus — a ação em si vive na loja.
 * - Bônus da Meditação: +20% do ATK de dano adicional (não 50% — ele
 *   corrigiu: 50% era alto demais). Vale no ataque adiado e encerra o efeito.
 * - +1 DEF por stack de Disciplina quando o Monge é atacado (o +1 AGI por
 *   stack e o Estado de Disciplina já funcionavam).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita, do Tank, do Cryomante
 * e do Runomante):
 *   node --test --loader /tmp/alias-loader.mjs scripts/monge.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as mongeModule from "../src/lib/passives/class-rules-a.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";
import { finalStats } from "../src/lib/stats.ts";

const {
  classMongeOnHit,
  classMongeDisciplinaAgiBonus,
  classMongeDisciplinaDefBonus,
  classDefenderStatMods,
  classGuerreiroSetStance,
  classMongeArmMeditacao,
  classMongeConsumeMeditacao,
} = mongeModule;

function mongeChar() {
  return {
    id: "monge-1",
    name: "Monge",
    raceId: "humano",
    classId: "monge",
    affinityId: "fogo",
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

function enemyTarget(atk = 1) {
  const stats = { hp: 50, mp: 0, est: 0, san: 0, atk, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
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

function discEntry(state) {
  return state.entries.find((e) => e.id === "class:monge:disc");
}

function medEntry(state) {
  return state.entries.find((e) => e.id === "class:monge:meditacao");
}

function hits(state, n, ch = mongeChar()) {
  for (let i = 0; i < n; i++) classMongeOnHit(state, ch);
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Monge — Disciplina: +1 DEF por stack (função real)", () => {
  it("sem stacks → +0 DEF e +0 AGI", () => {
    const state = { entries: [] };
    assert.equal(classMongeDisciplinaDefBonus(state, mongeChar()), 0);
    assert.equal(classMongeDisciplinaAgiBonus(state, mongeChar()), 0);
  });

  it("3 acertos → 1 stack → +1 DEF (e +1 AGI, como antes)", () => {
    const state = { entries: [] };
    hits(state, 3);
    assert.equal(discEntry(state)?.stacks, 1);
    assert.equal(classMongeDisciplinaDefBonus(state, mongeChar()), 1);
    assert.equal(classMongeDisciplinaAgiBonus(state, mongeChar()), 1);
  });

  it("6 acertos → 2 stacks → +2 DEF", () => {
    const state = { entries: [] };
    hits(state, 6);
    assert.equal(discEntry(state)?.stacks, 2);
    assert.equal(classMongeDisciplinaDefBonus(state, mongeChar()), 2);
  });

  it("9 acertos → 3º stack reseta e ativa o Estado de Disciplina (DEF volta a 0)", () => {
    const state = { entries: [] };
    hits(state, 9);
    assert.equal(discEntry(state)?.stacks, 0);
    assert.equal(classMongeDisciplinaDefBonus(state, mongeChar()), 0);
    const estado = state.entries.find((e) => e.id === "class:monge:estado");
    assert.equal(estado?.active, true);
    assert.equal(estado?.turnsRemaining, 2);
  });

  it("não-Monge → +0 DEF", () => {
    const state = { entries: [] };
    hits(state, 6);
    const guerreiro = { ...mongeChar(), classId: "guerreiro" };
    assert.equal(classMongeDisciplinaDefBonus(state, guerreiro), 0);
  });
});

describe("Monge — classDefenderStatMods: +1 DEF/stack quando atacado", () => {
  it("Monge sem stacks → {}", () => {
    const state = { entries: [] };
    assert.deepEqual(classDefenderStatMods(state, mongeChar()), {});
  });

  it("Monge com 1 stack → { def: 1 }; com 2 stacks → { def: 2 }", () => {
    const state = { entries: [] };
    hits(state, 3);
    assert.deepEqual(classDefenderStatMods(state, mongeChar()), { def: 1 });
    hits(state, 3);
    assert.deepEqual(classDefenderStatMods(state, mongeChar()), { def: 2 });
  });

  it("Guerreiro sem postura → {}; postura defensiva continua { def: 2 }", () => {
    const state = { entries: [] };
    const guerreiro = { ...mongeChar(), classId: "guerreiro" };
    assert.deepEqual(classDefenderStatMods(state, guerreiro), {});
    classGuerreiroSetStance(state, guerreiro, "defensiva");
    assert.deepEqual(classDefenderStatMods(state, guerreiro), { def: 2 });
  });

  it("outra classe → {}", () => {
    const state = { entries: [] };
    const arqueiro = { ...mongeChar(), classId: "arqueiro" };
    assert.deepEqual(classDefenderStatMods(state, arqueiro), {});
  });
});

describe("Monge — Meditação: armar e consumir (função real)", () => {
  it("armar cria a flag ativa com o alvo", () => {
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    assert.equal(medEntry(state)?.active, true);
    assert.equal(medEntry(state)?.meta.targetId, "tgt-1");
  });

  it("armar sem alvo não grava targetId", () => {
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), null);
    assert.equal(medEntry(state)?.active, true);
    assert.equal(medEntry(state)?.meta.targetId, undefined);
  });

  it("não-Monge não arma", () => {
    const state = { entries: [] };
    const guerreiro = { ...mongeChar(), classId: "guerreiro" };
    classMongeArmMeditacao(state, guerreiro, "tgt-1");
    assert.equal(medEntry(state), undefined);
  });

  it("consumir com ATK 20 → +4 (20% arredondado para baixo) e desarma", () => {
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    const r = classMongeConsumeMeditacao(state, mongeChar(), 20);
    assert.equal(r.bonus, 4);
    assert.match(r.note, /Meditação: \+4 dano \(20% do ATK\)/);
    assert.equal(medEntry(state)?.active, false);
  });

  it("ATK 9 → +1; ATK 4 → +0 (mas consome a flag do mesmo jeito)", () => {
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    assert.equal(classMongeConsumeMeditacao(state, mongeChar(), 9).bonus, 1);
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    const r = classMongeConsumeMeditacao(state, mongeChar(), 4);
    assert.equal(r.bonus, 0);
    assert.equal(medEntry(state)?.active, false);
  });

  it("segundo consumo → 0 (efeito de uso único)", () => {
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    classMongeConsumeMeditacao(state, mongeChar(), 20);
    assert.equal(classMongeConsumeMeditacao(state, mongeChar(), 20).bonus, 0);
  });

  it("sem flag → 0; não-Monge não consome (mesmo com flag de outro)", () => {
    const state = { entries: [] };
    assert.equal(classMongeConsumeMeditacao(state, mongeChar(), 20).bonus, 0);
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    const guerreiro = { ...mongeChar(), classId: "guerreiro" };
    assert.equal(classMongeConsumeMeditacao(state, guerreiro, 20).bonus, 0);
    assert.equal(medEntry(state)?.active, true);
  });
});

describe("Monge — Meditação no PvP (resolveAttack, código real)", () => {
  it("ataque com Meditação armada soma +20% do ATK e desarma", () => {
    Math.random = () => 0.5;
    const monk = mongeChar();
    const bonus = Math.floor(finalStats(monk).atk * 0.2);
    assert.ok(bonus > 0, "ATK base do Monge precisa dar bônus > 0");
    const base = {
      attacker: monk,
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const armed = { entries: [] };
    classMongeArmMeditacao(armed, monk, "tgt-1");
    const withMed = resolveAttack({ ...base, passiveState: armed });
    assert.equal(withMed.hit, true);
    assert.equal(withMed.damage - plain.damage, bonus);
    assert.match(withMed.notes.join(" "), new RegExp(`Meditação: \\+${bonus} dano`));
    assert.equal(medEntry(withMed.passiveState)?.active, false);
  });

  it("erro não consome a Meditação (só consome em acerto)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "tgt-1");
    const r = resolveAttack({
      attacker: mongeChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(medEntry(r.passiveState)?.active, true);
  });
});

describe("Monge — +1 DEF no desempate do PvP (resolveAttack, código real)", () => {
  it("empate de D20: sem stacks o atacante vence; com 2 stacks o Monge vence", () => {
    Math.random = () => 0.5;
    const monk = mongeChar();
    const defBase = finalStats(monk).def;
    // Atacante com ATK = DEF base do Monge + 1: vence o desempate sem
    // stacks (gap 1) e perde com 2 stacks (DEF +2 vira o desempate).
    const atkBase = finalStats({ ...targetChar(), allocated: {} }).atk;
    const attacker = {
      ...targetChar(),
      allocated: { atk: defBase + 1 - atkBase },
    };
    assert.equal(finalStats(attacker).atk, defBase + 1);
    const base = {
      attacker,
      defender: monk,
      kind: "physical",
      attackerRoll: 10,
      defenderRoll: 10,
    };
    const plain = resolveAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const stacked = { entries: [] };
    hits(stacked, 6, monk);
    const withDef = resolveAttack({ ...base, passiveState: stacked });
    assert.equal(withDef.hit, false);
  });
});

describe("Monge — Meditação e Disciplina no PvE (resolveEnemyAttack, código real)", () => {
  it("ataque com Meditação armada soma +20% do ATK e desarma", () => {
    Math.random = () => 0.5;
    const monk = mongeChar();
    const bonus = Math.floor(finalStats(monk).atk * 0.2);
    const base = {
      attacker: monk,
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const armed = { entries: [] };
    classMongeArmMeditacao(armed, monk, "gob-1");
    const withMed = resolveEnemyAttack({ ...base, passiveState: armed });
    assert.equal(withMed.hit, true);
    assert.equal(withMed.damage - plain.damage, bonus);
    assert.match(withMed.notes.join(" "), new RegExp(`Meditação: \\+${bonus} dano`));
    assert.equal(medEntry(withMed.passiveState)?.active, false);
    assert.ok(withMed.passiveState);
  });

  it("erro no PvE não consome a Meditação", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "gob-1");
    const r = resolveEnemyAttack({
      attacker: mongeChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(medEntry(r.passiveState)?.active, true);
  });

  it("inimigo atacante não consome a Meditação do Monge", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    classMongeArmMeditacao(state, mongeChar(), "gob-1");
    const base = {
      attacker: enemyTarget(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    const withState = resolveEnemyAttack({ ...base, passiveState: state });
    assert.equal(withState.damage, plain.damage);
    assert.equal(medEntry(withState.passiveState)?.active, true);
  });

  it("acertos no PvE contam para a Disciplina (9 acertos → Estado ativo)", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: mongeChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    for (let i = 0; i < 9; i++) {
      const r = resolveEnemyAttack({ ...base, passiveState: state });
      assert.equal(r.hit, true);
    }
    assert.equal(discEntry(state)?.stacks, 0);
    const estado = state.entries.find((e) => e.id === "class:monge:estado");
    assert.equal(estado?.active, true);
  });

  it("Estado de Disciplina no PvE: dano físico ×1,2 no 10º ataque", () => {
    Math.random = () => 0.5;
    const state = { entries: [] };
    const base = {
      attacker: mongeChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    for (let i = 0; i < 9; i++) resolveEnemyAttack({ ...base, passiveState: state });
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    const withEstado = resolveEnemyAttack({ ...base, passiveState: state });
    assert.equal(withEstado.hit, true);
    assert.equal(withEstado.damage, Math.round(plain.damage * 1.2));
  });

  it("empate de D20 no PvE: sem stacks o inimigo acerta; com 2 stacks o Monge defende", () => {
    Math.random = () => 0.5;
    const monk = mongeChar();
    const defBase = finalStats(monk).def;
    // Inimigo com ATK = DEF base do Monge + 1 (mesma lógica do teste PvP).
    const base = {
      attacker: enemyTarget(defBase + 1),
      defender: monk,
      kind: "physical",
      attackerRoll: 10,
      defenderRoll: 10,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    assert.equal(plain.hit, true);
    const stacked = { entries: [] };
    hits(stacked, 6, monk);
    const withDef = resolveEnemyAttack({ ...base, passiveState: stacked });
    assert.equal(withDef.hit, false);
  });
});
