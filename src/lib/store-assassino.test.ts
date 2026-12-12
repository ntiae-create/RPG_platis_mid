/**
 * Testes da LIGAÇÃO do Assassino na loja (store.ts) — Ponto Fraco
 * (11/12/2026, proposta nº 9 da Parte 2).
 *
 * Decisões registradas na proposta — o Jota ainda não respondeu:
 * - "Costas" = o atacante ocupa a casa oposta à direção que o defensor
 *   olhou por último (último movimento ou ataque dele). A loja grava a
 *   direção no movimento (moveCombatParticipant) e no ataque
 *   (rollCombat, virado para o alvo). Sem direção gravada, sem bônus.
 * - Furtividade não existe no jogo hoje: só o backstab aplica (o
 *   caminho fromStealth fica ligado na loja via classAssassinIsStealth).
 *
 * Cobre: mover grava a direção (personagem e inimigo); atacar de trás
 * no PvE aplica +25% com linha no log visível; atacar de frente não
 * aplica; atacar grava a direção do atacante para o alvo; sem direção
 * gravada no defensor, sem bônus.
 *
 * Roda com `node --test` no ambiente isolado, mesmo padrão dos testes
 * do Dançarino e do Ronin. Dado determinístico: os D20s sempre dão 11
 * (0,50–0,54 → 1+floor(r*20) = 11); no empate, o desempate físico
 * favorece o Assassino (ATK alocado > DEF 0 do inimigo) → acerto.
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

function addAssassin(name = "Assassino"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "assassino",
    affinityId: "trevas",
  });
  // HP alto (sobrevive às caminhadas do inimigo) e ATK 8 alocado (vence o
  // desempate físico com os D20s fixos em 11 → acerta sempre).
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 300, agi: 20, atk: 8 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

/**
 * Aliado neutro: com só 2 participantes no PvE o turno do inimigo
 * avança sozinho dentro do nextTurn (mesmo limite documentado no
 * Monge) e advanceTo nunca "para" no inimigo. O aliado segura o turno.
 */
function addAlly(name = "Aliado"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 300, agi: 5 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco"): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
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

function facingEntry(id: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === id && e.id === "class:assassino:direcao",
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

/**
 * O inimigo caminha para a esquerda (direção −x) até parar em x=4, na
 * mesma linha do Assassino (y=2). Volta com o Assassino na vez dele.
 *
 * O turno do inimigo executa sozinho dentro do nextTurn (nunca dá para
 * "parar" nele com advanceTo), então o mestre move o token direto e
 * cicla turnos para o orçamento de movimento dele recarregar (o reset
 * acontece no início do turno do próprio inimigo). Os ataques
 * automáticos dele são inofensivos (ATK 1 contra HP alto).
 */
function walkEnemyTo(id: string, enemyId: string): void {
  let guard = 0;
  while ((api().combatPositions[enemyId]?.x ?? 99) > 4 && guard++ < 15) {
    const pos = api().combatPositions[enemyId];
    assert.ok(pos);
    const budget = api().combatMovement[enemyId] ?? 5;
    if (budget >= 1) {
      const step = Math.min(budget, pos.x - 4);
      api().moveCombatParticipant(enemyId, pos.x - step, pos.y);
    }
    if ((api().combatPositions[enemyId]?.x ?? 99) > 4) api().nextTurn();
  }
  assert.equal(api().combatPositions[enemyId]?.x, 4);
  advanceTo(id);
}

test("mover na arena grava a direção do personagem e do inimigo (loja)", () => {
  fresh();
  const assassin = addAssassin();
  addAlly();
  const enemy = addEnemy();
  api().startCombat();
  assert.equal(facingEntry(assassin), undefined);
  assert.equal(facingEntry(enemy), undefined);

  // Assassino anda 1 casa para a direita: direção +x gravada.
  advanceTo(assassin);
  const apos = api().combatPositions[assassin];
  assert.ok(apos);
  api().moveCombatParticipant(assassin, apos.x + 1, apos.y);
  assert.deepEqual(
    { dx: facingEntry(assassin)?.meta.dx, dy: facingEntry(assassin)?.meta.dy },
    { dx: 1, dy: 0 },
  );

  // Inimigo anda para a esquerda: direção −x gravada para ele também.
  // (O mestre move o token direto — o turno do inimigo executa sozinho
  // no nextTurn e nunca "para" nele; o orçamento inicial é 5.)
  const epos = api().combatPositions[enemy];
  assert.ok(epos);
  api().moveCombatParticipant(enemy, epos.x - 1, epos.y);
  assert.deepEqual(
    { dx: facingEntry(enemy)?.meta.dx, dy: facingEntry(enemy)?.meta.dy },
    { dx: -1, dy: 0 },
  );
});

test("atacar pelas costas no PvE → Ponto Fraco +25% no log visível (loja)", () => {
  fresh();
  const assassin = addAssassin();
  addAlly();
  const enemy = addEnemy();
  api().startCombat();
  walkEnemyTo(assassin, enemy);

  const epos = api().combatPositions[enemy];
  const apos = api().combatPositions[assassin];
  assert.ok(epos && apos);
  assert.equal(epos.x, 4);
  // O inimigo olha para −x (caminhou para a esquerda): as costas dele
  // são a casa x+1. O Assassino se posiciona exatamente lá.
  api().moveCombatParticipant(assassin, epos.x + 1, epos.y);

  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.match(logText(), /Ponto Fraco \+25% \(pelas costas\)/);
});

test("atacar de frente no PvE → sem Ponto Fraco (loja)", () => {
  fresh();
  const assassin = addAssassin();
  addAlly();
  const enemy = addEnemy();
  api().startCombat();
  walkEnemyTo(assassin, enemy);

  const epos = api().combatPositions[enemy];
  const apos = api().combatPositions[assassin];
  assert.ok(epos && apos);
  // O Assassino fica na frente do inimigo (casa x−1, para onde ele olha)
  // — no caminho, sem usar o movimento da vez para ir às costas.
  api().moveCombatParticipant(assassin, epos.x - 1, epos.y);

  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.ok(!logText().includes("Ponto Fraco"), "de frente não há Ponto Fraco");
});

test("atacar grava a direção do atacante virado para o alvo (loja, PvE)", () => {
  fresh();
  const assassin = addAssassin();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(assassin);
  assert.equal(facingEntry(assassin), undefined);

  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  // O inimigo está à direita do Assassino: direção +x gravada no ataque.
  assert.deepEqual(
    { dx: facingEntry(assassin)?.meta.dx, dy: facingEntry(assassin)?.meta.dy },
    { dx: 1, dy: 0 },
  );
});

test("defensor sem direção gravada → atacar da casa oposta não dá bônus (loja, PvE)", () => {
  fresh();
  const assassin = addAssassin();
  const enemy = addEnemy();
  api().startCombat();
  // Ninguém se moveu nem atacou: o inimigo não tem direção gravada.
  advanceTo(assassin);
  assert.equal(facingEntry(enemy), undefined);

  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.ok(!logText().includes("Ponto Fraco"), "sem direção gravada não há backstab");
});
