/**
 * Testes da LIGAÇÃO do Domador na loja (store.ts) — Laço Bestial por
 * rank (12/12/2026).
 *
 * Decisões do Jota (12/12/2026):
 * - A fera tem HP PRÓPRIO por rank, como a marionete: o mestre decide
 *   o rank ao vincular (padrão D) e o HP base é a % do HP máximo do
 *   Domador, sempre arredondando pra cima (ceil). Tabela: E 10%,
 *   D 20%, C 30%, B 40%, A 50%, SR 60%, SSR 80%, UR 90%, LR 100%,
 *   EX 150%.
 * - Os 20% de dano compartilhado saem do HP da fera (parcela
 *   floor(20%) devolvida ao Domador — ele fica com 80%).
 * - Enquanto a fera estiver viva, +2 AGI (sem distância).
 * - HP da fera zerado → Fúria de Domador por 3 turnos (+3 ATK/+3 AGI).
 *   Vincular outra fera só depois que a atual cai (volta cheia no
 *   rank escolhido; descarta uma Fúria ainda ativa).
 *
 * O inimigo ataca sozinho o primeiro sobrevivente ADICIONADO — o
 * Domador é adicionado primeiro para ser o alvo dele.
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão dos testes
 * do Clérigo e do Ronin. D20s determinísticos (11; empate resolvido
 * por ATK > DEF → o inimigo ATK 50 acerta sempre).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function addDomador(name = "Domador"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "domador",
    affinityId: "terra",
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

function addEnemy(name = "Eco Oco", atk = 50): string {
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

function lacoEntry(domadorId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === domadorId && e.id === "class:domador:laco",
  );
}

function beastHp(domadorId: string): number {
  const v = lacoEntry(domadorId)?.meta.beastHp;
  return typeof v === "number" ? v : 0;
}

function beastMaxHp(domadorId: string, pct: number): number {
  return Math.max(1, Math.ceil((finalStats(api().characters[domadorId]).hp * pct) / 100));
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, id);
}

/** Avança turnos até o HP do alvo cair (o inimigo age sozinho no nextTurn). */
function untilHpDrops(id: string, before: number): void {
  let guard = 0;
  while (api().characters[id].current.hp >= before && guard++ < 10) api().nextTurn();
  assert.ok(api().characters[id].current.hp < before, "o HP precisava cair");
}

function healDomador(domadorId: string): void {
  const ch = api().characters[domadorId];
  api().patchCharacter(domadorId, {
    current: { ...ch.current, hp: finalStats(ch).hp },
  });
}

/** Inimigo bate no Domador (curando ele entre golpes) até a Fúria ativar. */
function untilFury(domadorId: string): void {
  let guard = 0;
  while (lacoEntry(domadorId)?.meta?.fury !== true && guard++ < 40) {
    healDomador(domadorId);
    untilHpDrops(domadorId, api().characters[domadorId].current.hp);
  }
  assert.equal(lacoEntry(domadorId)?.meta?.fury, true, "a Fúria precisava ativar");
}

test("Laço: fera rank B nasce com 40% do HP máximo (ceil) e assume 20% do dano (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, "B");
  assert.equal(lacoEntry(domador)?.meta.rank, "B");
  assert.equal(lacoEntry(domador)?.meta.beastMaxHp, beastMaxHp(domador, 40));
  assert.equal(beastHp(domador), beastMaxHp(domador, 40));
  assert.match(logText(), /Laço Bestial — fera rank B vinculada \(HP \d+\)/);

  const domBefore = api().characters[domador].current.hp;
  const beastBefore = beastHp(domador);
  untilHpDrops(domador, domBefore);

  const domLoss = domBefore - api().characters[domador].current.hp;
  const beastLoss = beastBefore - beastHp(domador);
  const dealt = domLoss + beastLoss;
  assert.ok(beastLoss > 0, "a fera precisava assumir a parcela");
  assert.equal(beastLoss, Math.floor(dealt * 0.2), "parcela = 20% do dano sofrido");
  assert.match(logText(), /Laço Bestial — fera rank B assume \d+ de dano \(20% do dano recebido\) · HP da fera \d+\/\d+/);
});

