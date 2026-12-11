/**
 * Testes da LIGAÇÃO do Gladiador na loja (store.ts) — Arena
 * Sangrenta, restrição de bônus: roubo do efeito positivo de outro
 * inimigo.
 *
 * Decisão do Jota (11/12/2026): a restrição "não pode receber bônus
 * provenientes de outros inimigos" seria "como se roubasse o efeito
 * positivo de um inimigo". Leitura adotada: enquanto luta contra o
 * Adversário, um efeito positivo (buff/recovery) que seria aplicado a
 * OUTRO inimigo (combatEnemies, não o Adversário) não entra no
 * inimigo — é aplicado no Gladiador com os mesmos stacks/duração/
 * power, com registro no log visível. O gancho é o ponto central
 * applyCombatStatusEffect, por onde passam os efeitos de skill.
 * Personagem (aliado ou duelo PvP) nunca é alvo de roubo — o motor
 * não tem times (mesmo padrão do Lanceiro/Cavaleiro). Adversário
 * caído e ainda não substituído: sem roubo.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Lanceiro. Dado determinístico: os D20s
 * sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter } from "./stats.ts";
import type { Skill } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function addGladiador(name = "Gladiador"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "gladiador",
    affinityId: "fisico",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atk: 20 },
  });
  return ch.id;
}

function addAlly(name = "Aliado"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi: 10 } });
  return ch.id;
}

/** Aliado com skill que concede Fortalecimento ao defensor. */
function addBufferAlly(name = "Suporte"): string {
  const skill: Skill = {
    id: "suporte-fortalecer",
    slot: 0,
    name: "Fortalecer Alvo",
    affinity: "luz",
    description: "buff de teste aplicado no defensor",
    type: "buff",
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
    effects: [{ effectId: "strengthening", target: "defender", stacks: 1, duration: 2, chance: 100 }],
  };
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 15, atk: 20 },
    skills: [skill],
  });
  return ch.id;
}

function addEnemy(name = "Eco Oco", hp = 200): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

