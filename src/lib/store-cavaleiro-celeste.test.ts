/**
 * Testes da LIGAÇÃO do Cavaleiro Celeste na loja (store.ts) — Descida
 * Celestial.
 *
 * Decisão do Jota (11/12/2026): a Descida NÃO conta como ação — 1x por
 * turno, enquanto aéreo, ataque com +30% de dano e desce ao chão logo
 * depois, sem gastar a ação do turno (o ponteiro de turno não anda e
 * ele ainda age normalmente depois). Erro também pousa e gasta a
 * Descida do turno. Sem re-ascensão prevista: pousou, fica no chão
 * (perde o +2 AGI aéreo e o −30% corpo a corpo); a flag de 1x por
 * turno reseta no início do turno dele (nextTurn).
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Cavaleiro e do Monge. Dado determinístico:
 * os D20s sempre dão 11 (0,50–0,54); no empate, o desempate físico
 * favorece o Celeste (ATK alocado > DEF 0 do alvo) → acerto sempre
 * (exceto no teste de erro, com DEF alta no alvo).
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
  api().resetAll();
  api().setRole("mestre");
}

function addCeleste(name = "Celeste"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "cavaleiro-celeste",
    affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atk: 20 },
  });
  return ch.id;
}

function addTarget(name = "Alvo", def = 0): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, hp: 300, agi: 10, def } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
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

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function arEntry(id: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === id && e.id === "class:celeste:ar",
  );
}

function descidaEntry(id: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === id && e.id === "class:celeste:descida",
  );
}

function setupPvE() {
  fresh();
  const celeste = addCeleste();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(celeste);
  api().selectFighter("defender", enemy);
  return { celeste, enemy };
}

test("PvE: Descida acerta → dano, pousa, e NÃO gasta a ação do turno (loja)", () => {
  const { celeste, enemy } = setupPvE();
  assert.equal(arEntry(celeste)?.meta?.aereo, true, "começa aéreo (Ascensão)");
  const hpBefore = api().combatEnemies[enemy].current.hp;
  const turnIndexBefore = api().combatTurnIndex;
  api().descidaCelestial(celeste);
  assert.ok(api().combatEnemies[enemy].current.hp < hpBefore, "Descida causou dano");
  assert.equal(arEntry(celeste)?.meta?.aereo, false, "pousou no chão");
  assert.equal(descidaEntry(celeste)?.meta?.used, true, "gastou a Descida do turno");
  assert.equal(api().attackerId, celeste, "ação livre: continua sendo a vez dele");
  assert.equal(api().combatTurnIndex, turnIndexBefore, "ponteiro de turno não andou");
  assert.match(logText(), /Descida Celestial/);
  // A ação normal do turno continua disponível depois da Descida.
  const hpAfterDescida = api().combatEnemies[enemy].current.hp;
  api().rollCombat("physical");
  assert.ok(
    api().combatEnemies[enemy].current.hp < hpAfterDescida,
    "ataque normal do turno ainda funciona após a Descida",
  );
});

test("PvE: segunda Descida no mesmo turno é recusada (1x por turno, loja)", () => {
  const { celeste, enemy } = setupPvE();
  api().descidaCelestial(celeste);
  const hpAfter = api().combatEnemies[enemy].current.hp;
  api().descidaCelestial(celeste);
  assert.equal(api().combatEnemies[enemy].current.hp, hpAfter, "sem dano extra");
  assert.match(logText(), /não pode usar a Descida Celestial agora/);
});

test("PvP: Descida acerta o personagem alvo e pousa (loja)", () => {
  fresh();
  const celeste = addCeleste();
  const target = addTarget();
  api().startCombat();
  advanceTo(celeste);
  api().selectFighter("defender", target);
  const hpBefore = api().characters[target].current.hp;
  api().descidaCelestial(celeste);
  assert.ok(api().characters[target].current.hp < hpBefore, "Descida causou dano no PvP");
  assert.equal(arEntry(celeste)?.meta?.aereo, false, "pousou");
  assert.equal(api().attackerId, celeste, "ação livre: continua a vez dele");
});

test("erro na Descida: pousa mesmo assim e gasta a do turno (loja, PvP)", () => {
  fresh();
  const celeste = addCeleste();
  // DEF alta: no empate dos D20s o desempate físico favorece o defensor.
  const target = addTarget("Muralha", 80);
  api().startCombat();
  advanceTo(celeste);
  api().selectFighter("defender", target);
  const hpBefore = api().characters[target].current.hp;
  api().descidaCelestial(celeste);
  assert.equal(api().characters[target].current.hp, hpBefore, "errou: sem dano");
  assert.equal(arEntry(celeste)?.meta?.aereo, false, "pousou mesmo errando");
  assert.equal(descidaEntry(celeste)?.meta?.used, true, "gastou a Descida do turno");
  assert.equal(descidaEntry(celeste)?.meta?.armed, false, "não fica armada");
  assert.match(logText(), /pousa no chão após a Descida/);
});

test("fora da vez dele a Descida não dispara (loja)", () => {
  fresh();
  const celeste = addCeleste();
  const ally = addTarget("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(ally);
  api().selectFighter("defender", enemy);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  api().descidaCelestial(celeste);
  assert.equal(api().combatEnemies[enemy].current.hp, hpBefore, "sem dano fora da vez");
  assert.equal(arEntry(celeste)?.meta?.aereo, true, "continua aéreo");
});

test("flag de 1x por turno reseta no início do próximo turno dele (loja)", () => {
  const { celeste, enemy } = setupPvE();
  api().descidaCelestial(celeste);
  assert.equal(descidaEntry(celeste)?.meta?.used, true);
  // Gira a rodada até voltar a vez dele: o nextTurn reseta a flag.
  api().nextTurn();
  advanceTo(celeste);
  assert.equal(descidaEntry(celeste)?.meta?.used, false, "flag resetada no novo turno");
  // Mas ele continua no chão (sem re-ascensão): Descida continua barrada.
  assert.equal(arEntry(celeste)?.meta?.aereo, false);
  api().selectFighter("defender", enemy);
  api().descidaCelestial(celeste);
  assert.match(logText(), /não pode usar a Descida Celestial agora/);
});
