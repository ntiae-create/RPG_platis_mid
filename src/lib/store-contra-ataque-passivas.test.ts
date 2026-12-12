/**
 * Regressão (12/12/2026): o contra-ataque chamava os resolvers sem
 * o `passiveState` da loja, então stacks de passiva não acumulavam
 * e efeitos armados não consumiam nele. Agora ele passa o estado
 * (e status/Harmonia/posições) e salva o estado retornado, como um
 * ataque normal — sem reabrir contra-ataque contra contra-ataque.
 *
 * Casos representativos: Cryomante acumulando Congelamento até
 * congelar (PvE), Runomante consumindo o Efeito da Morte (PvP) e
 * Proteção Divina do Clérigo protegendo o alvo do contra-ataque.
 *
 * Roda com `node --experimental-strip-types --loader
 * /tmp/alias-loader.mjs --test` (mesmo padrão dos outros testes).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { classRunomanteOnSkill } from "./passives/index.ts";
import type { Character, Stats } from "../data/types.ts";

const api = () => usePlatis.getState();

const queue: number[] = [];
const fallback = [0.5, 0.51, 0.52, 0.53, 0.54];
let fi = 0;
const realRandom = Math.random;
Math.random = () => (queue.length ? queue.shift()! : fallback[fi++ % fallback.length]);

function charWith(
  name: string,
  classId: Character["classId"],
  affinityId: Character["affinityId"],
  target: Partial<Stats>,
): Character {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId, affinityId,
  });
  const base = finalStats(ch);
  const allocated = { ...ch.allocated };
  for (const k of Object.keys(target) as (keyof Stats)[]) {
    allocated[k] = (allocated[k] ?? 0) + (target[k]! - base[k]);
  }
  const out = { ...ch, allocated, skills: [] };
  const fin = finalStats(out);
  for (const k of Object.keys(target) as (keyof Stats)[]) {
    assert.equal(fin[k], target[k], `${name}.${k} deveria ser ${target[k]}`);
  }
  return out;
}

function fresh(): void {
  queue.length = 0;
  api().resetAll();
  api().setRole("mestre");
}

function ready(id: string, hp?: number): void {
  const ch = api().characters[id];
  api().patchCharacter(id, {
    current: { ...ch.current, hp: hp ?? finalStats(ch).hp, est: 50 },
  });
}

/** Contra-ataque determinístico: D20 12 contra D20 5, dano no meio do dado. */
function counter(defenderId: string, attackerId: string): void {
  usePlatis.setState({ pendingCounter: { defenderId, attackerId } });
  queue.push(0.55, 0.2, 0.5);
  api().resolveCounter("attack");
  assert.equal(api().pendingCounter, null, "contra-ataque não reabre outro contra-ataque");
}

test("PvE: Cryomante acumula Congelamento no contra-ataque e congela no 3º", () => {
  fresh();
  const cryo = charWith("Crio", "cryomante", "agua", { atk: 20, hp: 100 });
  api().addCharacter(cryo);
  api().addCombatEnemy({
    name: "Eco Oco",
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 50, san: 50, atk: 10, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp: 200, mp: 0, est: 50, san: 50 },
    skills: [],
  });
  const enemyId = Object.keys(api().combatEnemies)[0];
  api().startCombat();
  ready(cryo.id);

  const congStacks = () =>
    api().combatPassiveState.entries.find(
      (e) => e.id === `class:cryomante:cong:${cryo.id}`,
    )?.stacks ?? 0;

  counter(cryo.id, enemyId);
  assert.equal(congStacks(), 1, "1º contra-ataque acumula 1 Congelamento");
  counter(cryo.id, enemyId);
  assert.equal(congStacks(), 2, "2º contra-ataque acumula o 2º");
  counter(cryo.id, enemyId);
  assert.equal(congStacks(), 0, "3º consome as pilhas");
  const freeze = api().combatStatusEffects.find(
    (e) => e.id === "freeze" && e.targetId === enemyId && e.stacks > 0,
  );
  assert.ok(freeze, "3 Congelamentos via contra-ataque congelam o inimigo");
  assert.equal(freeze.duration, 1);
  assert.ok(
    api().combatPassiveState.entries.some(
      (e) => e.characterId === enemyId && e.id === "class:cryomante:resfriado" && e.active,
    ),
    "janela de Resfriado marcada",
  );
});

test("PvP: Runomante consome o Efeito da Morte no contra-ataque", () => {
  fresh();
  const runo = charWith("Runo", "runomante", "fogo", { atk: 10, hp: 100 });
  const target = charWith("Alvo", "guerreiro", "fogo", { def: 0, hp: 100 });
  api().addCharacter(runo);
  api().addCharacter(target);
  api().startCombat();
  ready(runo.id);
  ready(target.id, 100);

  const state = { entries: [] as never[] };
  for (const aff of ["fogo", "agua", "terra", "vento", "luz", "trevas", "fisico", "magico"]) {
    classRunomanteOnSkill(state as never, api().characters[runo.id], aff);
  }
  const primed = (state.entries as Array<{ stacks: number; meta: { primed?: boolean } }>)[0];
  assert.equal(primed.stacks, 8);
  assert.equal(primed.meta.primed, true);
  usePlatis.setState({ combatPassiveState: state as never });

  counter(runo.id, target.id);

  const entry = api().combatPassiveState.entries.find(
    (e) => e.characterId === runo.id && e.id === "class:runomante:runa",
  );
  assert.equal(entry?.stacks, 0, "runas consumidas pelo contra-ataque");
  assert.equal(entry?.meta.primed, false);
  // Dano do dado (ATK 10, meio do dado = 6) + Efeito da Morte (30% de 100).
  assert.equal(api().characters[target.id].current.hp, 100 - 6 - 30);
});

test("PvP: Proteção Divina protege o alvo do contra-ataque e consome stack", () => {
  fresh();
  const counterChar = charWith("Contra", "guerreiro", "fogo", { atk: 20, hp: 100 });
  const blessed = charWith("Abençoado", "guerreiro", "fogo", { def: 0, hp: 50 });
  const cleric = charWith("Clérigo", "clerigo", "luz", { hp: 100 });
  api().addCharacter(counterChar);
  api().addCharacter(blessed);
  api().addCharacter(cleric);
  api().startCombat();
  ready(counterChar.id);
  ready(blessed.id, 15);
  ready(cleric.id);

  usePlatis.setState({
    combatPassiveState: {
      entries: [
        {
          id: "class:clerigo:bencao", characterId: cleric.id, origin: "class",
          name: "Bênção Sagrada", stacks: 2, maxStacks: 3, turnsRemaining: 2,
          active: true, meta: {},
        },
        {
          id: "class:clerigo:abençoado", characterId: blessed.id, origin: "class",
          name: "Abençoado", stacks: 1, maxStacks: 1, turnsRemaining: 2,
          active: true, meta: { clericId: cleric.id },
        },
      ],
    } as never,
  });

  counter(counterChar.id, blessed.id);

  // Dano 11 (ATK 20, meio do dado) deixaria o abençoado com 4/50 HP
  // (≤20%): Proteção Divina corta pela metade (6) e consome 1 stack.
  assert.equal(api().characters[blessed.id].current.hp, 15 - 6);
  const blessing = api().combatPassiveState.entries.find(
    (e) => e.characterId === cleric.id && e.id === "class:clerigo:bencao",
  );
  assert.equal(blessing?.stacks, 1, "1 stack da bênção consumido");
});

test.after(() => {
  Math.random = realRandom;
});