function effectOf(targetId: string, effectId: string) {
  return api().combatStatusEffects.find((e) => e.targetId === targetId && e.id === effectId);
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

/** Gladiador + 2 inimigos; Adversário = inimigo A. */
function setupPvE() {
  fresh();
  const gladiador = addGladiador();
  const adv = addEnemy("Adversário");
  const outro = addEnemy("Outro Inimigo");
  api().startCombat();
  api().setGladiadorAdversary(gladiador, adv);
  return { gladiador, adv, outro };
}

test("PvE: buff em outro inimigo é roubado pelo Gladiador (stacks/duração/power preservados)", () => {
  const { gladiador, outro } = setupPvE();
  const applied = api().applyCombatStatusEffect("atk", outro, { stacks: 2, duration: 3, power: 3 });
  assert.equal(applied, true);
  assert.equal(effectOf(outro, "atk"), undefined, "não entra no inimigo");
  const stolen = effectOf(gladiador, "atk");
  assert.equal(stolen?.stacks, 2);
  assert.equal(stolen?.duration, 3);
  assert.equal(stolen?.power, 3);
  assert.match(logText(), /Arena Sangrenta — rouba ATK de Outro Inimigo/);
});

test("PvE: buff no próprio Adversário NÃO é roubado", () => {
  const { gladiador, adv } = setupPvE();
  api().applyCombatStatusEffect("atk", adv, { stacks: 1, duration: 2 });
  assert.equal(effectOf(adv, "atk")?.stacks, 1);
  assert.equal(effectOf(gladiador, "atk"), undefined);
  assert.doesNotMatch(logText(), /rouba/);
});

test("PvE: debuff em outro inimigo NÃO é roubado", () => {
  const { gladiador, outro } = setupPvE();
  api().applyCombatStatusEffect("weakness", outro, { stacks: 1, duration: 2 });
  assert.equal(effectOf(outro, "weakness")?.stacks, 1);
  assert.equal(effectOf(gladiador, "weakness"), undefined);
});

test("PvE: recovery (Roubo de Vida) em outro inimigo é roubado", () => {
  const { gladiador, outro } = setupPvE();
  api().applyCombatStatusEffect("lifesteal", outro, { stacks: 1, duration: 2 });
  assert.equal(effectOf(outro, "lifesteal"), undefined);
  assert.equal(effectOf(gladiador, "lifesteal")?.stacks, 1);
  assert.match(logText(), /rouba Roubo de Vida de Outro Inimigo/);
});

test("PvE: cleanse (Limpeza) em outro inimigo NÃO é roubado", () => {
  const { gladiador, outro } = setupPvE();
  api().applyCombatStatusEffect("clean", outro, { stacks: 1, duration: 1 });
  assert.equal(effectOf(outro, "clean")?.stacks, 1);
  assert.equal(effectOf(gladiador, "clean"), undefined);
});

test("PvE: sem Adversário escolhido, buff em inimigo não é roubado", () => {
  fresh();
  const gladiador = addGladiador();
  const inimigo = addEnemy();
  api().startCombat();
  api().applyCombatStatusEffect("atk", inimigo, { stacks: 1, duration: 2 });
  assert.equal(effectOf(inimigo, "atk")?.stacks, 1);
  assert.equal(effectOf(gladiador, "atk"), undefined);
});

test("PvE: Adversário caído (ainda não substituído) → sem roubo", () => {
  const { gladiador, adv, outro } = setupPvE();
  const en = api().combatEnemies[adv];
  usePlatis.setState({
    combatEnemies: { ...api().combatEnemies, [adv]: { ...en, current: { ...en.current, hp: 0 } } },
  });
  api().applyCombatStatusEffect("atk", outro, { stacks: 1, duration: 2 });
  assert.equal(effectOf(outro, "atk")?.stacks, 1, "sem Adversário vivo, o buff fica no inimigo");
  assert.equal(effectOf(gladiador, "atk"), undefined);
});

test("PvE: escolher novo Adversário reativa o roubo (e o antigo vira alvo)", () => {
  const { gladiador, adv, outro } = setupPvE();
  api().setGladiadorAdversary(gladiador, outro);
  api().applyCombatStatusEffect("def", adv, { stacks: 1, duration: 2 });
  assert.equal(effectOf(adv, "def"), undefined, "antigo Adversário agora é 'outro inimigo'");
  assert.equal(effectOf(gladiador, "def")?.stacks, 1);
});

test("PvE: buff de skill que cairia em outro inimigo é roubado (rollCombat)", () => {
  fresh();
  const gladiador = addGladiador();
  const suporte = addBufferAlly();
  const adv = addEnemy("Adversário");
  const outro = addEnemy("Outro Inimigo");
  api().startCombat();
  api().setGladiadorAdversary(gladiador, adv);
  advanceTo(suporte);
  api().selectFighter("defender", outro);
  api().rollCombat("physical", "suporte-fortalecer");
  assert.equal(effectOf(outro, "strengthening"), undefined, "Fortalecimento não fica no inimigo");
  assert.equal(effectOf(gladiador, "strengthening")?.stacks, 1, "foi roubado pelo Gladiador");
  assert.match(logText(), /rouba Fortalecimento de Outro Inimigo/);
});

test("PvP: Adversário é personagem — buff em outro inimigo é roubado, buff no Adversário/aliado não", () => {
  fresh();
  const gladiador = addGladiador();
  const rival = addAlly("Rival");
  const aliado = addAlly("Aliado");
  const inimigo = addEnemy();
  api().startCombat();
  api().setGladiadorAdversary(gladiador, rival);

  // Buff no Adversário (personagem): não rouba.
  api().applyCombatStatusEffect("atk", rival, { stacks: 1, duration: 2 });
  assert.equal(effectOf(rival, "atk")?.stacks, 1);
  assert.equal(effectOf(gladiador, "atk"), undefined);

  // Buff num aliado (personagem): não rouba (motor sem times).
  api().applyCombatStatusEffect("def", aliado, { stacks: 1, duration: 2 });
  assert.equal(effectOf(aliado, "def")?.stacks, 1);
  assert.equal(effectOf(gladiador, "def"), undefined);

  // Buff num inimigo de verdade: rouba.
  api().applyCombatStatusEffect("agi", inimigo, { stacks: 1, duration: 2 });
  assert.equal(effectOf(inimigo, "agi"), undefined);
  assert.equal(effectOf(gladiador, "agi")?.stacks, 1);
});

test("dois Gladiadores: rouba o primeiro cujo Adversário não é o alvo", () => {
  fresh();
  const gla1 = addGladiador("Gladiador Um");
  const gla2 = addGladiador("Gladiador Dois");
  const adv = addEnemy("Adversário");
  const outro = addEnemy("Outro Inimigo");
  api().startCombat();
  // gla1 luta contra `outro` (protegido dele); gla2 contra `adv`.
  api().setGladiadorAdversary(gla1, outro);
  api().setGladiadorAdversary(gla2, adv);
  api().applyCombatStatusEffect("atk", outro, { stacks: 1, duration: 2 });
  assert.equal(effectOf(outro, "atk"), undefined);
  assert.equal(effectOf(gla1, "atk"), undefined, "o Adversário dele não é roubado por ele");
  assert.equal(effectOf(gla2, "atk")?.stacks, 1, "o outro Gladiador rouba");
});
