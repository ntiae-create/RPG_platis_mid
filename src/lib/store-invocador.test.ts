/**
 * Testes da LIGAÇÃO do Invocador na loja (store.ts) — Vínculo de
 * Invocação + ALEISTER (12/12/2026).
 *
 * Cobre: invocar gasta a ação do turno e 10 MP; a criatura entra na
 * arena como personagem aliado, na ordem logo depois do Invocador, e
 * age em seguida (controlada por quem controla ele); diferente da
 * anterior +1 stack, mesma não; limite de 1 ativa (nova substitui a
 * atual, que some); 5 stacks + nível 20 liberam o ALEISTER com o
 * dobro dos atributos básicos (consome os stacks), sem nível 20 não
 * libera; sem MP/criatura inválida não gasta turno nem MP; invocação
 * derrotada some e libera a vaga sem apagar stacks/anterior; PvP e
 * PvE; fim do combate limpa as invocações. O corpo fica em
 * scripts/invocador.test.mjs.
 *
 * Decisões da implementação (documentadas em invocador.md): custo
 * 10 MP inclusive ALEISTER; 4 criaturas com percentuais dos
 * atributos do Invocador; 1 ativa com substituição; ALEISTER
 * consome os 5 stacks e HP/MP/EST/SAN a 100%.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Necromante. Dado determinístico igual
 * ao dele (D20 sempre ~11; empate resolvido por ATK > DEF).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import {
  classInvocadorStacks,
  classInvocadorLast,
  classInvocadorSummons,
  classNecromanteCorpses,
} from "./passives/index.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function addChar(
  name: string,
  classId: string,
  allocated: Record<string, number> = {},
  level = 1,
): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId, affinityId: "magico",
  });
  api().addCharacter({
    ...ch,
    level,
    allocated: { ...ch.allocated, agi: 10, atk: 20, hp: 300, mp: 200, ...allocated },
  });
  const t = api().characters[ch.id];
  const stats = finalStats(t);
  api().patchCharacter(ch.id, {
    current: { hp: stats.hp, mp: stats.mp, est: stats.est, san: stats.san },
  });
  return ch.id;
}

const addInvocador = (level = 20) =>
  addChar("Invocador", "invocador", { agi: 30, atk: 40, atkMgc: 60, int: 50 }, level);

function addEnemy(name: string, currentHp = 500, stats: Record<string, number> = {}): string {
  const full = {
    hp: 500, mp: 40, est: 20, san: 50, atk: 40, atkMgc: 20, def: 0, res: 6, agi: 1, int: 12,
    ...stats,
  };
  api().addCombatEnemy({
    name, kind: "monster", level: 3,
    stats: full,
    current: { hp: currentHp, mp: full.mp, est: full.est, san: full.san },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function setTurn(id: string): void {
  const idx = api().combatOrder.indexOf(id);
  assert.ok(idx >= 0, "ator está na ordem de combate");
  usePlatis.setState({ attackerId: id, combatTurnIndex: idx, pendingCounter: null });
}

function attack(attackerId: string, defenderId: string): void {
  setTurn(attackerId);
  api().selectFighter("defender", defenderId);
  api().rollCombat("physical");
}

function summon(inv: string, creatureId: string): boolean {
  setTurn(inv);
  return api().summonInvocadorCreature(inv, creatureId);
}

const stacks = (id: string) => classInvocadorStacks(api().combatPassiveState, id);
const last = (id: string) => classInvocadorLast(api().combatPassiveState, id);
const summons = (id: string) => classInvocadorSummons(api().combatPassiveState, id);
const mp = (id: string) => api().characters[id].current.mp;
const logText = () => api().combatLog.map((l) => l.text).join("\n");

test("PvE: invocar gasta ação e 10 MP, criatura entra e age depois do Invocador", () => {
  fresh();
  const inv = addInvocador();
  const alvo = addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();
  const ownerStats = finalStats(api().characters[inv]);
  const mpAntes = mp(inv);

  assert.equal(summon(inv, "lobo-espectral"), true);
  assert.equal(mp(inv), mpAntes - 10, "custou 10 MP");
  assert.equal(stacks(inv), 1, "primeira invocação = +1 stack");
  assert.equal(last(inv), "lobo-espectral");
  assert.equal(summons(inv).length, 1);

  const summonId = summons(inv)[0].summonId;
  const criatura = api().characters[summonId];
  assert.ok(criatura, "criatura é personagem na arena");
  assert.equal(criatura.name, "Lobo Espectral");
  assert.equal(finalStats(criatura).atk, Math.floor(ownerStats.atk * 0.75), "ATK = 75% do Invocador");
  assert.equal(finalStats(criatura).agi, ownerStats.agi, "AGI = 100% do Invocador");
  assert.equal(finalStats(criatura).hp, Math.floor(ownerStats.hp * 0.5), "HP = 50% do Invocador");
  assert.equal(criatura.current.hp, finalStats(criatura).hp, "entra com HP cheio");
  assert.ok(api().combatParticipants.includes(summonId));
  assert.ok(api().combatPositions[summonId], "tem casa no grid");
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(inv) + 1], summonId, "logo depois do Invocador na ordem");
  assert.equal(api().attackerId, summonId, "invocar gastou o turno e a criatura age em seguida");
  assert.match(logText(), /gasta 10 MP e invoca Lobo Espectral/);

  // Criatura age controlada pelo Invocador: ataque básico pelo painel.
  const hpAntes = api().combatEnemies[alvo].current.hp;
  api().selectFighter("defender", alvo);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[alvo].current.hp < hpAntes, "criatura causou dano no inimigo");
});

test("PvE: mesma criatura não dá stack, diferente dá; limite de 1 ativa (substitui)", () => {
  fresh();
  const inv = addInvocador();
  addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();
  const mpAntes = mp(inv);

  assert.equal(summon(inv, "lobo-espectral"), true);
  const primeiro = summons(inv)[0].summonId;
  assert.equal(stacks(inv), 1);

  assert.equal(summon(inv, "lobo-espectral"), true, "reinvocar a mesma é permitido");
  assert.equal(stacks(inv), 1, "mesma criatura da anterior: sem stack");
  assert.equal(summons(inv).length, 1, "continua 1 ativa");
  assert.equal(api().characters[primeiro], undefined, "a anterior se desfez (substituída)");
  assert.ok(!api().combatParticipants.includes(primeiro));
  const segundo = summons(inv)[0].summonId;
  assert.notEqual(segundo, primeiro);

  assert.equal(summon(inv, "golem-de-pedra"), true);
  assert.equal(stacks(inv), 2, "diferente da anterior: +1 stack");
  assert.equal(summons(inv).length, 1, "limite de 1 invocação ativa");
  assert.equal(api().characters[segundo], undefined, "Lobo substituído pelo Golem");
  assert.equal(api().characters[summons(inv)[0].summonId].name, "Golem de Pedra");
  assert.equal(mp(inv), mpAntes - 30, "3 invocações × 10 MP");
  assert.match(logText(), /se desfez \(substituído\)/);
});

test("PvE: sem MP, criatura inválida ou ALEISTER travado não gasta turno nem MP", () => {
  fresh();
  const inv = addInvocador();
  addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();

  setTurn(inv);
  assert.equal(api().summonInvocadorCreature(inv, "dragao-inventado"), false);
  assert.equal(api().attackerId, inv, "não gastou o turno");
  assert.equal(stacks(inv), 0);

  assert.equal(api().summonInvocadorCreature(inv, "aleister"), false, "sem 5 stacks não libera");
  assert.match(logText(), /ALEISTER: exige 5 stacks/);
  assert.equal(api().attackerId, inv);

  const mpAntes = mp(inv);
  api().patchCharacter(inv, { current: { ...api().characters[inv].current, mp: 5 } });
  setTurn(inv);
  assert.equal(api().summonInvocadorCreature(inv, "lobo-espectral"), false);
  assert.equal(mp(inv), 5, "não gastou MP");
  assert.equal(api().attackerId, inv, "não gastou o turno");
  assert.equal(summons(inv).length, 0);
  assert.match(logText(), /precisa de 10 MP para invocar \(tem 5\)/);
  assert.ok(mpAntes > 10);
});

test("PvE: 5 stacks + nível 20 liberam ALEISTER com dobro dos básicos, consumindo os stacks", () => {
  fresh();
  const inv = addInvocador(20);
  const alvo = addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();
  const ownerStats = finalStats(api().characters[inv]);
  const mpAntes = mp(inv);

  for (const id of ["lobo-espectral", "golem-de-pedra", "espirito-arcano", "guardiao-alado", "lobo-espectral"]) {
    assert.equal(summon(inv, id), true);
  }
  assert.equal(stacks(inv), 5);
  assert.match(logText(), /ALEISTER desbloqueado/);

  assert.equal(summon(inv, "aleister"), true);
  assert.equal(stacks(inv), 0, "consumiu os 5 stacks");
  assert.equal(last(inv), "aleister");
  assert.equal(mp(inv), mpAntes - 60, "6 invocações × 10 MP (ALEISTER também custa 10)");
  assert.equal(summons(inv).length, 1, "ALEISTER substitui a criatura ativa");

  const aleisterId = summons(inv)[0].summonId;
  const aleister = api().characters[aleisterId];
  assert.equal(aleister.name, "ALEISTER");
  const stats = finalStats(aleister);
  assert.equal(stats.atk, ownerStats.atk * 2, "ATK dobrado");
  assert.equal(stats.atkMgc, ownerStats.atkMgc * 2, "ATK MGC dobrado");
  assert.equal(stats.agi, ownerStats.agi * 2, "AGI dobrada");
  assert.equal(stats.def, ownerStats.def * 2, "DEF dobrada");
  assert.equal(stats.res, ownerStats.res * 2, "RES dobrada");
  assert.equal(stats.int, ownerStats.int * 2, "INT dobrado");
  assert.equal(stats.hp, ownerStats.hp, "HP a 100% (descrição só dobra os básicos)");
  assert.equal(aleister.current.hp, ownerStats.hp);
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(inv) + 1], aleisterId, "logo depois do Invocador");
  assert.equal(api().attackerId, aleisterId, "ALEISTER age em seguida");
  assert.match(logText(), /invoca ALEISTER, AQUELE QUE INVOKA/);

  const hpAntes = api().combatEnemies[alvo].current.hp;
  api().selectFighter("defender", alvo);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[alvo].current.hp < hpAntes, "ALEISTER causou dano");

  // Novo ciclo: criatura comum é diferente do ALEISTER e já dá stack.
  assert.equal(summon(inv, "lobo-espectral"), true);
  assert.equal(stacks(inv), 1);
});

test("PvE: 5 stacks sem nível 20 não liberam o ALEISTER", () => {
  fresh();
  const inv = addInvocador(19);
  addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();

  for (const id of ["lobo-espectral", "golem-de-pedra", "espirito-arcano", "guardiao-alado", "lobo-espectral"]) {
    assert.equal(summon(inv, id), true);
  }
  assert.equal(stacks(inv), 5);
  const ativa = summons(inv)[0].summonId;
  const mpAntes = mp(inv);

  setTurn(inv);
  assert.equal(api().summonInvocadorCreature(inv, "aleister"), false, "nível 19 não libera");
  assert.equal(stacks(inv), 5, "não consumiu stacks");
  assert.equal(mp(inv), mpAntes, "não gastou MP");
  assert.equal(api().attackerId, inv, "não gastou o turno");
  assert.equal(summons(inv)[0].summonId, ativa, "criatura ativa continua em campo");
  assert.match(logText(), /ALEISTER: exige nível 20/);
});

test("PvE: invocação derrotada some, libera a vaga e mantém stacks/anterior", () => {
  fresh();
  const inv = addInvocador();
  const algoz = addEnemy("Algoz", 900, { atk: 500 });
  api().startCombat();

  assert.equal(summon(inv, "lobo-espectral"), true);
  const summonId = summons(inv)[0].summonId;
  attack(algoz, summonId);
  assert.equal(api().characters[summonId], undefined, "invocação caída some dos personagens");
  assert.equal(api().npcs[summonId], undefined);
  assert.ok(!api().combatParticipants.includes(summonId));
  assert.equal(summons(inv).length, 0, "vaga liberada");
  assert.equal(stacks(inv), 1, "stacks ficam");
  assert.equal(last(inv), "lobo-espectral", "anterior fica");
  assert.ok(!classNecromanteCorpses(api().combatPassiveState).some((c) => c.id === summonId),
    "não vira cadáver revivível");
  assert.match(logText(), /se desfez \(invocação de Invocador\) — vaga de invocação liberada/);

  // Reinvocar a mesma não dá stack (anterior preservada); diferente dá.
  assert.equal(summon(inv, "lobo-espectral"), true);
  assert.equal(stacks(inv), 1);
  assert.equal(summon(inv, "golem-de-pedra"), true);
  assert.equal(stacks(inv), 2);
});

test("PvP: criatura ataca rival personagem e o rival pode derrubá-la", () => {
  fresh();
  const inv = addInvocador();
  const rival = addChar("Rival", "guerreiro", { agi: 12, atk: 500 });
  // Inimigo em campo mantém o combate vivo (PvP puro encerra na
  // primeira queda — limite pré-existente, mesmo do Necromante).
  addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();

  assert.equal(summon(inv, "lobo-espectral"), true);
  const summonId = summons(inv)[0].summonId;
  assert.equal(api().attackerId, summonId);
  const hpAntes = api().characters[rival].current.hp;
  api().selectFighter("defender", rival);
  api().rollCombat("physical");
  assert.ok(api().characters[rival].current.hp < hpAntes, "criatura causou dano no rival");

  attack(rival, summonId);
  assert.equal(api().characters[summonId], undefined, "rival derrubou a invocação e ela sumiu");
  assert.equal(summons(inv).length, 0);
  assert.equal(stacks(inv), 1, "stacks ficam");
});

test("fim do combate limpa as invocações (endCombat e vitória)", () => {
  fresh();
  const inv = addInvocador();
  addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();
  assert.equal(summon(inv, "guardiao-alado"), true);
  const summonId = summons(inv)[0].summonId;
  assert.ok(api().characters[summonId]);

  api().endCombat();
  assert.equal(api().characters[summonId], undefined, "invocação some no endCombat");
  assert.equal(api().npcs[summonId], undefined, "não vaza para a lista de NPCs");
  assert.ok(!api().combatNpcIds.includes(summonId));

  // Vitória: último inimigo cai com invocação em campo.
  fresh();
  const inv2 = addInvocador();
  const ultimo = addEnemy("Último", 5);
  api().startCombat();
  assert.equal(summon(inv2, "lobo-espectral"), true);
  const summon2 = summons(inv2)[0].summonId;
  attack(inv2, ultimo);
  assert.equal(api().combatActive, false, "combate encerrado na vitória");
  assert.equal(api().characters[summon2], undefined, "invocação some na vitória");
  assert.equal(api().npcs[summon2], undefined);
});
