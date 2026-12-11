/**
 * Testes da LIGAÇÃO da Proteção Divina do Clérigo na loja (store.ts).
 *
 * Cobre a marcação de abençoado na cura/suporte do Clérigo e o corte de
 * 50% do dano com consumo de 1 stack, no PvP e no PvE.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes da Rita, do Cryomante, do Runomante e do Monge
 * (store-cryomante.test.ts, store-runomante.test.ts).
 * Dado determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11);
 * no empate, o desempate físico favorece o atacante com ATK maior que a DEF
 * do alvo. Dano determinístico: ATK 18 → dado 10; ATK 20 (inimigo) → dado 11.
 * A nota "Proteção Divina" vive só no `notes` do resolver (a loja não copia
 * `notes` para o log visível — mesmo padrão do Mago/Tank/Runomante); o que
 * prova a proteção aqui é o HP final + o consumo do stack.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, Skill } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function healSkill(): Skill {
  return {
    id: "clerigo-cura",
    slot: 0,
    name: "Cura",
    affinity: "luz",
    description: "cura de teste do Clérigo",
    type: "heal",
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
  };
}

function addCleric(name = "Clérigo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "clerigo",
    affinityId: "luz",
  });
  api().addCharacter({ ...ch, skills: [healSkill()] });
  return ch.id;
}

function addAlly(name = "Aliado", agi = 0): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  // AGI alocado: o inimigo ataca sozinho, na vez dele, o primeiro
  // sobrevivente da ordem (AGI maior primeiro) — o alvo do teste precisa
  // estar em primeiro para o inimigo mirar nele.
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi }, skills: [] });
  return ch.id;
}

function addAttacker(name = "Atacante"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  // ATK 18 alocado: vence o desempate físico e dá dano 10 (dado fixo).
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, atk: 10 }, skills: [] });
  return ch.id;
}

function addEnemy(name = "Eco Oco"): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk: 20, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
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

function bencaoEntry(clericId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === clericId && e.id === "class:clerigo:bencao",
  );
}

function bencaoStacks(clericId: string): number {
  return bencaoEntry(clericId)?.stacks ?? 0;
}

function blessedEntry(allyId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === allyId && e.id === "class:clerigo:abençoado",
  );
}

function setHp(id: string, hp: number): void {
  const ch = api().characters[id];
  api().patchCharacter(id, { current: { ...ch.current, hp } });
}

function blessAlly(clericId: string, allyId: string): void {
  advanceTo(clericId);
  api().selectFighter("defender", allyId);
  api().rollCombat("physical", "clerigo-cura");
  assert.ok(blessedEntry(allyId), "aliado marcado como abençoado");
  assert.equal(blessedEntry(allyId)?.meta.clericId, clericId);
  assert.equal(bencaoStacks(clericId), 1);
}

test("cura do Clérigo marca o aliado como abençoado e concede 1 stack (loja)", () => {
  fresh();
  const cleric = addCleric();
  const ally = addAlly();
  api().startCombat();
  blessAlly(cleric, ally);
  assert.equal(blessedEntry(ally)?.active, true);
  assert.equal(blessedEntry(ally)?.turnsRemaining, 2);
});

test("Proteção Divina corta o dano pela metade e consome 1 stack (PvP)", () => {
  fresh();
  const cleric = addCleric();
  const ally = addAlly();
  const attacker = addAttacker();
  api().startCombat();
  blessAlly(cleric, ally);
  // Guerreiro: HP máx 37; 15 − 10 = 5 ≤ 7,4 → dispara; metade: 5 → HP 10.
  setHp(ally, 15);
  advanceTo(attacker);
  api().selectFighter("defender", ally);
  api().rollCombat("physical");
  assert.equal(api().characters[ally].current.hp, 10);
  assert.equal(bencaoStacks(cleric), 0);
});

test("Proteção Divina corta o dano pela metade e consome 1 stack (PvE)", () => {
  fresh();
  // O inimigo ataca sozinho, na vez dele, o primeiro sobrevivente
  // ADICIONADO (não o primeiro da ordem) — por isso o aliado entra antes
  // do Clérigo aqui. Ver `nextTurn` (targetId = survivingCharacters[0]).
  const ally = addAlly("Aliado", 20);
  const cleric = addCleric();
  addEnemy();
  api().startCombat();
  blessAlly(cleric, ally);
  // Inimigo ATK 20 → dano 11; 15 − 11 = 4 ≤ 7,4 → dispara; metade: 6 → HP 9.
  setHp(ally, 15);
  waitEnemyAttack(ally, 15);
  assert.equal(api().characters[ally].current.hp, 9);
  assert.equal(bencaoStacks(cleric), 0);
});

test("aliado não abençoado não recebe a proteção (PvE)", () => {
  fresh();
  const ally2 = addAlly("Aliado 2", 20);
  const cleric = addCleric();
  const ally = addAlly("Aliado");
  addEnemy();
  api().startCombat();
  blessAlly(cleric, ally);
  setHp(ally, 15);
  setHp(ally2, 15);
  waitEnemyAttack(ally2, 15);
  // Dano cheio (11) e o stack do Clérigo intacto.
  assert.equal(api().characters[ally2].current.hp, 4);
  assert.equal(bencaoStacks(cleric), 1);
  assert.equal(blessedEntry(ally2), undefined);
});

test("sem stack não há proteção: 3 curas zeram os stacks e o ataque passa inteiro (PvE)", () => {
  fresh();
  const ally = addAlly("Aliado", 20);
  const cleric = addCleric();
  addEnemy();
  api().startCombat();
  advanceTo(cleric);
  api().selectFighter("defender", ally);
  api().rollCombat("physical", "clerigo-cura");
  api().rollCombat("physical", "clerigo-cura");
  api().rollCombat("physical", "clerigo-cura");
  // A 3ª cura zera os stacks (e cura 10% do HP máx); a marca continua.
  assert.equal(bencaoStacks(cleric), 0);
  assert.ok(blessedEntry(ally), "marca de abençoado continua após as 3 curas");
  setHp(ally, 15);
  waitEnemyAttack(ally, 15);
  assert.equal(api().characters[ally].current.hp, 4);
  assert.equal(bencaoStacks(cleric), 0);
});

test("dano que deixa acima de 20% não dispara a proteção (PvP)", () => {
  fresh();
  const cleric = addCleric();
  const ally = addAlly();
  const attacker = addAttacker();
  api().startCombat();
  blessAlly(cleric, ally);
  // 30 − 10 = 20 > 7,4 → não dispara; dano cheio.
  setHp(ally, 30);
  advanceTo(attacker);
  api().selectFighter("defender", ally);
  api().rollCombat("physical");
  assert.equal(api().characters[ally].current.hp, 20);
  assert.equal(bencaoStacks(cleric), 1);
});
