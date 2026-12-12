/**
 * Testes da LIGAÇÃO do Oráculo na loja (store.ts) — Presságio.
 *
 * Cobre: Premonição/Preparação de início intacta; prever como ação do
 * turno (gasta o turno, mesmo padrão do Meditar do Monge); acerto de
 * previsão +1 stack nos 3 tipos (ataque do inimigo no PvE, movimento
 * de personagem, skill de rival no PvP); erro sem stack com a
 * previsão expirando; 3 stacks → próximo ataque do inimigo previsto
 * contra o Oráculo com dano 0 e stacks zerados (PvE, fluxo real de
 * turnos). O corpo e a esquiva nos resolvers ficam em
 * scripts/oraculo.test.mjs.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Monge e do Xamã. Dado determinístico: os
 * D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11); no empate, o
 * desempate físico favorece quem tem ATK alocado alto (o inimigo de
 * ATK 50 acerta o Oráculo; o de ATK 1 erra). Os 5 valores diferentes
 * evitam colisão total nos ids (o `uid` da loja usa Math.random).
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

function addOraculo(name = "Oráculo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "oraculo",
    affinityId: "luz",
  });
  // AGI 20: primeiro na ordem. HP alto: sobrevive aos acertos do
  // inimigo enquanto acumula os stacks.
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi: 20, hp: 300 } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addPersonagem(name: string, agi = 10, skills: Skill[] = []): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi, atk: 20, hp: 300 },
    skills,
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", atk = 1): string {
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

function prepEntry(oraculoId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === oraculoId && e.id === "class:oraculo:prep",
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("Premonição intacta + prever ataque gasta o turno e acerta no PvE (+1 stack)", () => {
  fresh();
  const oraculo = addOraculo();
  const aliado = addPersonagem("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(oraculo);
  // Preparação de início de combate, como sempre foi.
  assert.equal(prepEntry(oraculo)?.active, true);
  assert.equal(prepEntry(oraculo)?.meta.preparacao, true);
  assert.match(logText(), /Preparação \(não é surpreendido\)/);

  api().predictOraculo(oraculo, enemy, "ataque");
  // Gastou a ação: o turno passou para o aliado, previsão pendente.
  assert.equal(api().attackerId, aliado);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, enemy);
  assert.match(logText(), /prever a próxima ação|prevê a próxima ação/);

  // Aliado passa; o inimigo ataca no turno dele (automático no PvE)
  // e a previsão resolve como acerto.
  advanceTo(oraculo);
  assert.equal(prepEntry(oraculo)?.stacks, 1);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, undefined);
  assert.match(logText(), /acertou a previsão — \+1 stack \(1\/3\)/);
});

test("prever movimento e o inimigo atacar: erro, sem stack, previsão expira (PvE)", () => {
  fresh();
  const oraculo = addOraculo();
  addPersonagem("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(oraculo);

  api().predictOraculo(oraculo, enemy, "movimento");
  advanceTo(oraculo);
  assert.equal(prepEntry(oraculo)?.stacks ?? 0, 0);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, undefined);
  assert.match(logText(), /errou a previsão \(previu movimento, ele fez ataque\)/);
});

test("prever movimento de personagem acerta quando ele move o token", () => {
  fresh();
  const oraculo = addOraculo();
  const aliado = addPersonagem("Aliado");
  api().startCombat();
  advanceTo(oraculo);

  api().predictOraculo(oraculo, aliado, "movimento");
  assert.equal(api().attackerId, aliado);
  const pos = api().combatPositions[aliado];
  assert.ok(pos, "aliado precisa estar no grid");
  api().moveCombatParticipant(aliado, pos.x + 1, pos.y);
  if (api().combatPositions[aliado]?.x === pos.x) {
    api().moveCombatParticipant(aliado, pos.x - 1, pos.y);
  }
  assert.equal(prepEntry(oraculo)?.stacks, 1);
  assert.match(logText(), /acertou a previsão/);
});

test("prever skill do rival acerta no PvP; prever ataque e ele usar skill erra", () => {
  const skill: Skill = {
    id: "golpe-teste",
    slot: 0,
    name: "Golpe Teste",
    affinity: "fisico",
    description: "skill de teste",
    type: "ataque",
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

  fresh();
  const oraculo = addOraculo();
  const rival = addPersonagem("Rival", 10, [skill]);
  api().startCombat();
  advanceTo(oraculo);
  api().predictOraculo(oraculo, rival, "skill");
  assert.equal(api().attackerId, rival);
  api().selectFighter("defender", oraculo);
  api().rollCombat("physical", "golpe-teste");
  assert.equal(prepEntry(oraculo)?.stacks, 1);
  assert.match(logText(), /acertou a previsão/);

  fresh();
  const oraculo2 = addOraculo();
  const rival2 = addPersonagem("Rival", 10, [skill]);
  api().startCombat();
  advanceTo(oraculo2);
  api().predictOraculo(oraculo2, rival2, "ataque");
  api().selectFighter("defender", oraculo2);
  api().rollCombat("physical", "golpe-teste");
  assert.equal(prepEntry(oraculo2)?.stacks ?? 0, 0);
  assert.match(logText(), /errou a previsão \(previu ataque, ele fez skill\)/);
});

test("3 stacks: próximo ataque do inimigo previsto contra o Oráculo é dano 0 e zera (PvE)", () => {
  fresh();
  const oraculo = addOraculo();
  addPersonagem("Aliado");
  // ATK 50: no empate de D20 o desempate favorece o inimigo — ele
  // acerta o Oráculo (primeiro personagem) toda rodada até a esquiva.
  const enemy = addEnemy("Eco Oco", 50);
  api().startCombat();
  advanceTo(oraculo);

  for (let round = 1; round <= 3; round++) {
    const hpBefore = api().characters[oraculo].current.hp;
    api().predictOraculo(oraculo, enemy, "ataque");
    advanceTo(oraculo);
    assert.equal(prepEntry(oraculo)?.stacks, round, `rodada ${round}`);
    assert.ok(
      api().characters[oraculo].current.hp < hpBefore,
      `rodada ${round}: inimigo ainda acerta (esquiva só depois dos 3)`,
    );
  }
  assert.equal(prepEntry(oraculo)?.meta.dodgeTargetId, enemy);

  // Rodada seguinte: o Oráculo só passa a vez; o ataque do inimigo
  // previsto é evitado automaticamente.
  const hpBefore = api().characters[oraculo].current.hp;
  advanceTo(oraculo);
  api().nextTurn();
  advanceTo(oraculo);
  assert.equal(api().characters[oraculo].current.hp, hpBefore);
  assert.equal(prepEntry(oraculo)?.stacks, 0);
  assert.equal(prepEntry(oraculo)?.meta.dodgeTargetId, undefined);
  assert.match(logText(), /evita automaticamente \(dano 0\)/);
});

test("prever fora da vez, congelado ou contra si mesmo não arma nem gasta o turno", () => {
  fresh();
  const oraculo = addOraculo();
  const aliado = addPersonagem("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(oraculo);

  // Contra si mesmo: nada acontece, continua a vez do Oráculo.
  api().predictOraculo(oraculo, oraculo, "ataque");
  assert.equal(api().attackerId, oraculo);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, undefined);

  // Congelado: não prevê.
  api().applyCombatStatusEffect("freeze", oraculo, { duration: 1, sourceId: enemy });
  api().predictOraculo(oraculo, enemy, "ataque");
  assert.equal(api().attackerId, oraculo);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, undefined);
  api().removeCombatStatusEffect("freeze", oraculo);

  // Fora da vez: passa para o aliado e tenta prever.
  api().nextTurn();
  assert.equal(api().attackerId, aliado);
  api().predictOraculo(oraculo, enemy, "ataque");
  assert.equal(api().attackerId, aliado);
  assert.equal(prepEntry(oraculo)?.meta.predictTargetId, undefined);
});
