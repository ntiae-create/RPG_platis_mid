/**
 * Testes da Proteção Divina do Clérigo (11/12/2026).
 * Importa o código REAL: o corpo da passiva no payload gerado
 * (src/lib/passives/class-rules-b.ts) e os dois resolvers de combate
 * (src/lib/combat.ts) — PvP (resolveAttack) e PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (11/12/2026):
 * - Proteção Divina é AUTOMÁTICA: quando o gatilho acontece, o dano é
 *   cortado pela metade e 1 stack da bênção é consumido, sem escolha.
 * - "Aliado sob a bênção" = aliado que recebeu cura/suporte do Clérigo
 *   (marcado como abençoado por 2 turnos; a marca guarda o id do Clérigo
 *   que abençoou). O Clérigo só é protegido se ele mesmo tiver sido alvo
 *   da própria cura/suporte — os stacks dele não o protegem sozinhos.
 * - Gatilho: o dano deixaria o aliado com 20% ou menos do HP máximo
 *   (calculado com o HP antes do dano e o dano após as outras reduções).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita, do Tank, do Cryomante,
 * do Runomante e do Monge):
 *   node --test --loader /tmp/alias-loader.mjs scripts/clerigo.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as clerigoModule from "../src/lib/passives/class-rules-b.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";
import { finalStats } from "../src/lib/stats.ts";

const {
  classClerigoOnSupport,
  classClerigoMarkBlessed,
  classClerigoProtecaoDivina,
} = clerigoModule;

function clericChar() {
  return {
    id: "clerigo-1",
    name: "Clérigo",
    raceId: "humano",
    classId: "clerigo",
    affinityId: "luz",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function allyChar(hp) {
  return {
    id: "aliado-1",
    name: "Aliado",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}

function attackerChar() {
  return {
    id: "atk-1",
    name: "Atacante",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function enemyAttacker() {
  const stats = { hp: 30, mp: 0, est: 0, san: 0, atk: 10, atkMgc: 0, def: 0, res: 0, agi: 0, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 30, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

/** Estado com a bênção do Clérigo (stacks) e a marca de abençoado no aliado. */
function stateWith(stacks, blessed = true, clericId = "clerigo-1") {
  const entries = [
    { id: "class:clerigo:bencao", characterId: clericId, origin: "class", name: "Bênção Sagrada", stacks, maxStacks: 3, turnsRemaining: 2, active: true, meta: {} },
  ];
  if (blessed) {
    entries.push({ id: "class:clerigo:abençoado", characterId: "aliado-1", origin: "class", name: "Abençoado", stacks: 1, maxStacks: 1, turnsRemaining: 2, active: true, meta: { clericId } });
  }
  return { entries };
}

function bencaoStacks(st) {
  return st.entries.find((e) => e.id === "class:clerigo:bencao")?.stacks ?? 0;
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Clérigo — marca de abençoado (função real)", () => {
  it("marca o alvo com o id do Clérigo, ativa por 2 turnos", () => {
    const st = { entries: [] };
    classClerigoMarkBlessed(st, "clerigo-1", "aliado-1");
    const e = st.entries.find((x) => x.id === "class:clerigo:abençoado");
    assert.ok(e);
    assert.equal(e.characterId, "aliado-1");
    assert.equal(e.meta.clericId, "clerigo-1");
    assert.equal(e.active, true);
    assert.equal(e.turnsRemaining, 2);
  });

  it("remarcar refresca a duração sem duplicar a entrada", () => {
    const st = { entries: [] };
    classClerigoMarkBlessed(st, "clerigo-1", "aliado-1");
    classClerigoMarkBlessed(st, "clerigo-1", "aliado-1");
    assert.equal(st.entries.filter((x) => x.id === "class:clerigo:abençoado").length, 1);
  });

  it("sem alvo, não marca nada", () => {
    const st = { entries: [] };
    classClerigoMarkBlessed(st, "clerigo-1", "");
    assert.equal(st.entries.length, 0);
  });
});

