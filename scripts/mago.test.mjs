/**
 * Testes da mecânica do Mago — Octagrama Arcano, efeito visual da
 * afinidade do próprio Mago (11/12/2026). Importa o código REAL: o corpo
 * da passiva no payload gerado (src/lib/passives/class-rules-a.ts) e os
 * dois resolvers de combate (src/lib/combat.ts) — PvP (resolveAttack) e
 * PvE (resolveEnemyAttack).
 *
 * Decisões do Jota (11/12/2026):
 * - Usar um efeito já decidido de cada afinidade, os efeitos mais
 *   básicos — o estágio 1 da tabela oficial de efeitos de afinidade do
 *   Platis_Raizes (AFFINITY_EFFECTS, 24 efeitos).
 * - Com os 8 efeitos o Mago ficava muito forte (OP): os efeitos passam
 *   a ser SÓ VISUAIS, sem duração e sem debuff mecânico.
 * - Correção: NÃO são os 8 efeitos visuais — no máximo, de acordo com
 *   a afinidade do Mago, terá o efeito: o Octagrama mostra visualmente
 *   só o efeito da afinidade do próprio Mago (um único efeito).
 *   fogo Queimadura · agua Molhado · terra Lentidão · vento Rajada ·
 *   luz Clarão · trevas Escuridão · fisico Impacto · magico Centelha.
 * +50% de dano mágico e 100% de MP continuam (a parte mecânica).
 *
 * Os arquivos usam imports sem extensão e alias `@/`, então roda com o
 * loader de alias (mesmo padrão dos testes da Rita, do Tank, do
 * Cryomante e do Runomante):
 *   node --test --loader /tmp/alias-loader.mjs scripts/mago.test.mjs
 */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as magoModule from "../src/lib/passives/class-rules-a.ts";
import { resolveAttack, resolveEnemyAttack } from "../src/lib/combat.ts";

const { classMagoOnSkill, classMagoConsumePrime } = magoModule;

/** O efeito visual de cada afinidade (estágio 1 do Platis_Raizes). */
const EXPECTED_VISUAL = {
  fogo: "Queimadura",
  agua: "Molhado",
  terra: "Lentidão",
  vento: "Rajada",
  luz: "Clarão",
  trevas: "Escuridão",
  fisico: "Impacto",
  magico: "Centelha",
};

