/**
 * Testes da LIGAÇÃO do Artífice na loja (store.ts) — Mestre das
 * Criações (12/12/2026).
 *
 * Cobre: criar projeto gasta a ação do turno e 10 MP; a entidade
 * entra na arena com as frações exatas (1/3, 2/3, 100%/90% e
 * Engenhoca 175%/100%), na ordem logo depois do Artífice, e age em
 * seguida (controlada por quem controla ele); ordem obrigatória
 * 1→2→3→Engenhoca; projetos coexistem (1 de cada) e a Engenhoca
 * soma; completar os 3 desbloqueia a Engenhoca; fora de ordem, já
 * em campo ou sem MP não gasta turno nem MP; projeto destruído some
 * e pode ser refeito mantendo o progresso; bônus fixos antigos não
 * existem mais (atributos do dono não mudam); PvP e PvE; fim do
 * combate limpa os projetos. O corpo fica em scripts/artifice.test.mjs.
 *
 * Decisões da implementação (documentadas em artifice.md): custo
 * 10 MP inclusive Engenhoca; coexistência com ordem obrigatória;
 * "completado" não se perde ao destruir; EST/SAN na fração do HP/MP.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Invocador. Dado determinístico (D20
 * sempre 11; empate resolvido por ATK > DEF), mas com valores únicos
 * por chamada: o `uid()` do jogo usa Math.random e um ciclo curto
 * de valores fazia os ids das entidades colidirem (teste instável).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import {
  classArtificeCompleted,
  classArtificeProjects,
  classArtificeProjectStats,
  classNecromanteCorpses,
} from "./passives/index.ts";

let di = 0;
// Sempre em [0.5, 0.54): D20 = 11, mas cada chamada é um valor
// distinto (uid sem colisão entre as várias entidades criadas).
Math.random = () => 0.5 + (di++ % 997) * 0.00004;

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

const addArtifice = () =>
  addChar("Artífice", "artifice", { agi: 30, atk: 60, atkMgc: 90, def: 30, res: 60, int: 120 }, 10);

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

function create(art: string, tier: 1 | 2 | 3 | 4): boolean {
  setTurn(art);
  return api().createArtificeProject(art, tier);
}

const completed = (id: string) => classArtificeCompleted(api().combatPassiveState, id);
const projects = (id: string) => classArtificeProjects(api().combatPassiveState, id);
const mp = (id: string) => api().characters[id].current.mp;
const logText = () => api().combatLog.map((l) => l.text).join("\n");

test("PvE: criar gasta ação e 10 MP, Projeto 1 entra com 1/3 e age depois do Artífice", () => {
  fresh();
  const art = addArtifice();
  const alvo = addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();
  const ownerStats = finalStats(api().characters[art]);
  const mpAntes = mp(art);

  assert.equal(create(art, 1), true);
  assert.equal(mp(art), mpAntes - 10, "custou 10 MP");
  assert.deepEqual(completed(art), [1]);
  assert.equal(projects(art).length, 1);

  const projectId = projects(art)[0].projectId;
  const entidade = api().characters[projectId];
  assert.ok(entidade, "projeto é personagem na arena");
  assert.equal(entidade.name, "Projeto 1 de Artífice");
  assert.deepEqual(
    finalStats(entidade),
    classArtificeProjectStats(ownerStats, 1),
    "atributos = fração exata do Projeto 1",
  );
  assert.equal(finalStats(entidade).atk, Math.floor(ownerStats.atk / 3), "ATK = 1/3");
  assert.equal(finalStats(entidade).hp, Math.floor(ownerStats.hp / 3), "HP = 1/3");
  assert.equal(finalStats(entidade).mp, Math.floor(ownerStats.mp / 3), "MP = 1/3");
  assert.equal(entidade.current.hp, finalStats(entidade).hp, "entra com HP cheio");
  assert.ok(api().combatParticipants.includes(projectId));
  assert.ok(api().combatPositions[projectId], "tem casa no grid");
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(art) + 1], projectId, "logo depois do Artífice na ordem");
  assert.equal(api().attackerId, projectId, "criar gastou o turno e o projeto age em seguida");
  assert.match(logText(), /gasta 10 MP e cria o Projeto 1 de Artífice/);

  // Bônus fixos antigos não existem mais: o dono não ganhou atributo.
  assert.deepEqual(finalStats(api().characters[art]), ownerStats, "atributos do Artífice intactos");

  // Projeto age controlado pelo Artífice: ataque básico pelo painel.
  const hpAntes = api().combatEnemies[alvo].current.hp;
  api().selectFighter("defender", alvo);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[alvo].current.hp < hpAntes, "projeto causou dano no inimigo");
});

test("PvE: ordem 1→2→3, coexistência e Engenhoca Viva somando como 4ª entidade", () => {
  fresh();
  const art = addArtifice();
  addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();
  const ownerStats = finalStats(api().characters[art]);
  const mpAntes = mp(art);

  assert.equal(create(art, 1), true);
  assert.equal(create(art, 2), true);
  assert.equal(create(art, 3), true);
  assert.deepEqual(completed(art), [1, 2, 3]);
  assert.match(logText(), /Engenhoca Viva desbloqueada/);
  assert.equal(projects(art).length, 3, "os 3 projetos coexistem em campo");

  for (const tier of [1, 2, 3] as const) {
    const entry = projects(art).find((p) => p.tier === tier)!;
    assert.deepEqual(
      finalStats(api().characters[entry.projectId]),
      classArtificeProjectStats(ownerStats, tier),
      `Projeto ${tier} com a fração exata`,
    );
  }
  const p3 = api().characters[projects(art).find((p) => p.tier === 3)!.projectId];
  assert.equal(finalStats(p3).atk, ownerStats.atk, "Projeto 3: 100% dos básicos");
  assert.equal(finalStats(p3).hp, Math.floor(ownerStats.hp * 0.9), "Projeto 3: 90% HP");
  assert.equal(finalStats(p3).mp, Math.floor(ownerStats.mp * 0.9), "Projeto 3: 90% MP");

  assert.equal(create(art, 4), true, "completar os 3 desbloqueia a Engenhoca");
  assert.equal(projects(art).length, 4, "Engenhoca soma, não substitui");
  const engenhoca = api().characters[projects(art).find((p) => p.tier === 4)!.projectId];
  assert.equal(engenhoca.name, "Engenhoca Viva");
  assert.deepEqual(finalStats(engenhoca), classArtificeProjectStats(ownerStats, 4));
  assert.equal(finalStats(engenhoca).atk, Math.floor(ownerStats.atk * 1.75), "175% dos básicos");
  assert.equal(finalStats(engenhoca).hp, ownerStats.hp, "100% HP");
  assert.equal(finalStats(engenhoca).mp, ownerStats.mp, "100% MP");
  assert.equal(mp(art), mpAntes - 40, "4 criações × 10 MP (Engenhoca também custa 10)");

  // Ordem: logo depois do Artífice vêm os projetos dele, em fila na
  // ordem de criação (padrão Servo: recém-criado entra depois dos
  // que já estavam colados no dono).
  const order = api().combatOrder;
  const mine = projects(art).map((p) => p.projectId);
  assert.deepEqual(
    order.slice(order.indexOf(art) + 1, order.indexOf(art) + 5),
    mine,
    "projetos logo depois do Artífice, na ordem de criação",
  );
  assert.equal(api().attackerId, mine[0], "o primeiro da fila age em seguida");
  assert.deepEqual(finalStats(api().characters[art]), ownerStats, "sem bônus fixo ao dono");
});

test("PvE: fora de ordem, já em campo, tier inválido ou sem MP não gasta turno nem MP", () => {
  fresh();
  const art = addArtifice();
  addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();
  const mpAntes = mp(art);

  setTurn(art);
  assert.equal(api().createArtificeProject(art, 2), false, "sem o Projeto 1 não cria o 2");
  assert.match(logText(), /complete o Projeto 1/);
  assert.equal(api().createArtificeProject(art, 4), false, "sem os 3 não cria a Engenhoca");
  assert.match(logText(), /completar os 3 projetos/);
  assert.equal(api().createArtificeProject(art, 9 as 1), false, "tier inválido");
  assert.equal(api().attackerId, art, "não gastou o turno");
  assert.equal(mp(art), mpAntes, "não gastou MP");
  assert.equal(projects(art).length, 0);

  assert.equal(create(art, 1), true);
  const mpDepois = mp(art);
  setTurn(art);
  assert.equal(api().createArtificeProject(art, 1), false, "já em campo não duplica");
  assert.match(logText(), /já está em campo/);
  assert.equal(api().attackerId, art);
  assert.equal(mp(art), mpDepois);

  api().patchCharacter(art, { current: { ...api().characters[art].current, mp: 5 } });
  setTurn(art);
  assert.equal(api().createArtificeProject(art, 2), false);
  assert.equal(mp(art), 5, "não gastou MP");
  assert.equal(api().attackerId, art, "não gastou o turno");
  assert.deepEqual(completed(art), [1], "progresso não avançou na falha");
  assert.match(logText(), /precisa de 10 MP para criar o Projeto 2 \(tem 5\)/);
});

test("PvE: projeto destruído some, mantém progresso e pode ser refeito", () => {
  fresh();
  const art = addArtifice();
  const algoz = addEnemy("Algoz", 900, { atk: 500 });
  api().startCombat();

  assert.equal(create(art, 1), true);
  assert.equal(create(art, 2), true);
  const p1 = projects(art).find((p) => p.tier === 1)!.projectId;
  attack(algoz, p1);
  assert.equal(api().characters[p1], undefined, "projeto destruído some dos personagens");
  assert.equal(api().npcs[p1], undefined);
  assert.ok(!api().combatParticipants.includes(p1));
  assert.deepEqual(projects(art).map((p) => p.tier), [2], "só o Projeto 2 fica");
  assert.deepEqual(completed(art), [1, 2], "progresso fica");
  assert.ok(!classNecromanteCorpses(api().combatPassiveState).some((c) => c.id === p1),
    "não vira cadáver revivível");
  assert.match(logText(), /foi destruído \(projeto de Artífice\) — pode ser refeito/);

  assert.equal(create(art, 1), true, "destruído pode ser refeito");
  assert.deepEqual(projects(art).map((p) => p.tier), [1, 2]);
  assert.notEqual(projects(art).find((p) => p.tier === 1)!.projectId, p1, "entidade nova");
});

test("PvP: projeto ataca rival personagem e o rival pode destruí-lo", () => {
  fresh();
  const art = addArtifice();
  const rival = addChar("Rival", "guerreiro", { agi: 12, atk: 500 });
  // Inimigo em campo mantém o combate vivo (PvP puro encerra na
  // primeira queda — limite pré-existente, mesmo do Necromante).
  addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();

  assert.equal(create(art, 1), true);
  const projectId = projects(art)[0].projectId;
  assert.equal(api().attackerId, projectId);
  const hpAntes = api().characters[rival].current.hp;
  api().selectFighter("defender", rival);
  api().rollCombat("physical");
  assert.ok(api().characters[rival].current.hp < hpAntes, "projeto causou dano no rival");

  attack(rival, projectId);
  assert.equal(api().characters[projectId], undefined, "rival destruiu o projeto e ele sumiu");
  assert.equal(projects(art).length, 0);
  assert.deepEqual(completed(art), [1], "progresso fica");
});

test("fim do combate limpa os projetos (endCombat e vitória)", () => {
  fresh();
  const art = addArtifice();
  addEnemy("Alvo Vivo", 900, { atk: 1 });
  api().startCombat();
  assert.equal(create(art, 1), true);
  assert.equal(create(art, 2), true);
  const ids = projects(art).map((p) => p.projectId);
  assert.equal(ids.length, 2);

  api().endCombat();
  for (const id of ids) {
    assert.equal(api().characters[id], undefined, "projeto some no endCombat");
    assert.equal(api().npcs[id], undefined, "não vaza para a lista de NPCs");
    assert.ok(!api().combatNpcIds.includes(id));
  }

  // Vitória: último inimigo cai com projeto em campo.
  fresh();
  const art2 = addArtifice();
  const ultimo = addEnemy("Último", 5);
  api().startCombat();
  assert.equal(create(art2, 1), true);
  const project2 = projects(art2)[0].projectId;
  attack(art2, ultimo);
  assert.equal(api().combatActive, false, "combate encerrado na vitória");
  assert.equal(api().characters[project2], undefined, "projeto some na vitória");
  assert.equal(api().npcs[project2], undefined);
});
