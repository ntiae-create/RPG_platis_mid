/**
 * Testes da LIGAÇÃO do Domador na loja (store.ts) — Laço Bestial
 * (11/12/2026, proposta nº 10 da Parte 2).
 *
 * Decisões registradas na proposta — o Jota ainda não respondeu:
 * - A criatura vinculada é um aliado na arena e RECEBE de verdade 20%
 *   do dano sofrido pelo Domador (ele fica com 80% — mesmo padrão do
 *   Paladino: dano aplicado na criatura + devolução da parcela ao
 *   Domador). Antes era só log.
 * - "Próximos" para o +2 AGI = até 3 casas (Manhattan) da criatura
 *   (coberto no resolver, scripts/domador.test.mjs).
 * - Criatura derrotada (pelo golpe ou pela parcela do Laço) → Fúria
 *   de Domador por 3 turnos (+3 ATK/+3 AGI) e o vínculo termina.
 *
 * O inimigo ataca sozinho o primeiro sobrevivente ADICIONADO (ordem de
 * inserção em Object.values) — a ordem de adição decide quem ele mira:
 * Domador primeiro = mira o Domador (teste do compartilhamento);
 * criatura primeiro = mira a criatura (teste da Fúria pelo golpe).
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

function addCreature(name = "Criatura"): string {
  const ch = createCharacter({
    name,
    gender: "feminino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 300, agi: 10 },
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

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

/** Avança turnos até o HP do alvo cair (o inimigo age sozinho no nextTurn). */
function untilHpDrops(id: string, before: number): void {
  let guard = 0;
  while (api().characters[id].current.hp >= before && guard++ < 10) api().nextTurn();
  assert.ok(api().characters[id].current.hp < before, "o HP precisava cair");
}

test("Laço: a criatura recebe de verdade 20% do dano do Domador (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  const creature = addCreature();
  const enemy = addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, creature);
  assert.equal(lacoEntry(domador)?.meta.creatureId, creature);

  const domBefore = api().characters[domador].current.hp;
  const creatureBefore = api().characters[creature].current.hp;
  untilHpDrops(domador, domBefore);

  const domLoss = domBefore - api().characters[domador].current.hp;
  const creatureLoss = creatureBefore - api().characters[creature].current.hp;
  const dealt = domLoss + creatureLoss;
  assert.ok(creatureLoss > 0, "a criatura precisava receber a parcela");
  assert.equal(creatureLoss, Math.floor(dealt * 0.2), "parcela = 20% do dano sofrido");
  assert.match(logText(), /Laço Bestial — Criatura assume \d+ de dano/);
  void enemy;
});

test("Laço: sem vínculo, a criatura não recebe nada (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  const creature = addCreature();
  addEnemy();
  api().startCombat();

  const domBefore = api().characters[domador].current.hp;
  const creatureBefore = api().characters[creature].current.hp;
  untilHpDrops(domador, domBefore);

  assert.equal(api().characters[creature].current.hp, creatureBefore);
  assert.ok(!logText().includes("Laço Bestial"));
});

test("Fúria: criatura derrotada pelo golpe ativa a Fúria e encerra o vínculo (loja, PvE)", () => {
  fresh();
  // Criatura adicionada PRIMEIRO: o inimigo mira nela (primeiro sobrevivente).
  const creature = addCreature();
  const domador = addDomador();
  addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, creature);
  // Criatura frágil para cair num golpe só.
  const c = api().characters[creature];
  api().patchCharacter(creature, { current: { ...c.current, hp: 5 } });

  untilHpDrops(creature, 5);
  assert.equal(api().characters[creature].current.hp, 0);

  const e = lacoEntry(domador);
  assert.equal(e?.meta?.fury, true);
  assert.equal(e?.meta?.creatureId, undefined);
  assert.equal(e?.active, true);
  assert.ok((e?.turnsRemaining ?? 0) >= 2 && (e?.turnsRemaining ?? 99) <= 3);
  assert.match(logText(), /Fúria de Domador/);
});

test("Fúria: criatura derrotada pela parcela do Laço ativa a Fúria (loja, PvE)", () => {
  fresh();
  const domador = addDomador();
  const creature = addCreature();
  addEnemy();
  api().startCombat();
  api().setDomadorBond(domador, creature);
  const c = api().characters[creature];
  api().patchCharacter(creature, { current: { ...c.current, hp: 5 } });

  const domBefore = api().characters[domador].current.hp;
  untilHpDrops(domador, domBefore);

  // A parcela (20% de ~26-28 de dano) derruba a criatura de 5 HP.
  assert.equal(api().characters[creature].current.hp, 0);
  const e = lacoEntry(domador);
  assert.equal(e?.meta?.fury, true);
  assert.equal(e?.meta?.creatureId, undefined);
  assert.match(logText(), /Fúria de Domador/);
});