describe("Clérigo — Proteção Divina (função real)", () => {
  it("dano que deixaria ≤20% de HP é cortado pela metade e consome 1 stack", () => {
    const st = stateWith(2);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r.mult, 0.5);
    assert.equal(r.consumed, true);
    assert.match(r.note ?? "", /Proteção Divina/);
    assert.equal(bencaoStacks(st), 1);
  });

  it("fronteira: deixado com exatamente 20% dispara", () => {
    const st = stateWith(1);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 30);
    assert.equal(r.mult, 0.5);
    assert.equal(r.consumed, true);
    assert.equal(bencaoStacks(st), 0);
  });

  it("dano que deixa acima de 20% não dispara nem consome", () => {
    const st = stateWith(2);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 29);
    assert.equal(r.mult, 1);
    assert.equal(r.consumed, false);
    assert.equal(bencaoStacks(st), 2);
  });

  it("dano letal também dispara (HP final ≤ 20%)", () => {
    const st = stateWith(1);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 10, 100, 50);
    assert.equal(r.mult, 0.5);
    assert.equal(r.consumed, true);
  });

  it("sem stack não há proteção", () => {
    const st = stateWith(0);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r.mult, 1);
    assert.equal(r.consumed, false);
  });

  it("aliado não abençoado não recebe a proteção", () => {
    const st = stateWith(2, false);
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r.mult, 1);
    assert.equal(r.consumed, false);
    assert.equal(bencaoStacks(st), 2);
  });

  it("marca inativa não protege", () => {
    const st = stateWith(2);
    st.entries.find((e) => e.id === "class:clerigo:abençoado").active = false;
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r.mult, 1);
    assert.equal(bencaoStacks(st), 2);
  });

  it("marca de outro Clérigo não consome os stacks deste", () => {
    const st = stateWith(2, true, "clerigo-1");
    // A marca aponta para um segundo Clérigo, que não tem bênção.
    st.entries.find((e) => e.id === "class:clerigo:abençoado").meta = { clericId: "clerigo-2" };
    const r = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r.mult, 1);
    assert.equal(r.consumed, false);
    assert.equal(bencaoStacks(st), 2);
  });

  it("dano 0 e defensor morto não disparam", () => {
    const st = stateWith(2);
    assert.equal(classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 0).mult, 1);
    assert.equal(classClerigoProtecaoDivina(st, "aliado-1", 0, 100, 35).mult, 1);
    assert.equal(bencaoStacks(st), 2);
  });

  it("último stack consumido: depois dele não há mais proteção", () => {
    const st = stateWith(1);
    classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(bencaoStacks(st), 0);
    const r2 = classClerigoProtecaoDivina(st, "aliado-1", 50, 100, 35);
    assert.equal(r2.mult, 1);
    assert.equal(r2.consumed, false);
  });
});

describe("Clérigo — stacks e cura de 3 stacks continuam funcionando (regressão)", () => {
  it("3 suportes → cura 10% do HP máximo e zera os stacks", () => {
    const st = { entries: [] };
    const ch = clericChar();
    const r1 = classClerigoOnSupport(st, ch);
    assert.equal(r1.def, 1);
    const r2 = classClerigoOnSupport(st, ch);
    assert.equal(r2.def, 2);
    const r3 = classClerigoOnSupport(st, ch);
    assert.equal(r3.heal, 0.1);
    assert.equal(st.entries.find((e) => e.id === "class:clerigo:bencao")?.stacks, 0);
  });
});

describe("Clérigo — Proteção Divina nos resolvers (código real)", () => {
  it("PvP: dano que deixaria ≤20% é cortado pela metade e consome 1 stack", () => {
    Math.random = () => 0.9; // guerreiro ATK 8 → damageDie = 1 + floor(0,9 × 8) = 8
    const def = allyChar(15); // HP máx 37; 15 − 10 = 5 ≤ 7,4
    const maxHp = finalStats(def).hp;
    assert.equal(maxHp, 37);
    const control = resolveAttack({
      attacker: attackerChar(),
      defender: allyChar(15),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(control.damage, 8);
    const st = stateWith(2);
    const res = resolveAttack({
      attacker: attackerChar(),
      defender: def,
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(res.damage, 4);
    assert.ok(res.notes.some((n) => n.includes("Proteção Divina")));
    assert.equal(bencaoStacks(st), 1);
  });

  it("PvP: dano que deixa acima de 20% não dispara", () => {
    Math.random = () => 0.9;
    const st = stateWith(2);
    const res = resolveAttack({
      attacker: attackerChar(),
      defender: allyChar(30), // 30 − 10 = 20 > 7,4
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(res.damage, 8);
    assert.equal(bencaoStacks(st), 2);
  });

  it("PvE: dano que deixaria ≤20% é cortado pela metade e consome 1 stack", () => {
    Math.random = () => 0.9;
    const def = allyChar(15);
    const control = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: allyChar(15),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: { entries: [] },
    });
    assert.equal(control.damage, 10);
    const st = stateWith(2);
    const res = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: def,
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(res.damage, 5);
    assert.ok(res.notes.some((n) => n.includes("Proteção Divina")));
    assert.equal(bencaoStacks(st), 1);
  });

  it("PvE: aliado não abençoado não recebe a proteção", () => {
    Math.random = () => 0.9;
    const st = stateWith(2, false);
    const res = resolveEnemyAttack({
      attacker: enemyAttacker(),
      defender: allyChar(15),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(res.damage, 10);
    assert.equal(bencaoStacks(st), 2);
  });

  it("PvE: inimigo como defensor não recebe a proteção", () => {
    Math.random = () => 0.9;
    const st = stateWith(2);
    const res = resolveEnemyAttack({
      attacker: attackerChar(),
      defender: enemyAttacker(),
      kind: "physical",
      attackerRoll: 12,
      defenderRoll: 5,
      passiveState: st,
    });
    assert.equal(res.damage, 8);
    assert.equal(bencaoStacks(st), 2);
  });
});
