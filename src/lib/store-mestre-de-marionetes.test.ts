/**
 * Testes da LIGAÇÃO do Mestre de Marionetes na loja (store.ts) —
 * Fios do Destino (segundo HP da Marionete) + Marionete Sombraneco.
 *
 * Decisões do Jota (12/12/2026):
 * - A Marionete tem HP próprio POR RANK (o mestre decide o rank; HP
 *   base = % do HP máximo do Mestre, ceil; padrão D = 20%) e começa o
 *   combate cheia (semeada no início do combate).
 * - O dano sofrido pelo Mestre DIVIDE: ¾ nele, ¼ no HP da Marionete
 *   (parcela floor(¼) devolvida ao Mestre, padrão Paladino/Domador).
 *   O segundo HP substitui a transferência de 20% ao alvo vinculado.
 * - HP da Marionete zerado → Sombraneco desbloqueia (ação livre na
 *   vez do Mestre, imobiliza 1 inimigo por 1 turno, 1 uso; se a
 *   Imobilização não entrar, não gasta). Com a Marionete caída, o
 *   Mestre sofre o dano inteiro. Botão Nova Marionete cria outra
 *   cheia depois da queda (apenas 1 ativa).
 *
 * O inimigo ataca sozinho o primeiro sobrevivente ADICIONADO — o Mestre
 * é adicionado primeiro para ser o alvo dele.
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão dos testes
 * do Domador. D20s determinísticos (11; empate resolvido por ATK > DEF).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { classMarioneteSombranecoReady } from "./passives/index.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function addMestre(name = "Mestre de Marionetes"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "mestre-de-marionetes",
    affinityId: "trevas",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 300, agi: 20, atk: 8 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addAtacante(name = "Atacante"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 100, agi: 20, atk: 60 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name: string, hp = 200, atk = 50): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function fioEntry(mestreId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === mestreId && e.id === "class:marionete:fio",
  );
}

function puppetHp(mestreId: string): number {
  const v = fioEntry(mestreId)?.meta.puppetHp;
  return typeof v === "number" ? v : 0;
}

/** HP máximo esperado no rank padrão D (20% do HP máximo, ceil). */
function puppetMaxHp(mestreId: string): number {
  return Math.max(1, Math.ceil((finalStats(api().characters[mestreId]).hp * 20) / 100));
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function absorbLogCount(): number {
  return api().combatLog.filter((l) => l.text.includes("Marionete absorve")).length;
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

/** Avança turnos até o HP do Mestre cair (o inimigo age sozinho no nextTurn). */
function untilMasterHpDrops(mestreId: string, before: number): void {
  let guard = 0;
  while (api().characters[mestreId].current.hp >= before && guard++ < 10) api().nextTurn();
  assert.ok(api().characters[mestreId].current.hp < before, "o HP do Mestre precisava cair");
}

function healMaster(mestreId: string): void {
  const ch = api().characters[mestreId];
  api().patchCharacter(mestreId, {
    current: { ...ch.current, hp: finalStats(ch).hp },
  });
}

/** Inimigo bate no Mestre (curando ele entre golpes) até o HP da Marionete zerar. */
function untilPuppetLost(mestreId: string): void {
  let guard = 0;
  while (!classMarioneteSombranecoReady(api().combatPassiveState, mestreId) && guard++ < 60) {
    healMaster(mestreId);
    untilMasterHpDrops(mestreId, api().characters[mestreId].current.hp);
  }
  assert.equal(
    classMarioneteSombranecoReady(api().combatPassiveState, mestreId),
    true,
    "a Sombraneco precisava desbloquear",
  );
}

test("Fios: Marionete começa cheia no rank padrão D (20% do HP máximo) e o dano divide ¾/¼ (loja, PvE)", () => {
  fresh();
  const mestre = addMestre();
  const enemy = addEnemy("Inimigo");
  api().startCombat();

  // Semeada no início do combate, cheia: rank D, 20% do HP máximo.
  assert.equal(fioEntry(mestre)?.meta.rank, "D");
  assert.equal(fioEntry(mestre)?.meta.puppetMaxHp, puppetMaxHp(mestre));
  assert.equal(puppetHp(mestre), puppetMaxHp(mestre));

  const masterBefore = api().characters[mestre].current.hp;
  const puppetBefore = puppetHp(mestre);
  const enemyBefore = api().combatEnemies[enemy].current.hp;
  untilMasterHpDrops(mestre, masterBefore);

  const masterLoss = masterBefore - api().characters[mestre].current.hp;
  const puppetLoss = puppetBefore - puppetHp(mestre);
  const dealt = masterLoss + puppetLoss;
  assert.ok(puppetLoss > 0, "a Marionete precisava absorver a parcela");
  assert.equal(puppetLoss, Math.floor(dealt / 4), "parcela = ¼ do dano (Mestre fica com ¾)");
  assert.match(logText(), /Fios do Destino — Marionete rank D absorve \d+ de dano \(¼\) · HP da Marionete \d+\/\d+/);
  // Sem transferência: ninguém mais perde HP pela divisão.
  assert.equal(api().combatEnemies[enemy].current.hp, enemyBefore);
  assert.ok(!logText().includes("20% transferido"));
});

test("Fios: divisão ¾/¼ também no PvP (personagem atacando o Mestre)", () => {
  fresh();
  const mestre = addMestre();
  const atacante = addAtacante();
  api().startCombat();

  advanceTo(atacante);
  const masterBefore = api().characters[mestre].current.hp;
  const puppetBefore = puppetHp(mestre);
  api().selectFighter("defender", mestre);
  api().rollCombat("physical");

  const masterLoss = masterBefore - api().characters[mestre].current.hp;
  const puppetLoss = puppetBefore - puppetHp(mestre);
  assert.ok(masterLoss > 0, "o golpe precisava acertar o Mestre");
  assert.ok(puppetLoss > 0, "a Marionete precisava absorver a parcela");
  assert.equal(puppetLoss, Math.floor((masterLoss + puppetLoss) / 4));
});

test("Fios: Mestre ATACANDO não divide nada (a divisão é no dano recebido)", () => {
  fresh();
  const mestre = addMestre();
  const enemy = addEnemy("Inimigo", 200, 1);
  api().startCombat();

  advanceTo(mestre);
  const puppetBefore = puppetHp(mestre);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");

  assert.equal(puppetHp(mestre), puppetBefore);
  assert.equal(absorbLogCount(), 0);
});

test("HP da Marionete zerado desbloqueia a Sombraneco; depois o Mestre sofre dano inteiro (loja, PvE)", () => {
  fresh();
  const mestre = addMestre();
  addEnemy("Inimigo");
  api().startCombat();

  untilPuppetLost(mestre);
  assert.match(logText(), /perdeu a Marionete — Marionete Sombraneco desbloqueada/);
  assert.equal(puppetHp(mestre), 0);

  // Com a Marionete caída: próximo golpe não divide nada.
  healMaster(mestre);
  const absorbsBefore = absorbLogCount();
  const masterBefore = api().characters[mestre].current.hp;
  untilMasterHpDrops(mestre, masterBefore);
  assert.equal(absorbLogCount(), absorbsBefore, "sem Marionete ativa, sem divisão");
  assert.equal(classMarioneteSombranecoReady(api().combatPassiveState, mestre), true);
});

test("Nova Marionete: só depois de perder a atual; volta cheia e divide de novo (loja)", () => {
  fresh();
  const mestre = addMestre();
  addEnemy("Inimigo");
  api().startCombat();

  // Com a Marionete ativa, recriar não faz nada (sem curar de graça).
  const masterBefore = api().characters[mestre].current.hp;
  untilMasterHpDrops(mestre, masterBefore);
  const partial = puppetHp(mestre);
  assert.ok(partial < puppetMaxHp(mestre));
  api().recreateMarionete(mestre);
  assert.equal(puppetHp(mestre), partial);
  assert.ok(!logText().includes("Nova Marionete criada"));

  // Depois de perder: cria outra cheia (descarta a Sombraneco pronta).
  untilPuppetLost(mestre);
  api().recreateMarionete(mestre);
  assert.equal(puppetHp(mestre), puppetMaxHp(mestre));
  assert.equal(classMarioneteSombranecoReady(api().combatPassiveState, mestre), false);
  assert.match(logText(), /Nova Marionete criada \(rank D · HP \d+\)/);

  // E a nova Marionete volta a absorver ¼ do dano.
  healMaster(mestre);
  const before2 = api().characters[mestre].current.hp;
  untilMasterHpDrops(mestre, before2);
  assert.ok(puppetHp(mestre) < puppetMaxHp(mestre));
});

test("Rank: com ela cheia o mestre define o rank; danificada, não troca (loja)", () => {
  fresh();
  const mestre = addMestre();
  addEnemy("Inimigo");
  api().startCombat();

  // Cheia (rank D semeado): definir EX troca o HP base para 150%.
  api().recreateMarionete(mestre, "EX");
  const exMax = Math.ceil((finalStats(api().characters[mestre]).hp * 150) / 100);
  assert.equal(fioEntry(mestre)?.meta.rank, "EX");
  assert.equal(fioEntry(mestre)?.meta.puppetMaxHp, exMax);
  assert.equal(puppetHp(mestre), exMax);
  assert.match(logText(), /Nova Marionete criada \(rank EX · HP \d+\)/);

  // Danificada: trocar o rank não cura nem muda o HP.
  const masterBefore = api().characters[mestre].current.hp;
  untilMasterHpDrops(mestre, masterBefore);
  const partial = puppetHp(mestre);
  assert.ok(partial < exMax);
  api().recreateMarionete(mestre, "LR");
  assert.equal(fioEntry(mestre)?.meta.rank, "EX");
  assert.equal(puppetHp(mestre), partial);
});

test("Sombraneco: imobiliza o inimigo escolhido por 1 turno, ação livre, 1 uso (loja, PvE)", () => {
  fresh();
  const mestre = addMestre();
  const enemy = addEnemy("Inimigo");
  api().startCombat();

  untilPuppetLost(mestre);
  advanceTo(mestre);
  api().selectFighter("defender", enemy);
  api().useSombraneco(mestre, enemy);

  // Ação livre: ainda é a vez do Mestre depois de usar.
  assert.equal(api().attackerId, mestre);
  const effects = api().combatStatusEffects.filter(
    (e) => e.targetId === enemy && e.id === "immobilize" && e.stacks > 0,
  );
  assert.equal(effects.length, 1);
  assert.equal(effects[0].duration, 1);
  assert.equal(classMarioneteSombranecoReady(api().combatPassiveState, mestre), false);
  assert.match(logText(), /Marionete Sombraneco — Inimigo imobilizado por 1 turno/);

  // Segundo uso: sem Sombraneco pronta, nada muda.
  api().useSombraneco(mestre, enemy);
  assert.equal(
    api().combatStatusEffects.filter((e) => e.targetId === enemy && e.id === "immobilize" && e.stacks > 0).length,
    1,
  );
});

test("Sombraneco: sem marionete perdida, não faz nada (loja)", () => {
  fresh();
  const mestre = addMestre();
  const enemy = addEnemy("Inimigo", 200, 1);
  api().startCombat();

  advanceTo(mestre);
  api().useSombraneco(mestre, enemy);
  assert.equal(
    api().combatStatusEffects.some((e) => e.targetId === enemy && e.id === "immobilize"),
    false,
  );
});

test("Sombraneco: alvo com imunidade a debuff não consome a Sombraneco (loja, PvE)", () => {
  fresh();
  const mestre = addMestre();
  const enemy = addEnemy("Inimigo");
  api().startCombat();

  untilPuppetLost(mestre);
  advanceTo(mestre);
  // Limpeza (imunidade a debuffs) no inimigo: a Imobilização é recusada.
  assert.equal(api().applyCombatStatusEffect("clean", enemy, { duration: 2, sourceId: mestre }), true);
  api().useSombraneco(mestre, enemy);
  assert.equal(
    api().combatStatusEffects.some((e) => e.targetId === enemy && e.id === "immobilize" && e.stacks > 0),
    false,
  );
  assert.equal(classMarioneteSombranecoReady(api().combatPassiveState, mestre), true);
  assert.match(logText(), /não entrou em Inimigo/);
});

test("Trava do mestre: jogador não define rank nem cria marionete; o mestre define (loja)", () => {
  fresh();
  const mestre = addMestre();
  addEnemy("Inimigo");
  api().startCombat();

  // Cheia (rank D semeado). Jogador: definir rank é recusado.
  const seededMax = puppetMaxHp(mestre);
  api().setRole("jogador");
  api().recreateMarionete(mestre, "EX");
  assert.equal(fioEntry(mestre)?.meta.rank, "D");
  assert.equal(puppetMaxHp(mestre), seededMax);
  assert.ok(!logText().includes("Nova Marionete criada"));

  // Mestre da mesa: define o rank normalmente (E, pra cair rápido abaixo).
  api().setRole("mestre");
  api().recreateMarionete(mestre, "E");
  assert.equal(fioEntry(mestre)?.meta.rank, "E");
  assert.match(logText(), /Nova Marionete criada \(rank E · HP \d+\)/);

  // Depois de perder a marionete, jogador também não cria outra.
  untilPuppetLost(mestre);
  api().setRole("jogador");
  api().recreateMarionete(mestre, "LR");
  assert.equal(fioEntry(mestre)?.meta.rank, "E");
  assert.ok(!logText().includes("rank LR"));
  api().setRole("mestre");
  api().recreateMarionete(mestre, "LR");
  assert.equal(fioEntry(mestre)?.meta.rank, "LR");
  assert.equal(puppetHp(mestre), fioEntry(mestre)?.meta.puppetMaxHp);
});
