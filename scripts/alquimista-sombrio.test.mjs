/**
 * Testes da mecânica do Alquimista Sombrio — Alquimia Profana +
 * Corrosão Profana (11/12/2026).
 * Importa o código REAL: os corpos da passiva nos payloads gerados
 * (src/lib/passives/class-rules-c.ts e o agregador em class-rules-a.ts),
 * os dois resolvers de combate (src/lib/combat.ts) — PvP
 * (resolveAttack) e PvE (resolveEnemyAttack) — e o executor de
 * comandos de skill (limpeza não remove a Corrosão).
 *
 * Decisão do Jota (11/12/2026): o veneno vem de TODAS as skills dele —
 * qualquer skill do Alquimista Sombrio que aplique veneno arma a
 * Corrosão Profana (a arma em si é na loja; aqui o corpo e o consumo).
 *
 * Alquimia Profana: HP ≤ 20% → +3 ATK MGC e +3 INT (checagem pura pelo
 * HP, mesmo padrão do Berserk); acima de 20% o bônus some.
 * Corrosão Profana: ao envenenar, os próximos 2 ataques bem-sucedidos
 * contra o alvo aplicam Corrosão por 2 turnos (−4 HP/turno, não sai na
 * limpeza de debuff). Erro não consome; o golpe que envenena não
 * consome (a arma acontece depois, na loja).
 *
 * Roda com o loader de alias (mesmo padrão dos testes do Druida):
 *   node --test --loader /tmp/alias-loader.mjs scripts/alquimista-sombrio.test.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as cModule from "../src/lib/passives/class-rules-c.ts";
import * as aModule from "../src/lib/passives/class-rules-a.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";
import { executeSkillCommands } from "../src/lib/skill-command-executor.ts";
import { STATUS_EFFECTS } from "../src/data/types.ts";

const {
  classAlquimistaSombrioProfanaMods,
  classAlquimistaSombrioOnPoison,
  classAlquimistaSombrioCorrosaoOnHit,
} = cModule;
const { classAttackerStatMods } = aModule;

function sombrioChar(hp = 50) {
  return {
    id: "alq-1",
    name: "Alquimista Sombrio",
    raceId: "humano",
    classId: "alquimista-sombrio",
    affinityId: "trevas",
    brasaoXp: 0,
    equipment: {},
    current: { hp, mp: 0, est: 0, san: 0 },
  };
}

function allyChar() {
  return {
    id: "ali-1",
    name: "Aliado",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 0, est: 0, san: 0 },
  };
}

function targetChar() {
  return { ...allyChar(), id: "tgt-1", name: "Alvo" };
}

function enemyTarget() {
  const stats = { hp: 200, mp: 0, est: 0, san: 0, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 };
  return {
    id: "gob-1",
    name: "Goblin",
    kind: "monster",
    level: 1,
    stats,
    current: { hp: 200, mp: 0, est: 0, san: 0 },
    skills: [],
  };
}

function corEntry(state, targetId) {
  return state.entries.find(
    (e) => e.characterId === targetId && e.id.startsWith("class:alquimista-sombrio:corrosao:"),
  );
}

describe("Alquimista Sombrio — Alquimia Profana (função real)", () => {
  it("HP exatamente 20% → +3 ATK MGC e +3 INT", () => {
    const r = classAlquimistaSombrioProfanaMods(sombrioChar(20), 100);
    assert.equal(r.active, true);
    assert.equal(r.atkMgc, 3);
    assert.equal(r.int, 3);
  });

  it("HP abaixo de 20% → ativa; acima de 20% → some", () => {
    assert.equal(classAlquimistaSombrioProfanaMods(sombrioChar(1), 100).active, true);
    const acima = classAlquimistaSombrioProfanaMods(sombrioChar(21), 100);
    assert.equal(acima.active, false);
    assert.equal(acima.atkMgc, 0);
    assert.equal(acima.int, 0);
    assert.equal(classAlquimistaSombrioProfanaMods(sombrioChar(100), 100).active, false);
  });

  it("HP 0 (derrotado) não ativa; outra classe não ganha nada", () => {
    assert.equal(classAlquimistaSombrioProfanaMods(sombrioChar(0), 100).active, false);
    const guerreiro = { ...sombrioChar(10), classId: "guerreiro" };
    assert.equal(classAlquimistaSombrioProfanaMods(guerreiro, 100).active, false);
  });

  it("agregador de atributos soma +3/+3 só na faixa de HP ≤ 20%", () => {
    const base = { hp: 100, mp: 0, est: 0, san: 0, atk: 5, atkMgc: 5, def: 0, res: 0, agi: 5, int: 5 };
    const baixo = classAttackerStatMods({ entries: [] }, sombrioChar(20), 100, base);
    assert.equal(baixo.atkMgc, 3);
    assert.equal(baixo.int, 3);
    const alto = classAttackerStatMods({ entries: [] }, sombrioChar(21), 100, base);
    assert.equal(alto.atkMgc ?? 0, 0);
    assert.equal(alto.int ?? 0, 0);
  });
});

describe("Alquimista Sombrio — Corrosão Profana (arma e consumo)", () => {
  it("envenenar arma 2 acertos; cada acerto aplica e consome 1; o 3º não aplica", () => {
    const state = { entries: [] };
    const arm = classAlquimistaSombrioOnPoison(state, sombrioChar(), "tgt-1");
    assert.equal(arm.armed, true);
    assert.equal(corEntry(state, "tgt-1")?.stacks, 2);

    const h1 = classAlquimistaSombrioCorrosaoOnHit(state, "tgt-1");
    assert.equal(h1.applyCorrosao, true);
    assert.equal(h1.sourceId, "alq-1");
    assert.equal(corEntry(state, "tgt-1")?.stacks, 1);

    const h2 = classAlquimistaSombrioCorrosaoOnHit(state, "tgt-1");
    assert.equal(h2.applyCorrosao, true);
    assert.equal(corEntry(state, "tgt-1")?.stacks, 0);
    assert.equal(corEntry(state, "tgt-1")?.active, false);

    const h3 = classAlquimistaSombrioCorrosaoOnHit(state, "tgt-1");
    assert.equal(h3.applyCorrosao, false);
  });

  it("reenvenenar renova a contagem para 2 (não acumula além)", () => {
    const state = { entries: [] };
    classAlquimistaSombrioOnPoison(state, sombrioChar(), "tgt-1");
    classAlquimistaSombrioCorrosaoOnHit(state, "tgt-1");
    assert.equal(corEntry(state, "tgt-1")?.stacks, 1);
    classAlquimistaSombrioOnPoison(state, sombrioChar(), "tgt-1");
    assert.equal(corEntry(state, "tgt-1")?.stacks, 2);
    assert.equal(corEntry(state, "tgt-1")?.active, true);
  });

  it("não arma em si mesmo nem para outra classe; sem arma, acerto não aplica", () => {
    const state = { entries: [] };
    assert.equal(classAlquimistaSombrioOnPoison(state, sombrioChar(), "alq-1").armed, false);
    const guerreiro = { ...sombrioChar(), classId: "guerreiro" };
    assert.equal(classAlquimistaSombrioOnPoison(state, guerreiro, "tgt-1").armed, false);
    assert.equal(corEntry(state, "tgt-1"), undefined);
    assert.equal(classAlquimistaSombrioCorrosaoOnHit(state, "tgt-1").applyCorrosao, false);
  });

  it("efeito corrosao existe: debuff, sem stack, descrição com −4 HP e sem limpeza", () => {
    const def = STATUS_EFFECTS.corrosao;
    assert.ok(def);
    assert.equal(def.category, "debuff");
    assert.equal(def.maxStacks, 1);
    assert.match(def.description, /-4 HP por turno durante 2 turnos/);
    assert.match(def.description, /limpeza/);
  });

  it("limpeza de debuff (executor) remove o veneno mas NÃO a Corrosão", () => {
    const effects = [
      { id: "poison", targetId: "tgt-1", stacks: 1, duration: 2 },
      { id: "corrosao", targetId: "tgt-1", stacks: 1, duration: 2 },
      { id: "weakness", targetId: "tgt-1", stacks: 1, duration: 2 },
    ];
    const out = executeSkillCommands("/limpeza", {
      defender: targetChar(),
      currentEffects: effects,
    });
    const ids = out.effects.filter((e) => e.targetId === "tgt-1").map((e) => e.id);
    assert.ok(ids.includes("corrosao"), "Corrosão permanece após a limpeza");
    assert.ok(!ids.includes("poison"), "veneno sai na limpeza");
    assert.ok(!ids.includes("weakness"), "outros debuffs saem na limpeza");
    assert.ok(ids.includes("clean"), "imunidade da limpeza é aplicada");
  });

  it("comando /corrosao aplica o efeito por 2 turnos (executor)", () => {
    const out = executeSkillCommands("/corrosao", { defender: targetChar(), currentEffects: [] });
    const cor = out.effects.find((e) => e.id === "corrosao" && e.targetId === "tgt-1");
    assert.ok(cor);
    assert.equal(cor.duration, 2);
  });
});

describe("Alquimista Sombrio — resolvers PvP e PvE", () => {
  it("PvP: acerto de aliado contra o envenenado aplica Corrosão e consome; erro não consome", () => {
    const state = { entries: [] };
    classAlquimistaSombrioOnPoison(state, sombrioChar(), "tgt-1");

    const miss = resolveAttack({
      attacker: allyChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 1,
      defenderRoll: 20,
      passiveState: state,
    });
    assert.equal(miss.hit, false);
    assert.equal(miss.applyCorrosao ?? false, false);
    assert.equal(corEntry(state, "tgt-1")?.stacks, 2, "erro não consome a contagem");

    const hit1 = resolveAttack({
      attacker: allyChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: state,
    });
    assert.equal(hit1.hit, true);
    assert.equal(hit1.applyCorrosao, true);
    assert.equal(hit1.corrosaoSourceId, "alq-1");
    assert.equal(corEntry(state, "tgt-1")?.stacks, 1);

    const hit2 = resolveAttack({
      attacker: sombrioChar(),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: state,
    });
    assert.equal(hit2.applyCorrosao, true);
    assert.equal(corEntry(state, "tgt-1")?.stacks, 0);

    const hit3 = resolveAttack({
      attacker: allyChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: state,
    });
    assert.equal(hit3.applyCorrosao ?? false, false, "contagem esgotada: 3º acerto não aplica");
  });

  it("PvP: Alquimia Profana entra no cálculo com HP ≤ 20% e some acima", () => {
    // HP máximo do personagem de teste vem do finalStats (humano base);
    // 1 HP está certamente ≤ 20% e 50 HP certamente acima.
    const baixo = resolveAttack({
      attacker: sombrioChar(1),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
    });
    assert.ok(baixo.notes.some((n) => n.includes("ATK MGC +3")), baixo.notes.join(" | "));
    assert.ok(baixo.notes.some((n) => n.includes("INT +3")), baixo.notes.join(" | "));

    const alto = resolveAttack({
      attacker: sombrioChar(50),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
    });
    assert.ok(!alto.notes.some((n) => n.includes("INT +3")), alto.notes.join(" | "));
  });

  it("PvE: acerto contra o inimigo envenenado aplica Corrosão; erro não consome", () => {
    const state = { entries: [] };
    classAlquimistaSombrioOnPoison(state, sombrioChar(), "gob-1");

    const miss = resolveEnemyAttack({
      attacker: allyChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 1,
      defenderRoll: 20,
      passiveState: state,
    });
    assert.equal(miss.hit, false);
    assert.equal(miss.applyCorrosao ?? false, false);
    assert.equal(corEntry(state, "gob-1")?.stacks, 2);

    const hit = resolveEnemyAttack({
      attacker: allyChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: state,
    });
    assert.equal(hit.hit, true);
    assert.equal(hit.applyCorrosao, true);
    assert.equal(hit.corrosaoSourceId, "alq-1");
    assert.equal(corEntry(state, "gob-1")?.stacks, 1);
    assert.ok(hit.log.some((l) => l.text.includes("Corrosão")), "log visível da Corrosão");
  });

  it("PvE: Alquimia Profana vale no atacante com HP ≤ 20%", () => {
    const baixo = resolveEnemyAttack({
      attacker: sombrioChar(1),
      defender: enemyTarget(),
      kind: "magical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
    });
    assert.ok(baixo.notes.some((n) => n.includes("Alquimia Profana")), baixo.notes.join(" | "));

    const alto = resolveEnemyAttack({
      attacker: sombrioChar(50),
      defender: enemyTarget(),
      kind: "magical",
      attackerRoll: 20,
      defenderRoll: 1,
      passiveState: { entries: [] },
    });
    assert.ok(!alto.notes.some((n) => n.includes("Alquimia Profana")), alto.notes.join(" | "));
  });
});
