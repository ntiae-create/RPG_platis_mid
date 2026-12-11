import { test } from "node:test";
import assert from "node:assert/strict";
import type { Character } from "@/data/types";
import type { KitResolveContext } from "./types.ts";
import type { PassiveCombatState } from "@/lib/passives/types";
import { ritaKit } from "./rita.ts";
import {
  RITA_ENTRY_CRONICA,
  RITA_ENTRY_PARADOXO,
  RITA_ENTRY_SKILL_TURN,
} from "@/lib/special-characters/rita-summon.ts";

type StatusCall = {
  effectId: string;
  targetId: string;
  options?: { stacks?: number; duration?: number | null; power?: number; sourceId?: string };
};

function makeAttacker(): Character {
  return {
    id: "rita-1",
    name: "Rita",
    raceId: "humano",
    classId: "mago",
    brasaoXp: 0,
    allocated: { atkMgc: 10 },
  } as unknown as Character;
}

function makeCtx(attacker: Character, state: PassiveCombatState) {
  const logs: string[] = [];
  const statuses: StatusCall[] = [];
  const damages: { enemyId: string; amount: number }[] = [];
  const heals: { allyId: string; amount: number }[] = [];
  const ctx: KitResolveContext = {
    attacker,
    allyIds: ["rita-1", "ally-1"],
    enemyIds: ["enemy-1", "enemy-2"],
    defenderId: "ally-1",
    passiveState: state,
    applyStatus: (effectId, targetId, options) => {
      statuses.push({ effectId, targetId, options });
    },
    damageEnemy: (enemyId, amount) => {
      damages.push({ enemyId, amount });
    },
    healAlly: (allyId, amount) => {
      heals.push({ allyId, amount });
    },
    log: (text) => {
      logs.push(text);
    },
    // Dado fixo: 1d12 sempre cai 6 (teste determinístico).
    rollDie: () => 6,
  };
  return { ctx, logs, statuses, damages, heals };
}

/** Simula o tick da loja no início do turno da Rita (desativa o marcador de turno). */
function tickTurnMarker(state: PassiveCombatState): void {
  for (const e of state.entries) {
    if (e.id === RITA_ENTRY_SKILL_TURN && e.turnsRemaining !== null) {
      e.turnsRemaining -= 1;
      if (e.turnsRemaining <= 0) {
        e.active = false;
        e.turnsRemaining = 0;
      }
    }
  }
}

function armCombat(state: PassiveCombatState, attacker: Character): string[] {
  const logs: string[] = [];
  ritaKit.onCombatStart?.({
    self: attacker,
    allyIds: ["rita-1", "ally-1"],
    passiveState: state,
    applyStatus: () => {},
    log: (text) => {
      logs.push(text);
    },
  });
  return logs;
}

test("onCombatStart arma Crônica (0 pilhas) e Paradoxo (armado, sem uso)", () => {
  const state: PassiveCombatState = { entries: [] };
  const logs = armCombat(state, makeAttacker());
  const cronica = state.entries.find((e) => e.id === RITA_ENTRY_CRONICA);
  assert.ok(cronica);
  assert.equal(cronica.stacks, 0);
  assert.equal(cronica.maxStacks, 6);
  assert.equal(cronica.meta.ascensao, 0);
  const paradoxo = state.entries.find((e) => e.id === RITA_ENTRY_PARADOXO);
  assert.ok(paradoxo);
  assert.equal(paradoxo.meta.armed, true);
  assert.equal(paradoxo.meta.used, false);
  assert.match(logs.join("\n"), /Crônica Temporal armada/);
  assert.match(logs.join("\n"), /Paradoxo Temporal armado/);
  assert.match(logs.join("\n"), /25% do HP/);
});

test("onPassiveTurn converte Crônica em Ascensão (1:1) e zera as pilhas", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const cronica = state.entries.find((e) => e.id === RITA_ENTRY_CRONICA);
  assert.ok(cronica);
  cronica.stacks = 3;
  const logs: string[] = [];
  ritaKit.onPassiveTurn?.({
    self: attacker,
    allyIds: ["rita-1", "ally-1"],
    turnInCombat: 2,
    passiveState: state,
    applyStatus: () => {},
    log: (text) => {
      logs.push(text);
    },
  });
  assert.equal(cronica.stacks, 0);
  assert.equal(cronica.meta.ascensao, 3);
  assert.match(logs.join("\n"), /3 pilha\(s\) de Crônica viraram Ascensão Cronal \(total: 3\)/);
});

test("onPassiveTurn sem Crônica não faz nada", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const logs: string[] = [];
  ritaKit.onPassiveTurn?.({
    self: attacker,
    allyIds: ["rita-1", "ally-1"],
    turnInCombat: 2,
    passiveState: state,
    applyStatus: () => {},
    log: (text) => {
      logs.push(text);
    },
  });
  assert.equal(logs.length, 0);
});

