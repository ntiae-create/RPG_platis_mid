/**
 * Testes da LIGAÇÃO do Lanceiro na loja (store.ts) — Domínio da Lança:
 * inimigo entrando ou saindo do alcance da lança arma o +50% do
 * próximo ataque.
 *
 * Decisão do Jota (11/12/2026): o ataque básico é de 2 quadrados — o
 * alcance da lança é 2 casas (Manhattan, como o jogo mede alcance).
 * Leituras documentadas no relatório: quem arma é o movimento do
 * INIMIGO (combatEnemies/boss) a cada moveCombatParticipant; aliado
 * cruzando não arma (o motor não tem times) e o movimento do próprio
 * Lanceiro também não ("se o inimigo entrar ou sair"); erro não
 * consome, só acerto.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Cavaleiro. Dado determinístico: os D20s
 * sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11); no empate, o
 * desempate físico favorece o Lanceiro (ATK alocado > DEF 0 do alvo)
 * → acerto sempre (exceto no teste de erro, com DEF alta no alvo).
 * As posições são colocadas direto no estado (setState) para o cenário
 * do grid ser exato; movimento e ataque são os reais da loja.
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

function addLanceiro(name = "Lanceiro"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "lanceiro",
    affinityId: "fisico",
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

function place(positions: Record<string, { x: number; y: number }>): void {
  usePlatis.setState({
    combatPositions: { ...api().combatPositions, ...positions },
  });
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function dominioEntry(lanceiroId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === lanceiroId && e.id === "class:lanceiro:dominio",
  );
}

function setupPvE(enemyPos = { x: 8, y: 5 }) {
  fresh();
  const lanceiro = addLanceiro();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(lanceiro);
  place({ [lanceiro]: { x: 5, y: 5 }, [enemy]: enemyPos });
  return { lanceiro, enemy };
}

test("PvE: inimigo entra no alcance (3 → 2 casas) → arma e o acerto consome com +50% (loja)", () => {
  // Cenário sem armar: inimigo já dentro do alcance, sem movimento.
  const sem = setupPvE({ x: 7, y: 5 });
  const hpSemAntes = api().combatEnemies[sem.enemy].current.hp;
  api().selectFighter("defender", sem.enemy);
  api().rollCombat("physical");
  const danoSem = hpSemAntes - api().combatEnemies[sem.enemy].current.hp;
  assert.ok(danoSem > 0, "acerto sem Domínio causa dano");

  // Mesmo cenário, mas o inimigo entra no alcance antes do ataque.
  const com = setupPvE({ x: 8, y: 5 });
  api().moveCombatParticipant(com.enemy, 7, 5);
  assert.equal(dominioEntry(com.lanceiro)?.meta?.armed, true, "entrar no alcance arma o Domínio");
  assert.match(logText(), /Domínio da Lança: inimigo entrou no alcance/);
  const hpComAntes = api().combatEnemies[com.enemy].current.hp;
  api().selectFighter("defender", com.enemy);
  api().rollCombat("physical");
  const danoCom = hpComAntes - api().combatEnemies[com.enemy].current.hp;
  assert.equal(danoCom, Math.round(danoSem * 1.5), `+50% no dano (${danoSem} → ${danoCom})`);
  assert.equal(dominioEntry(com.lanceiro)?.meta?.armed, false, "consumiu no acerto");
});

test("PvE: inimigo sai do alcance (2 → 3 casas) → arma o Domínio (loja)", () => {
  const { lanceiro, enemy } = setupPvE({ x: 7, y: 5 });
  api().moveCombatParticipant(enemy, 8, 5);
  assert.equal(dominioEntry(lanceiro)?.meta?.armed, true);
  assert.match(logText(), /Domínio da Lança: inimigo saiu do alcance/);
});

test("PvE: inimigo move dentro do alcance (1 → 2) → não arma (loja)", () => {
  const { lanceiro, enemy } = setupPvE({ x: 6, y: 5 });
  api().moveCombatParticipant(enemy, 7, 5);
  assert.equal(dominioEntry(lanceiro), undefined);
});

test("PvE: inimigo move fora do alcance (5 → 3) → não arma (loja)", () => {
  const { lanceiro, enemy } = setupPvE({ x: 10, y: 5 });
  api().moveCombatParticipant(enemy, 8, 5);
  assert.equal(dominioEntry(lanceiro), undefined);
});

test("aliado cruzando o alcance não arma (motor sem times) (loja)", () => {
  fresh();
  const lanceiro = addLanceiro();
  const ally = addTarget("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(lanceiro);
  place({
    [lanceiro]: { x: 5, y: 5 },
    [ally]: { x: 8, y: 5 },
    [enemy]: { x: 12, y: 5 },
  });
  api().moveCombatParticipant(ally, 7, 5);
  assert.equal(dominioEntry(lanceiro), undefined, "aliado entrando no alcance não arma");
});

test("movimento do próprio Lanceiro não arma (loja)", () => {
  const { lanceiro, enemy } = setupPvE({ x: 8, y: 5 });
  // Lanceiro avança: o inimigo "entra" no alcance relativo, mas quem
  // se moveu foi o Lanceiro — a descrição diz "se o inimigo entrar".
  api().moveCombatParticipant(lanceiro, 6, 5);
  assert.equal(dominioEntry(lanceiro), undefined);
  assert.deepEqual(api().combatPositions[enemy], { x: 8, y: 5 });
});

test("PvP: Domínio armado pelo inimigo é consumido acertando personagem (loja)", () => {
  fresh();
  const lanceiro = addLanceiro();
  const target = addTarget();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(lanceiro);
  place({
    [lanceiro]: { x: 5, y: 5 },
    [target]: { x: 6, y: 5 },
    [enemy]: { x: 8, y: 5 },
  });
  api().moveCombatParticipant(enemy, 7, 5);
  assert.equal(dominioEntry(lanceiro)?.meta?.armed, true);
  const hpAntes = api().characters[target].current.hp;
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.ok(api().characters[target].current.hp < hpAntes, "acertou o personagem");
  assert.equal(dominioEntry(lanceiro)?.meta?.armed, false, "consumiu no PvP");
  assert.match(logText(), /Domínio da Lança \+50%/);
});

test("erro não consome o Domínio (loja, PvP)", () => {
  fresh();
  const lanceiro = addLanceiro();
  // DEF alta: no empate dos D20s o desempate físico favorece o defensor.
  const target = addTarget("Muralha", 80);
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(lanceiro);
  place({
    [lanceiro]: { x: 5, y: 5 },
    [target]: { x: 6, y: 5 },
    [enemy]: { x: 8, y: 5 },
  });
  api().moveCombatParticipant(enemy, 7, 5);
  assert.equal(dominioEntry(lanceiro)?.meta?.armed, true);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.equal(dominioEntry(lanceiro)?.meta?.armed, true, "continua armado após o erro");
});
