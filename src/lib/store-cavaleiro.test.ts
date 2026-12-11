/**
 * Testes da LIGAÇÃO do Cavaleiro na loja (store.ts) — Investida Montada:
 * empurrão de 1 casa pra longe do Cavaleiro e dano de colisão.
 *
 * Decisões do Jota (11/12/2026): o empurrão é pra longe; OBSTÁCULO NÃO
 * conta como colisão — só outro INIMIGO na casa de destino causa o dano
 * adicional de 20% do ATK do Cavaleiro a ambos. Borda da arena ou aliado
 * atrás só bloqueiam o empurrão, sem dano adicional.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Dançarino e do Druida. Dado determinístico:
 * os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20) = 11); no empate, o
 * desempate físico favorece o Cavaleiro (ATK alocado > DEF 0 do alvo) →
 * acerto sempre (exceto no teste de erro, com DEF alta no alvo).
 * As posições são colocadas direto no estado (setState) para o cenário
 * do grid ser exato; o caminho exercitado é o rollCombat real.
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

function addCavaleiro(name = "Cavaleiro"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "cavaleiro",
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

function investidaEntry(cavaleiroId: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === cavaleiroId && e.id === "class:cavaleiro:investida",
  );
}

function setupPvE() {
  fresh();
  const cavaleiro = addCavaleiro();
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(cavaleiro);
  place({ [cavaleiro]: { x: 5, y: 5 }, [enemy]: { x: 6, y: 5 } });
  return { cavaleiro, enemy };
}

test("PvE: Investida acerta → alvo empurrado 1 casa pra longe (loja)", () => {
  const { cavaleiro, enemy } = setupPvE();
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[enemy], { x: 7, y: 5 });
  assert.match(logText(), /Investida empurra/);
  assert.equal(investidaEntry(cavaleiro)?.meta?.armed, false, "consumiu a Investida");
});

test("PvE: outro inimigo atrás → colisão, ambos sofrem 20% do ATK e alvo não sai do lugar (loja)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  const enemy = addEnemy("Eco Oco");
  const other = addEnemy("Devorador");
  api().startCombat();
  advanceTo(cavaleiro);
  place({
    [cavaleiro]: { x: 5, y: 5 },
    [enemy]: { x: 6, y: 5 },
    [other]: { x: 7, y: 5 },
  });
  const otherHpBefore = api().combatEnemies[other].current.hp;
  const enemyHpBefore = api().combatEnemies[enemy].current.hp;
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[enemy], { x: 6, y: 5 }, "alvo não sai do lugar na colisão");
  const otherLoss = otherHpBefore - api().combatEnemies[other].current.hp;
  assert.ok(otherLoss >= 1, "o inimigo de trás sofreu o dano de colisão");
  const enemyLoss = enemyHpBefore - api().combatEnemies[enemy].current.hp;
  assert.ok(enemyLoss > otherLoss, "alvo sofreu o golpe + a colisão");
  assert.match(logText(), /colide com Devorador; ambos sofrem \d+ de dano \(20% do ATK\)/);
});

test("PvE: borda da arena atrás → não empurra e sem colisão (obstáculo não conta) (loja)", () => {
  const { cavaleiro, enemy } = setupPvE();
  place({ [cavaleiro]: { x: 14, y: 5 }, [enemy]: { x: 15, y: 5 } });
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[enemy], { x: 15, y: 5 });
  assert.match(logText(), /não é empurrado \(borda da arena\)/);
  assert.ok(!logText().includes("colide"), "obstáculo não gera colisão");
});

test("PvE: aliado atrás do alvo → não empurra, aliado intacto, sem colisão (loja)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  const ally = addTarget("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(cavaleiro);
  place({
    [cavaleiro]: { x: 5, y: 5 },
    [enemy]: { x: 6, y: 5 },
    [ally]: { x: 7, y: 5 },
  });
  const allyHpBefore = api().characters[ally].current.hp;
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[enemy], { x: 6, y: 5 });
  assert.equal(api().characters[ally].current.hp, allyHpBefore, "aliado não sofre dano");
  assert.match(logText(), /não é empurrado \(aliado atrás\)/);
  assert.ok(!logText().includes("colide"));
});

test("PvP: Investida acerta → alvo empurrado 1 casa pra longe (loja)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  const target = addTarget();
  api().startCombat();
  advanceTo(cavaleiro);
  place({ [cavaleiro]: { x: 5, y: 5 }, [target]: { x: 6, y: 5 } });
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[target], { x: 7, y: 5 });
  assert.match(logText(), /Investida empurra/);
});

test("PvP: outro personagem atrás → colisão, ambos sofrem o dano adicional (loja)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  const target = addTarget("Alvo");
  const other = addTarget("Outro");
  api().startCombat();
  advanceTo(cavaleiro);
  place({
    [cavaleiro]: { x: 5, y: 5 },
    [target]: { x: 6, y: 5 },
    [other]: { x: 7, y: 5 },
  });
  const otherHpBefore = api().characters[other].current.hp;
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[target], { x: 6, y: 5 });
  assert.ok(api().characters[other].current.hp < otherHpBefore, "o de trás sofreu a colisão");
  assert.match(logText(), /colide com Outro; ambos sofrem/);
});

test("sem Investida armada → acerto não empurra (loja, PvE)", () => {
  const { enemy } = setupPvE();
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[enemy], { x: 6, y: 5 });
  assert.ok(!logText().includes("Investida empurra"));
});

test("erro não consome a Investida nem empurra (loja, PvP)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  // DEF alta: no empate dos D20s o desempate físico favorece o defensor.
  const target = addTarget("Muralha", 80);
  api().startCombat();
  advanceTo(cavaleiro);
  place({ [cavaleiro]: { x: 5, y: 5 }, [target]: { x: 6, y: 5 } });
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", target);
  api().rollCombat("physical");
  assert.deepEqual(api().combatPositions[target], { x: 6, y: 5 });
  assert.equal(investidaEntry(cavaleiro)?.meta?.armed, true, "continua armada após o erro");
});

test("alvo derrotado pelo golpe não é empurrado (loja, PvE)", () => {
  fresh();
  const cavaleiro = addCavaleiro();
  const enemy = addEnemy("Eco Oco", 1);
  api().startCombat();
  advanceTo(cavaleiro);
  place({ [cavaleiro]: { x: 5, y: 5 }, [enemy]: { x: 6, y: 5 } });
  api().armCavaleiroInvestida(cavaleiro);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical");
  assert.equal(api().combatEnemies[enemy].current.hp, 0);
  // A loja remove a posição do inimigo derrotado; o que importa é não
  // ter empurrado (sem linha de empurrão no log).
  assert.notDeepEqual(api().combatPositions[enemy], { x: 7, y: 5 });
  assert.ok(!logText().includes("Investida empurra"));
});