test("Aceleração Temporal aplica Fortalecimento (+2 ATK/+2 ATK MGC, 2 turnos)", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, statuses, logs } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-aceleracao-temporal", ctx);
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].effectId, "strengthening");
  assert.equal(statuses[0].targetId, "ally-1");
  assert.equal(statuses[0].options?.duration, 2);
  assert.match(logs.join("\n"), /Aceleração Temporal/);
});

test("1 skill por turno: a 2ª skill no mesmo turno é bloqueada", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, heals, logs } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-aceleracao-temporal", ctx);
  ritaKit.resolveSkill("rita-rebobinar", ctx);
  assert.equal(heals.length, 0);
  assert.match(logs.join("\n"), /já usou uma skill neste turno/);
});

test("cada skill só 1x por batalha, mesmo em outro turno", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, statuses, logs } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-aceleracao-temporal", ctx);
  assert.equal(statuses.length, 1);
  // Turno seguinte: o marcador de turno desativa (tick da loja).
  tickTurnMarker(state);
  ritaKit.resolveSkill("rita-aceleracao-temporal", ctx);
  assert.equal(statuses.length, 1);
  assert.match(logs.join("\n"), /já foi usada nesta batalha/);
});

test("skill diferente no turno seguinte funciona (máx. 3 por aparição)", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, statuses, heals } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-aceleracao-temporal", ctx);
  tickTurnMarker(state);
  ritaKit.resolveSkill("rita-rebobinar", ctx);
  assert.equal(statuses.length, 2);
  assert.equal(heals.length, 1);
  assert.equal(heals[0].amount, 15);
});

test("Rebobinar cura 15 e limpa debuff (clean, 1 turno)", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, statuses, heals } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-rebobinar", ctx);
  assert.deepEqual(heals, [{ allyId: "ally-1", amount: 15 }]);
  const clean = statuses.find((s) => s.effectId === "clean");
  assert.ok(clean);
  assert.equal(clean.targetId, "ally-1");
  assert.equal(clean.options?.duration, 1);
});

test("Colapso consome a Crônica: dano = ATK MGC + 1d12 + 3 por pilha", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const cronica = state.entries.find((e) => e.id === RITA_ENTRY_CRONICA);
  assert.ok(cronica);
  cronica.stacks = 2;
  const { ctx, damages, logs } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-colapso-eixo-temporal", ctx);
  // ATK MGC real via finalStats: Humano base 4 + Mago 4 + allocated 10 = 18;
  // 18 + 1d12=6 + 3×2 = 30 em cada inimigo.
  assert.deepEqual(damages, [
    { enemyId: "enemy-1", amount: 30 },
    { enemyId: "enemy-2", amount: 30 },
  ]);
  assert.equal(cronica.stacks, 0);
  assert.match(logs.join("\n"), /3 × 2 Crônica/);
});

test("Colapso sem Crônica dá só ATK MGC + 1d12", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, damages } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-colapso-eixo-temporal", ctx);
  // ATK MGC real via finalStats: 18 + 1d12=6 = 24 em cada inimigo.
  assert.deepEqual(damages, [
    { enemyId: "enemy-1", amount: 24 },
    { enemyId: "enemy-2", amount: 24 },
  ]);
});

test("Decreto Futuro registra a ordem ao mestre e só pode ser usado 1x", () => {
  const state: PassiveCombatState = { entries: [] };
  const attacker = makeAttacker();
  armCombat(state, attacker);
  const { ctx, logs } = makeCtx(attacker, state);
  ritaKit.resolveSkill("rita-decreto-futuro", ctx);
  assert.match(logs.join("\n"), /Mestre: zere a recarga de todas as habilidades dos aliados/);
  tickTurnMarker(state);
  ritaKit.resolveSkill("rita-decreto-futuro", ctx);
  assert.match(logs.join("\n"), /já foi usada nesta batalha/);
});

test("kit tem 4 skills de luz e a passiva Crônica Temporal", () => {
  assert.equal(ritaKit.matchName, "rita");
  assert.equal(ritaKit.displayName, "Rita");
  assert.equal(ritaKit.personalPassive.name, "Crônica Temporal");
  assert.equal(ritaKit.skills.length, 4);
  assert.ok(ritaKit.skills.every((s) => s.affinity === "luz"));
  assert.deepEqual(
    ritaKit.skills.map((s) => s.id),
    [
      "rita-aceleracao-temporal",
      "rita-rebobinar",
      "rita-colapso-eixo-temporal",
      "rita-decreto-futuro",
    ],
  );
});
