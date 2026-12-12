/**
 * Testes da LIGAÇÃO do Armadilheiro na loja (store.ts) — Armadilha
 * Mortal.
 *
 * Cobre: preparar como ação do turno (gasta o turno, máx. 3, log sem
 * revelar a casa); pisar na casa dispara e destrói (inimigo no PvE,
 * aliado, rival no PvP e o próprio Armadilheiro); a armadilha
 * disparada fica pendente e SÓ o mestre escolhe o tipo; os 3 tipos
 * aplicam certo (Explosiva 25% do ATK, Imobilizadora −4 AGI por
 * 2 turnos, Serrilha Sangramento por 2 turnos). O corpo fica em
 * scripts/armadilheiro.test.mjs.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Oráculo. Dado determinístico igual ao
 * dele (D20 sempre 11; inimigo de ATK 1 não machuca ninguém).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { applyCombatStatusStats } from "./combat.ts";
import { classArmadilheiroTraps, classArmadilheiroPendings } from "./passives/index.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function addArmadilheiro(name = "Armadilheiro"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "armadilheiro",
    affinityId: "vento",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi: 20, atk: 40, hp: 300 } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addPersonagem(name: string, agi = 10): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi, atk: 20, hp: 300 } });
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

function place(positions: Record<string, { x: number; y: number }>): void {
  usePlatis.setState({
    combatPositions: { ...api().combatPositions, ...positions },
    combatMovement: Object.fromEntries(
      Object.keys({ ...api().combatPositions, ...positions }).map((id) => [id, 5]),
    ),
  });
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

const traps = () => classArmadilheiroTraps(api().combatPassiveState);
const pendings = () => classArmadilheiroPendings(api().combatPassiveState);

function setupPvE() {
  fresh();
  const armadilheiro = addArmadilheiro();
  const aliado = addPersonagem("Aliado");
  const enemy = addEnemy();
  api().startCombat();
  advanceTo(armadilheiro);
  place({
    [armadilheiro]: { x: 2, y: 5 },
    [aliado]: { x: 2, y: 7 },
    [enemy]: { x: 8, y: 5 },
  });
  return { armadilheiro, aliado, enemy };
}

test("PvE: preparar gasta a ação do turno e não revela a casa no log", () => {
  const { armadilheiro } = setupPvE();
  api().prepareArmadilha(armadilheiro, 6, 5);
  assert.equal(traps().length, 1);
  assert.deepEqual({ x: traps()[0].x, y: traps()[0].y }, { x: 6, y: 5 });
  assert.notEqual(api().attackerId, armadilheiro, "preparar gastou o turno");
  assert.match(logText(), /prepara uma armadilha escondida \(1\/3\)/);
  assert.doesNotMatch(logText(), /\(6,5\)/, "log compartilhado não revela a casa");
});

test("PvE: inimigo pisa → dispara, destrói, fica pendente; mestre escolhe Explosiva (25% do ATK)", () => {
  const { armadilheiro, enemy } = setupPvE();
  const atk = finalStats(api().characters[armadilheiro]).atk;
  api().prepareArmadilha(armadilheiro, 6, 5);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  api().moveCombatParticipant(enemy, 6, 5);
  assert.equal(traps().length, 0, "armadilha destruída ao disparar");
  assert.equal(pendings().length, 1, "pendente para o mestre escolher o tipo");
  assert.equal(pendings()[0].victimId, enemy);
  assert.equal(api().combatEnemies[enemy].current.hp, hpBefore, "sem efeito antes da escolha do mestre");
  assert.match(logText(), /Armadilha Mortal disparou/);
  api().resolveArmadilha(pendings()[0].pendingId, "explosiva");
  assert.equal(pendings().length, 0);
  assert.equal(
    api().combatEnemies[enemy].current.hp,
    hpBefore - Math.max(1, Math.round(atk * 0.25)),
    "25% do ATK do Armadilheiro",
  );
  assert.match(logText(), /Explosiva/);
});

test("aliado pisa → Imobilizadora: −4 AGI por 2 turnos", () => {
  const { armadilheiro, aliado } = setupPvE();
  api().prepareArmadilha(armadilheiro, 4, 7);
  api().moveCombatParticipant(aliado, 4, 7);
  assert.equal(pendings().length, 1, "aliado também dispara (qualquer um)");
  const agiBefore = applyCombatStatusStats(finalStats(api().characters[aliado]), aliado, api().combatStatusEffects).agi;
  api().resolveArmadilha(pendings()[0].pendingId, "imobilizadora");
  const effect = api().combatStatusEffects.find((e) => e.targetId === aliado && e.id === "slow");
  assert.equal(effect?.stacks, 2);
  assert.equal(effect?.duration, 2);
  const agiAfter = applyCombatStatusStats(finalStats(api().characters[aliado]), aliado, api().combatStatusEffects).agi;
  assert.equal(agiBefore - agiAfter, 4, "−4 AGI na conta de combate");
  assert.match(logText(), /−4 AGI por 2 turnos/);
});

test("PvP: rival pisa → Serrilha: Sangramento por 2 turnos", () => {
  fresh();
  const armadilheiro = addArmadilheiro();
  const rival = addPersonagem("Rival");
  api().startCombat();
  advanceTo(armadilheiro);
  place({ [armadilheiro]: { x: 2, y: 5 }, [rival]: { x: 8, y: 5 } });
  api().prepareArmadilha(armadilheiro, 6, 5);
  api().moveCombatParticipant(rival, 6, 5);
  assert.equal(pendings().length, 1);
  api().resolveArmadilha(pendings()[0].pendingId, "serrilha");
  const effect = api().combatStatusEffects.find((e) => e.targetId === rival && e.id === "bleeding");
  assert.equal(effect?.duration, 2);
  assert.match(logText(), /Sangramento por 2 turnos/);
});

test("o próprio Armadilheiro pisa na própria armadilha → dispara nele", () => {
  const { armadilheiro } = setupPvE();
  api().prepareArmadilha(armadilheiro, 4, 5);
  advanceTo(armadilheiro);
  place({ [armadilheiro]: { x: 2, y: 5 } });
  api().moveCombatParticipant(armadilheiro, 4, 5);
  assert.equal(pendings().length, 1);
  assert.equal(pendings()[0].victimId, armadilheiro);
  const hpBefore = api().characters[armadilheiro].current.hp;
  const atk = finalStats(api().characters[armadilheiro]).atk;
  api().resolveArmadilha(pendings()[0].pendingId, "explosiva");
  assert.equal(
    api().characters[armadilheiro].current.hp,
    hpBefore - Math.max(1, Math.round(atk * 0.25)),
  );
});

test("só o mestre escolhe o tipo: jogador não resolve a pendente", () => {
  const { armadilheiro, enemy } = setupPvE();
  api().prepareArmadilha(armadilheiro, 6, 5);
  api().moveCombatParticipant(enemy, 6, 5);
  assert.equal(pendings().length, 1);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  api().setRole("jogador");
  api().resolveArmadilha(pendings()[0].pendingId, "explosiva");
  assert.equal(pendings().length, 1, "jogador não resolve");
  assert.equal(api().combatEnemies[enemy].current.hp, hpBefore);
  api().setRole("mestre");
  api().resolveArmadilha(pendings()[0].pendingId, "explosiva");
  assert.equal(pendings().length, 0, "mestre resolve");
  assert.ok(api().combatEnemies[enemy].current.hp < hpBefore);
});

test("máx. 3 ativas: a 4ª não prepara e não gasta o turno; casa repetida também não", () => {
  const { armadilheiro } = setupPvE();
  for (const x of [4, 5, 6]) {
    advanceTo(armadilheiro);
    api().prepareArmadilha(armadilheiro, x, 5);
  }
  assert.equal(traps().length, 3);
  advanceTo(armadilheiro);
  api().prepareArmadilha(armadilheiro, 7, 5);
  assert.equal(traps().length, 3, "4ª barrada");
  assert.equal(api().attackerId, armadilheiro, "não gastou o turno");
  assert.match(logText(), /Máx\. 3 armadilhas ativas/);
});

test("fora da vez não prepara; pisar fora da casa não dispara", () => {
  const { armadilheiro, aliado, enemy } = setupPvE();
  api().prepareArmadilha(aliado, 6, 5);
  assert.equal(traps().length, 0, "quem não é Armadilheiro não prepara");
  api().prepareArmadilha(armadilheiro, 6, 5);
  api().prepareArmadilha(armadilheiro, 7, 5);
  assert.equal(traps().length, 1, "fora da vez (preparar gastou o turno) não prepara outra");
  api().moveCombatParticipant(enemy, 6, 6);
  assert.equal(traps().length, 1, "casa vizinha não dispara");
  assert.equal(pendings().length, 0);
});