test("Laço: sem rank escolhido, padrão D (20%); sem vínculo, nada é compartilhado (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  addEnemy();
  api().startCombat();

  const domBefore = api().characters[domador].current.hp;
  untilHpDrops(domador, domBefore);
  assert.equal(lacoEntry(domador), undefined);
  assert.ok(!logText().includes("Laço Bestial"));

  api().setDomadorBond(domador);
  assert.equal(lacoEntry(domador)?.meta.rank, "D");
  assert.equal(lacoEntry(domador)?.meta.beastMaxHp, beastMaxHp(domador, 20));
});

test("Laço: compartilhamento também no PvP (personagem atacando o Domador)", () => {
  fresh();
  const domador = addDomador();
  const atacante = addAtacante();
  api().startCombat();
  api().setDomadorBond(domador, "A");

  advanceTo(atacante);
  const domBefore = api().characters[domador].current.hp;
  const beastBefore = beastHp(domador);
  api().selectFighter("defender", domador);
  api().rollCombat("physical");

  const domLoss = domBefore - api().characters[domador].current.hp;
  const beastLoss = beastBefore - beastHp(domador);
  assert.ok(domLoss > 0, "o golpe precisava acertar o Domador");
  assert.ok(beastLoss > 0, "a fera precisava assumir a parcela");
  assert.equal(beastLoss, Math.floor((domLoss + beastLoss) * 0.2));
});

test("Fúria: HP da fera zerado pela parcela ativa a Fúria (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, "E"); // fera frágil: 10% do HP máximo

  untilFury(domador);
  const e = lacoEntry(domador);
  assert.equal(e?.meta?.beastHp, 0);
  assert.equal(e?.active, true);
  assert.ok((e?.turnsRemaining ?? 0) >= 2 && (e?.turnsRemaining ?? 99) <= 3);
  assert.match(logText(), /Fúria de Domador/);
});

test("Nova fera: só depois que a atual cai; volta cheia no rank escolhido e descarta a Fúria (loja)", () => {
  fresh();
  const domador = addDomador();
  addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, "E");

  // Com a fera viva, vincular outra não faz nada (sem curar de graça).
  const domBefore = api().characters[domador].current.hp;
  untilHpDrops(domador, domBefore);
  const partial = beastHp(domador);
  assert.ok(partial < beastMaxHp(domador, 10));
  api().setDomadorBond(domador, "EX");
  assert.equal(beastHp(domador), partial);
  assert.equal(lacoEntry(domador)?.meta.rank, "E");

  // Depois da queda: vincula outra cheia no rank escolhido.
  untilFury(domador);
  api().setDomadorBond(domador, "EX");
  assert.equal(lacoEntry(domador)?.meta.rank, "EX");
  assert.equal(beastHp(domador), beastMaxHp(domador, 150));
  assert.equal(lacoEntry(domador)?.meta.fury, undefined);
  assert.match(logText(), /fera rank EX vinculada/);
});

test("Trava do mestre: jogador não concede a fera nem escolhe rank; o mestre concede (loja)", () => {
  fresh();
  const domador = addDomador();
  addEnemy();
  api().startCombat();

  // Jogador: a ação é recusada — nenhuma fera vinculada, sem log.
  api().setRole("jogador");
  api().setDomadorBond(domador, "EX");
  assert.equal(lacoEntry(domador)?.meta.rank, undefined);
  assert.ok(!logText().includes("fera rank EX vinculada"));

  // Mestre da mesa: concede normalmente, no rank escolhido.
  api().setRole("mestre");
  api().setDomadorBond(domador, "EX");
  assert.equal(lacoEntry(domador)?.meta.rank, "EX");
  assert.equal(beastHp(domador), beastMaxHp(domador, 150));
  assert.match(logText(), /fera rank EX vinculada/);
});
