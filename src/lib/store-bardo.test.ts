/**
 * Testes da LIGAÇÃO da Sinfonia do Bardo na loja (store.ts).
 *
 * Cobre a área de influência = TODOS os aliados (decisão do Jota,
 * 11/12/2026): quando o Bardo usa uma habilidade de suporte, o stack
 * (+1 em todos os atributos por 2 turnos) vai para todos os personagens
 * aliados em combate — o próprio Bardo incluído — não importa se a skill
 * foi de alvo único ou em área. Inimigos ficam fora.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita, do Cryomante, do Runomante, do Monge
 * e do Clérigo. Dado determinístico: os D20s sempre dão 11
 * (0,50–0,54 → 1+floor(r*20) = 11); no empate, o desempate físico
 * favorece o atacante com ATK maior que a DEF do alvo. Dano do inimigo:
 * ATK 40 → dado 21 ou 22 (1+floor(r*40)); com Harmonia, ×0,8 → 17 ou 18.
 * A nota "Harmonia" vive só no `notes` do resolver (a loja não copia
 * `notes` para o log visível — mesmo padrão do Mago/Tank/Runomante); o
 * que prova a Harmonia aqui é a flag na entrada + o dano medido.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Skill } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function buffSkill(target: "unico" | "area" = "unico"): Skill {
  return {
    id: "bardo-buff",
    slot: 0,
    name: "Canção",
    affinity: "luz",
    description: "buff de teste do Bardo",
    type: "buff",
    cost: { hp: 0, mp: 0, est: 0 },
    target,
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
  };
}

function addBardo(name = "Bardo", agi = 15, target: "unico" | "area" = "unico"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "bardo",
    affinityId: "luz",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi }, skills: [buffSkill(target)] });
  return ch.id;
}

function addAlly(name = "Aliado", agi = 10, hp = 0): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi, hp }, skills: [] });
  if (hp > 0) {
    const t = api().characters[ch.id];
    api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  }
  return ch.id;
}

function addEnemy(name = "Eco Oco", atk = 40): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp: 200, mp: 0, est: 0, san: 50 },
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

/**
 * O turno do inimigo dispara sozinho dentro do `nextTurn` (ele ataca e o
 * turno avança) — não dá para `advanceTo(inimigo)`. Avança turnos até o
 * HP do alvo mudar (só o ataque do inimigo tira HP dele).
 */
function waitEnemyAttack(targetId: string, hpBefore: number): void {
  let guard = 0;
  while (api().characters[targetId].current.hp === hpBefore && guard++ < 12) {
    api().nextTurn();
  }
  assert.notEqual(api().characters[targetId].current.hp, hpBefore, "inimigo atacou");
}

function sinfoniaEntry(bardoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === bardoId && e.id === "class:bardo:sinfonia",
  );
}

function effectStacks(targetId: string, effectId: string): number {
  return (
    api().combatStatusEffects.find((e) => e.targetId === targetId && e.id === effectId)?.stacks ?? 0
  );
}

function effectOf(targetId: string, effectId: string) {
  return api().combatStatusEffects.find((e) => e.targetId === targetId && e.id === effectId);
}

function useBuff(bardoId: string, targetId: string): void {
  advanceTo(bardoId);
  api().selectFighter("defender", targetId);
  api().rollCombat("physical", "bardo-buff");
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

const ALL_ATTRS = ["atk", "atk_mgc", "def", "res", "agi", "int"];

test("skill de suporte de alvo único concede o stack a TODOS os aliados (PvP)", () => {
  fresh();
  const bardo = addBardo();
  const allyA = addAlly("Aliado A", 10);
  const allyB = addAlly("Aliado B", 5);
  api().startCombat();
  useBuff(bardo, allyA);
  assert.equal(sinfoniaEntry(bardo)?.stacks, 1);
  assert.match(logText(), /Sinfonia 1\/3/);
  // Todos os aliados — o próprio Bardo incluído — recebem +1 em tudo por
  // 2 turnos, mesmo quem não foi o alvo da skill.
  for (const id of [bardo, allyA, allyB]) {
    for (const attr of ALL_ATTRS) {
      assert.equal(effectStacks(id, attr), 1, `${attr} de ${id}`);
    }
    const atk = effectOf(id, "atk");
    assert.equal(atk?.duration, 2);
    assert.equal(atk?.sourceId, bardo);
  }
});

test("skill em área também concede a todos (PvP)", () => {
  fresh();
  const bardo = addBardo("Bardo", 15, "area");
  const allyA = addAlly("Aliado A", 10);
  const allyB = addAlly("Aliado B", 5);
  api().startCombat();
  useBuff(bardo, allyA);
  assert.equal(sinfoniaEntry(bardo)?.stacks, 1);
  for (const id of [bardo, allyA, allyB]) {
    for (const attr of ALL_ATTRS) {
      assert.equal(effectStacks(id, attr), 1, `${attr} de ${id}`);
    }
  }
});

test("3 usos → Harmonia ativa, stacks zerados, 2 turnos (PvP)", () => {
  fresh();
  const bardo = addBardo();
  const allyA = addAlly("Aliado A", 10);
  api().startCombat();
  useBuff(bardo, allyA);
  useBuff(bardo, allyA);
  useBuff(bardo, allyA);
  const entry = sinfoniaEntry(bardo);
  assert.equal(entry?.meta.harmonia, true);
  assert.equal(entry?.stacks, 0);
  assert.equal(entry?.turnsRemaining, 2);
  assert.match(logText(), /Harmonia/);
});

test("Harmonia: aliado sofre 20% menos dano do inimigo (PvE)", () => {
  fresh();
  // O inimigo ataca sozinho, na vez dele, o primeiro sobrevivente
  // ADICIONADO — por isso o aliado entra antes do Bardo aqui.
  const ally = addAlly("Aliado", 20, 300);
  const bardo = addBardo("Bardo", 15);
  addEnemy("Eco Oco", 40);
  api().startCombat();
  const hp0 = api().characters[ally].current.hp;
  useBuff(bardo, ally);
  waitEnemyAttack(ally, hp0);
  const d1 = hp0 - api().characters[ally].current.hp;
  assert.ok(d1 === 21 || d1 === 22, `dano sem Harmonia ${d1} em {21,22}`);
  // 2º e 3º usos na mesma rodada: Harmonia ativa antes do próximo ataque.
  const hp1 = api().characters[ally].current.hp;
  advanceTo(bardo);
  useBuff(bardo, ally);
  useBuff(bardo, ally);
  assert.equal(sinfoniaEntry(bardo)?.meta.harmonia, true);
  waitEnemyAttack(ally, hp1);
  const d2 = hp1 - api().characters[ally].current.hp;
  assert.ok(d2 === 17 || d2 === 18, `dano com Harmonia ${d2} em {17,18}`);
});

test("skill em área no PvE concede a todos os aliados e nada ao inimigo", () => {
  fresh();
  const bardo = addBardo("Bardo", 15, "area");
  const allyA = addAlly("Aliado A", 10);
  const enemy = addEnemy("Eco Oco", 40);
  api().startCombat();
  useBuff(bardo, allyA);
  assert.equal(sinfoniaEntry(bardo)?.stacks, 1);
  for (const id of [bardo, allyA]) {
    for (const attr of ALL_ATTRS) {
      assert.equal(effectStacks(id, attr), 1, `${attr} de ${id}`);
    }
  }
  for (const attr of ALL_ATTRS) {
    assert.equal(effectStacks(enemy, attr), 0, `${attr} do inimigo`);
  }
});