function magoChar(affinityId = "fogo") {
  return {
    id: "mago-1",
    name: "Mago",
    raceId: "humano",
    classId: "mago",
    affinityId,
    brasaoXp: 0,
    equipment: {},
    current: { hp: 50, mp: 30, est: 0, san: 0 },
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
    current: { hp: 200, mp: 0, est: 0, san: 0 },
  };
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

function primedState() {
  return {
    entries: [
      {
        id: "class:mago:octagrama",
        characterId: "mago-1",
        origin: "class",
        name: "Octagrama Arcano",
        stacks: 8,
        maxStacks: 8,
        turnsRemaining: null,
        active: true,
        meta: { lastAffinity: "magico", primed: true },
      },
    ],
  };
}

function octagramaEntry(state) {
  return state.entries.find((e) => e.id === "class:mago:octagrama");
}

const origRandom = Math.random;
afterEach(() => {
  Math.random = origRandom;
});

describe("Mago — corpo do Octagrama", () => {
  it("consumir retorna mult 1.5 + só o visual da afinidade do Mago e zera os stacks", () => {
    const state = primedState();
    const r = classMagoConsumePrime(state, magoChar(), "magical");
    assert.equal(r.mult, 1.5);
    assert.deepEqual(r.visualEffects, ["Queimadura"]);
    assert.match(r.note ?? "", /efeito visual/);
    assert.match(r.note ?? "", /Queimadura/);
    assert.equal(octagramaEntry(state).stacks, 0);
    assert.equal(octagramaEntry(state).meta.primed, false);
  });

  it("o visual é o da afinidade do Mago — um único efeito, não os 8", () => {
    for (const [affinity, visual] of Object.entries(EXPECTED_VISUAL)) {
      const state = primedState();
      const r = classMagoConsumePrime(state, magoChar(affinity), "magical");
      assert.deepEqual(r.visualEffects, [visual]);
      assert.equal(r.visualEffects.length, 1);
    }
  });

  it("consumir só vale para dano mágico — físico não consome", () => {
    const state = primedState();
    const r = classMagoConsumePrime(state, magoChar(), "physical");
    assert.equal(r.mult, 1);
    assert.equal(r.visualEffects, undefined);
    assert.equal(octagramaEntry(state).stacks, 8);
    assert.equal(octagramaEntry(state).meta.primed, true);
  });

  it("sem primed não consome", () => {
    const state = { entries: [] };
    classMagoOnSkill(state, magoChar(), "fogo");
    const r = classMagoConsumePrime(state, magoChar(), "magical");
    assert.equal(r.mult, 1);
    assert.equal(r.visualEffects, undefined);
  });

  it("não-Mago não consome", () => {
    const state = primedState();
    const r = classMagoConsumePrime(state, targetChar(), "magical");
    assert.equal(r.mult, 1);
    assert.equal(r.visualEffects, undefined);
  });

  it("OnSkill: afinidades diferentes acumulam até 8 e armam; mesma não", () => {
    const state = { entries: [] };
    const ch = magoChar();
    const affs = ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"];
    for (let i = 0; i < affs.length; i++) {
      const r = classMagoOnSkill(state, ch, affs[i]);
      assert.equal(octagramaEntry(state).stacks, i + 1);
      if (i < affs.length - 1) assert.equal(octagramaEntry(state).meta.primed, undefined);
      void r;
    }
    assert.equal(octagramaEntry(state).meta.primed, true);
    const again = classMagoOnSkill(state, ch, "magico");
    assert.equal(octagramaEntry(state).stacks, 8);
    void again;
    const other = classMagoOnSkill(state, ch, "fogo");
    assert.equal(octagramaEntry(state).stacks, 8);
    void other;
  });
});

describe("Mago — gancho no PvP (resolveAttack, código real)", () => {
  it("primed + ataque mágico → ×1.5, só o visual da afinidade, restoreMp", () => {
    Math.random = () => 0.5; // dado de dano no meio; acerto forçado pelas rolagens
    const base = {
      attacker: magoChar(),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveAttack({ ...base, passiveState: { entries: [] } });
    const primed = resolveAttack({ ...base, passiveState: primedState() });
    assert.equal(primed.hit, true);
    assert.deepEqual(primed.magoVisualEffects, ["Queimadura"]);
    assert.equal(primed.restoreMp, true);
    assert.match(primed.notes.join(" "), /efeito visual/);
    assert.equal(primed.damage, Math.round(plain.damage * 1.5));
    assert.equal(plain.magoVisualEffects, undefined);
    assert.equal(plain.restoreMp, false);
  });

  it("erro não consome o Octagrama", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const r = resolveAttack({
      attacker: magoChar(),
      defender: targetChar(),
      kind: "magical",
      attackerRoll: 5,
      defenderRoll: 15,
      passiveState: state,
    });
    assert.equal(r.hit, false);
    assert.equal(r.magoVisualEffects, undefined);
    assert.equal(r.restoreMp, false);
    assert.equal(octagramaEntry(state).meta.primed, true);
    assert.equal(octagramaEntry(state).stacks, 8);
  });

  it("ataque físico primed não consome", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const r = resolveAttack({
      attacker: magoChar(),
      defender: targetChar(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.equal(r.magoVisualEffects, undefined);
    assert.equal(octagramaEntry(state).meta.primed, true);
  });
});

describe("Mago — gancho no PvE (resolveEnemyAttack, código real)", () => {
  it("Mago ataca inimigo, primed + mágico → ×1.5, só o visual, restoreMp", () => {
    Math.random = () => 0.5;
    const base = {
      attacker: magoChar(),
      defender: enemyTarget(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
    };
    const plain = resolveEnemyAttack({ ...base, passiveState: { entries: [] } });
    const primed = resolveEnemyAttack({ ...base, passiveState: primedState() });
    assert.equal(primed.hit, true);
    assert.deepEqual(primed.magoVisualEffects, ["Queimadura"]);
    assert.equal(primed.restoreMp, true);
    assert.equal(primed.damage, Math.round(plain.damage * 1.5));
    assert.equal(plain.magoVisualEffects, undefined);
  });

  it("Mago de afinidade Água → visual Molhado no PvE", () => {
    Math.random = () => 0.5;
    const r = resolveEnemyAttack({
      attacker: magoChar("agua"),
      defender: enemyTarget(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: primedState(),
    });
    assert.equal(r.hit, true);
    assert.deepEqual(r.magoVisualEffects, ["Molhado"]);
  });

  it("inimigo ataca o Mago → nenhum visual do Octagrama", () => {
    Math.random = () => 0.5;
    const r = resolveEnemyAttack({
      attacker: enemyTarget(),
      defender: magoChar(),
      kind: "magical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: primedState(),
    });
    assert.equal(r.magoVisualEffects, undefined);
    assert.equal(r.restoreMp, false);
  });

  it("Mago ataca inimigo com dano físico primed → não consome", () => {
    Math.random = () => 0.5;
    const state = primedState();
    const r = resolveEnemyAttack({
      attacker: magoChar(),
      defender: enemyTarget(),
      kind: "physical",
      attackerRoll: 15,
      defenderRoll: 5,
      passiveState: state,
    });
    assert.equal(r.hit, true);
    assert.equal(r.magoVisualEffects, undefined);
    assert.equal(octagramaEntry(state).meta.primed, true);
  });
});
