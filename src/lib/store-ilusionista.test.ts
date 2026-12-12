/**
 * Testes da LIGAÇÃO do Ilusionista na loja (store.ts) — Inversão
 * Sensorial + Mundo Invertido.
 *
 * Padrão aprovado pelo Jota (12/12/2026): ao acertar um inimigo,
 * aplica Inversão Sensorial por 2 turnos (o movimento dele é
 * espelhado em relação à casa atual); só 1 inimigo por vez (acertar
 * outro substitui), um novo acerto renova. Ao atingir o 4º inimigo
 * diferente, o Mundo Invertido troca os atributos básicos do alvo
 * atual (ATK↔DEF, ATK MGC↔RES, AGI↔INT) na conta de combate
 * enquanto a inversão durar, sem mudar a ficha.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Alquimista Sombrio e do Cavaleiro. Dado
 * determinístico: os D20s sempre dão 11 (0,50–0,54); no empate, o
 * desempate físico favorece o atacante (ATK alocado > DEF 0 do alvo)
 * → acerto sempre.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { applyCombatStatusStats } from "./combat.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function addIlusionista(name = "Ilusionista"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "ilusionista",
    affinityId: "magico",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 100, agi: 30, atk: 40 },
  });
  const c = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...c.current, hp: finalStats(c).hp } });
  return ch.id;
}

function addTarget(name = "Alvo", agi = 10): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, hp: 300, agi, atk: 6, def: 2, atkMgc: 3, res: 9, int: 12 },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", hp = 500): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp, mp: 0, est: 0, san: 50, atk: 2, atkMgc: 3, def: 20, res: 9, agi: 1, int: 11 },
    current: { hp, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

function advanceTo(id: string): void {
  let guard = 0;
  while (api().attackerId !== id && guard++ < 30) api().nextTurn();
  assert.equal(api().attackerId, id);
}

function place(positions: Record<string, { x: number; y: number }>): void {
  usePlatis.setState({
    combatPositions: { ...api().combatPositions, ...positions },
  });
}

function inversaoOn(targetId: string) {
  return api().combatStatusEffects.find(
    (e) => e.targetId === targetId && e.id === "inversao" && e.stacks > 0,
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function hit(ilusionista: string, defender: string): void {
  advanceTo(ilusionista);
  api().selectFighter("defender", defender);
  api().rollCombat("physical");
}

test("PvE: acerto aplica Inversão (2 turnos); movimento do inimigo é espelhado; trocar de alvo substitui", () => {
  fresh();
  const ilusionista = addIlusionista();
  const enemy1 = addEnemy("Eco Um");
  const enemy2 = addEnemy("Eco Dois");
  api().startCombat();

  hit(ilusionista, enemy1);
  const inv = inversaoOn(enemy1);
  assert.ok(inv, "inversão aplicada no inimigo");
  assert.equal(inv.duration, 2);
  assert.equal(inv.power, 0, "sem Mundo Invertido ainda");
  assert.equal(inv.sourceId, ilusionista);
  assert.match(logText(), /está Invertido — movimento espelhado por 2 turnos/);

  // Movimento espelhado: de (5,5) tentando ir para (8,5) vai para (2,5).
  place({ [enemy1]: { x: 5, y: 5 } });
  usePlatis.setState({ combatMovement: { ...api().combatMovement, [enemy1]: 5 } });
  api().moveCombatParticipant(enemy1, 8, 5);
  assert.deepEqual(api().combatPositions[enemy1], { x: 2, y: 5 }, "espelhado em relação à casa atual");
  assert.equal(api().combatMovement[enemy1], 2, "custo do deslocamento real (3 casas)");
  assert.match(logText(), /Inversão Sensorial: Eco Um tenta ir para \(8,5\), mas vai para \(2,5\)/);

  // Renova ao acertar de novo (duração volta para 2).
  usePlatis.setState({
    combatStatusEffects: api().combatStatusEffects.map((e) =>
      e.id === "inversao" && e.targetId === enemy1 ? { ...e, duration: 1 } : e,
    ),
  });
  hit(ilusionista, enemy1);
  assert.equal(inversaoOn(enemy1)?.duration, 2, "novo acerto renova");

  // Acertar outro inimigo substitui: só 1 invertido por vez.
  hit(ilusionista, enemy2);
  assert.equal(inversaoOn(enemy1), undefined, "inversão sai do alvo anterior");
  assert.ok(inversaoOn(enemy2), "inversão passa para o novo alvo");
  assert.match(logText(), /não está mais invertido/);
});

test("PvP: 4º inimigo diferente liga o Mundo Invertido no alvo atual, sem mudar a ficha", () => {
  fresh();
  const ilusionista = addIlusionista();
  const targets = [
    addTarget("Alvo Um", 10),
    addTarget("Alvo Dois", 9),
    addTarget("Alvo Três", 8),
    addTarget("Alvo Quatro", 7),
  ];
  api().startCombat();

  for (const target of targets.slice(0, 3)) {
    hit(ilusionista, target);
    assert.equal(inversaoOn(target)?.power, 0, "antes do 4º, só movimento espelhado");
  }

  const fichaAntes = finalStats(api().characters[targets[3]]);
  hit(ilusionista, targets[3]);
  const inv = inversaoOn(targets[3]);
  assert.ok(inv, "inversão no 4º alvo");
  assert.equal(inv.power, 1, "Mundo Invertido ligado (power 1)");
  for (const target of targets.slice(0, 3)) {
    assert.equal(inversaoOn(target), undefined, "só o alvo atual fica invertido");
  }
  assert.match(logText(), /Mundo Invertido/);

  // Troca vale na conta de combate, ficha intacta.
  const fichaDepois = finalStats(api().characters[targets[3]]);
  assert.deepEqual(fichaDepois, fichaAntes, "ficha não muda");
  const emCombate = applyCombatStatusStats(
    fichaDepois,
    targets[3],
    api().combatStatusEffects,
  );
  assert.equal(emCombate.atk, fichaAntes.def, "ATK vira o DEF da ficha");
  assert.equal(emCombate.def, fichaAntes.atk, "DEF vira o ATK da ficha");
  assert.equal(emCombate.atkMgc, fichaAntes.res);
  assert.equal(emCombate.res, fichaAntes.atkMgc);
  assert.equal(emCombate.agi, fichaAntes.int);
  assert.equal(emCombate.int, fichaAntes.agi);

  // Acertar um alvo já contado move inversão + troca para ele.
  hit(ilusionista, targets[0]);
  assert.equal(inversaoOn(targets[3]), undefined, "troca sai do alvo anterior");
  assert.equal(inversaoOn(targets[0])?.power, 1, "Mundo Invertido continua desbloqueado");
});

test("PvP: movimento espelhado na borda fica parado sem gastar; casa ocupada não bloqueia", () => {
  fresh();
  const ilusionista = addIlusionista();
  const target = addTarget();
  api().startCombat();
  hit(ilusionista, target);
  assert.ok(inversaoOn(target));

  // Na borda (0,5) tentando ir para (3,5): o espelho cairia fora e
  // volta para a própria casa — não move nem gasta movimento.
  place({ [target]: { x: 0, y: 5 } });
  usePlatis.setState({ combatMovement: { ...api().combatMovement, [target]: 5 } });
  api().moveCombatParticipant(target, 3, 5);
  assert.deepEqual(api().combatPositions[target], { x: 0, y: 5 }, "fica na borda");
  assert.equal(api().combatMovement[target], 5, "sem gasto de movimento");
  assert.match(logText(), /espelho bate na borda/);

  // Espelho para casa ocupada: permitido, igual ao movimento normal.
  place({ [target]: { x: 5, y: 5 }, [ilusionista]: { x: 2, y: 5 } });
  api().moveCombatParticipant(target, 8, 5);
  assert.deepEqual(api().combatPositions[target], { x: 2, y: 5 }, "divide a casa com o Ilusionista");
});

test("PvP: fim da inversão (expiração) encerra o espelho e a troca", () => {
  fresh();
  const ilusionista = addIlusionista();
  const targets = [
    addTarget("Alvo Um", 10),
    addTarget("Alvo Dois", 9),
    addTarget("Alvo Três", 8),
    addTarget("Alvo Quatro", 7),
  ];
  api().startCombat();
  for (const target of targets) hit(ilusionista, target);
  assert.equal(inversaoOn(targets[3])?.power, 1, "Mundo Invertido ativo no 4º alvo");

  // Avança os turnos até a inversão expirar (2 turnos do alvo).
  let guard = 0;
  while (inversaoOn(targets[3]) && guard++ < 40) api().nextTurn();
  assert.equal(inversaoOn(targets[3]), undefined, "inversão expirou");

  const ficha = finalStats(api().characters[targets[3]]);
  const emCombate = applyCombatStatusStats(ficha, targets[3], api().combatStatusEffects);
  assert.equal(emCombate.atk, ficha.atk, "troca encerrada junto com a inversão");
  assert.equal(emCombate.def, ficha.def);

  // Movimento volta ao normal.
  place({ [targets[3]]: { x: 5, y: 5 } });
  usePlatis.setState({ combatMovement: { ...api().combatMovement, [targets[3]]: 5 } });
  api().moveCombatParticipant(targets[3], 8, 5);
  assert.deepEqual(api().combatPositions[targets[3]], { x: 8, y: 5 }, "sem inversão, move normal");
});
