/**
 * Testes da LIGAÇÃO do Necromante na loja (store.ts) — Servos da
 * Morte (12/12/2026).
 *
 * Cobre: Almas contam no golpe final do Necromante e a Alma do
 * cadáver some para o outro coletor (Ceifador que mata não deixa
 * Alma pro Necromante, e vice-versa); reviver Servo é a ação do
 * turno, consome 3 Almas, Servo entra na arena como personagem com
 * 50% dos atributos e age logo depois do Necromante (controlado por
 * quem controla ele); máx. 3 Servos; Servo derrotado de novo some e
 * libera a vaga (sem render Alma); 15 Almas revivem aliado com
 * 10 HP consumindo as 15; PvP (rival personagem vira Servo) e PvE;
 * fim do combate limpa os Servos. O corpo fica em
 * scripts/necromante.test.mjs.
 *
 * Nota (12/12/2026): duelo PvP puro sem combatEnemies não encerra
 * sozinho na primeira queda (quem encerra é o mestre), então o
 * Servo de rival também vale sem inimigo em campo; o cenário aqui
 * mantém um inimigo vivo de qualquer forma.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Armadilheiro. Dado determinístico igual
 * ao dele (D20 sempre 11; empate resolvido por ATK > DEF).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import {
  classNecromanteAlmas,
  classNecromanteServos,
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

function addChar(name: string, classId: string, allocated: Record<string, number> = {}): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId, affinityId: "trevas",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 10, atk: 20, hp: 300, ...allocated },
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

const addNecromante = () => addChar("Necromante", "necromante", { agi: 30, atk: 100 });

function addEnemy(name: string, currentHp = 5, stats: Record<string, number> = {}): string {
  const full = {
    hp: 200, mp: 40, est: 20, san: 50, atk: 40, atkMgc: 20, def: 0, res: 6, agi: 1, int: 12,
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

const almas = (id: string) => classNecromanteAlmas(api().combatPassiveState, id);
const servos = (id: string) => classNecromanteServos(api().combatPassiveState, id);
const corpses = () => classNecromanteCorpses(api().combatPassiveState);
const logText = () => api().combatLog.map((l) => l.text).join("\n");

function killEnemies(necro: string, n: number, prefix: string): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const enemy = addEnemy(`${prefix} ${i + 1}`, 5);
    // Inimigo novo entra no combate na hora (addCombatEnemy).
    attack(necro, enemy);
    assert.ok(api().combatEnemies[enemy].current.hp <= 0, "inimigo caiu");
    ids.push(enemy);
  }
  return ids;
}

test("PvE: Alma só do golpe final do coletor — Ceifador mata, Necromante não coleta (e vice-versa)", () => {
  fresh();
  const necro = addNecromante();
  const ceifador = addChar("Ceifador", "ceifador", { agi: 20, atk: 100 });
  const alvo = addEnemy("Alvo Vivo", 200, { atk: 1 });
  api().startCombat();

  const [mortoPeloCeifador] = (() => {
    const e = addEnemy("Morto pelo Ceifador", 5);
    attack(ceifador, e);
    return [e];
  })();
  assert.ok(api().combatEnemies[mortoPeloCeifador].current.hp <= 0);
  assert.equal(almas(necro), 0, "Alma do cadáver foi do Ceifador, sumiu pro Necromante");
  const colheita = api().combatPassiveState.entries.find(
    (e) => e.characterId === ceifador && e.id === "class:ceifador:colheita",
  );
  assert.equal(colheita?.active, true, "Ceifador registrou a colheita");

  const mortoPeloNecro = addEnemy("Morto pelo Necromante", 5);
  attack(necro, mortoPeloNecro);
  assert.equal(almas(necro), 1, "golpe final do Necromante coleta 1 Alma");
  assert.ok(corpses().some((c) => c.id === mortoPeloNecro), "cadáver registrado como revivível");
  assert.ok(api().combatEnemies[alvo].current.hp > 0);
});

test("PvE: 3 Almas revivem Servo com 50% dos atributos, consomem, Servo age depois do Necromante", () => {
  fresh();
  const necro = addNecromante();
  const alvo = addEnemy("Alvo Vivo", 200, { atk: 1 });
  api().startCombat();
  const mortos = killEnemies(necro, 3, "Caído");
  assert.equal(almas(necro), 3);

  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), true);
  assert.equal(almas(necro), 0, "consumiu as 3 Almas");
  assert.equal(servos(necro).length, 1);
  assert.ok(!corpses().some((c) => c.id === mortos[0]), "cadáver consumido");

  const servoId = servos(necro)[0].servoId;
  const servo = api().characters[servoId];
  assert.ok(servo, "Servo é personagem na arena");
  assert.equal(servo.name, "Servo de Caído 1");
  assert.deepEqual(finalStats(servo), {
    hp: 100, mp: 20, est: 10, san: 25, atk: 20, atkMgc: 10, def: 0, res: 3, agi: 0, int: 6,
  }, "50% dos atributos do derrotado");
  assert.equal(servo.current.hp, 100, "entra com HP cheio do Servo");
  assert.ok(api().combatParticipants.includes(servoId));
  assert.ok(api().combatPositions[servoId], "tem casa no grid");
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(necro) + 1], servoId, "logo depois do Necromante na ordem");
  assert.equal(api().attackerId, servoId, "reviver gastou o turno e o Servo age em seguida");
  assert.match(logText(), /consome 3 Almas .* revive Caído 1 como Servo/);

  // Servo age controlado pelo Necromante: ataque básico pelo painel.
  const hpAntes = api().combatEnemies[alvo].current.hp;
  api().selectFighter("defender", alvo);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[alvo].current.hp < hpAntes, "Servo causou dano no inimigo");
});

test("PvE: sem 3 Almas não revive e não gasta o turno; cadáver repetido também não", () => {
  fresh();
  const necro = addNecromante();
  addEnemy("Alvo Vivo", 200, { atk: 1 });
  api().startCombat();
  const mortos = killEnemies(necro, 2, "Caído");
  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), false);
  assert.equal(almas(necro), 2, "não gastou Almas");
  assert.equal(api().attackerId, necro, "não gastou o turno");
  assert.match(logText(), /precisa de 3 Almas/);

  killEnemies(necro, 1, "Terceiro");
  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), true);
  // Mesmo cadáver de novo: já consumido.
  killEnemies(necro, 3, "Mais");
  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), false, "cadáver já consumido não revive de novo");
  assert.equal(almas(necro), 3, "não gastou Almas na tentativa inválida");
});

test("PvE: máx. 3 Servos; Servo derrotado de novo some, libera vaga e não rende Alma", () => {
  fresh();
  const necro = addNecromante();
  const algoz = addEnemy("Algoz", 500, { atk: 500 });
  api().startCombat();

  for (let s = 0; s < 3; s += 1) {
    const mortos = killEnemies(necro, 3, `Lote ${s + 1} Caído`);
    setTurn(necro);
    assert.equal(api().reviveNecromanteServo(necro, mortos[0]), true);
  }
  assert.equal(servos(necro).length, 3);

  const mortos = killEnemies(necro, 3, "Quarto Lote");
  assert.equal(almas(necro), 3);
  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), false, "4º Servo barrado");
  assert.equal(almas(necro), 3, "não gastou Almas");
  assert.equal(api().attackerId, necro, "não gastou o turno");
  assert.match(logText(), /já tem 3 Servos/);

  // Algoz derruba um Servo: ele some e libera a vaga, sem Alma nova.
  const servoId = servos(necro)[0].servoId;
  attack(algoz, servoId);
  assert.equal(api().characters[servoId], undefined, "Servo caído some dos personagens");
  assert.equal(api().npcs[servoId], undefined);
  assert.ok(!api().combatParticipants.includes(servoId));
  assert.equal(servos(necro).length, 2, "vaga liberada");
  assert.equal(almas(necro), 3, "Servo caído não rende Alma");
  assert.match(logText(), /se desfez .* vaga de Servo liberada/);

  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), true, "com vaga, revive de novo");
  assert.equal(servos(necro).length, 3);
});

test("PvE: 15 Almas revivem aliado derrotado com 10 HP e consomem as 15", () => {
  fresh();
  const necro = addNecromante();
  const aliado = addChar("Aliado", "guerreiro", { agi: 15 });
  const algoz = addEnemy("Algoz", 500, { atk: 500 });
  api().startCombat();

  // Aliado cai para o inimigo.
  api().patchCharacter(aliado, { current: { ...api().characters[aliado].current, hp: 1 } });
  attack(algoz, aliado);
  assert.ok(api().characters[aliado].current.hp <= 0, "aliado caiu");
  assert.ok(corpses().some((c) => c.id === aliado && c.kind === "character"));

  killEnemies(necro, 15, "Caído");
  assert.equal(almas(necro), 15, "máx. 15 Almas");

  setTurn(necro);
  assert.equal(api().reviveNecromanteAlly(necro, aliado), true);
  assert.equal(almas(necro), 0, "consumiu as 15 Almas");
  assert.equal(api().characters[aliado].current.hp, 10, "aliado volta com 10 HP");
  assert.ok(api().combatParticipants.includes(aliado), "aliado de volta na arena");
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(necro) + 1], aliado, "logo depois do Necromante na ordem");
  assert.equal(api().attackerId, aliado, "reviver gastou o turno e o aliado age em seguida");
  assert.match(logText(), /consome 15 Almas .* revive Aliado com 10 HP/);
});

test("PvP: rival personagem derrotado vira Servo com 50% dos atributos dele", () => {
  fresh();
  const necro = addNecromante();
  const rival = addChar("Rival", "guerreiro", { agi: 12, atk: 40 });
  // Inimigo em campo mantém o combate vivo (PvP puro encerra na
  // primeira queda — limite pré-existente).
  const alvo = addEnemy("Alvo Vivo", 500, { atk: 1 });
  api().startCombat();
  const rivalStats = finalStats(api().characters[rival]);

  killEnemies(necro, 2, "Caído");
  api().patchCharacter(rival, { current: { ...api().characters[rival].current, hp: 1 } });
  attack(necro, rival);
  assert.ok(api().characters[rival].current.hp <= 0, "rival caiu");
  assert.equal(almas(necro), 3, "golpe final no rival também coleta Alma");

  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, rival), true);
  const servoId = servos(necro)[0].servoId;
  const servo = api().characters[servoId];
  assert.equal(servo.name, "Servo de Rival");
  assert.equal(finalStats(servo).atk, Math.floor(rivalStats.atk / 2), "50% do ATK do rival");
  assert.equal(finalStats(servo).hp, Math.floor(rivalStats.hp / 2), "50% do HP do rival");
  assert.ok(api().characters[rival].current.hp <= 0, "rival original continua derrotado");
  assert.equal(api().attackerId, servoId, "Servo age logo depois do Necromante");

  const hpAntes = api().combatEnemies[alvo].current.hp;
  api().selectFighter("defender", alvo);
  api().rollCombat("physical");
  assert.ok(api().combatEnemies[alvo].current.hp < hpAntes, "Servo do rival ataca pelo Necromante");
});

test("fim do combate limpa os Servos (endCombat e vitória)", () => {
  fresh();
  const necro = addNecromante();
  addEnemy("Alvo Vivo", 200, { atk: 1 });
  api().startCombat();
  const mortos = killEnemies(necro, 3, "Caído");
  setTurn(necro);
  assert.equal(api().reviveNecromanteServo(necro, mortos[0]), true);
  const servoId = servos(necro)[0].servoId;
  assert.ok(api().characters[servoId]);

  api().endCombat();
  assert.equal(api().characters[servoId], undefined, "Servo some no endCombat");
  assert.equal(api().npcs[servoId], undefined, "não vaza para a lista de NPCs");
  assert.ok(!api().combatNpcIds.includes(servoId));

  // Vitória: último inimigo cai com Servo em campo.
  fresh();
  const necro2 = addNecromante();
  const ultimo = addEnemy("Último", 5);
  api().startCombat();
  const mortos2 = killEnemies(necro2, 3, "Caído");
  setTurn(necro2);
  assert.equal(api().reviveNecromanteServo(necro2, mortos2[0]), true);
  const servo2 = servos(necro2)[0].servoId;
  attack(necro2, ultimo);
  assert.equal(api().combatActive, false, "combate encerrado na vitória");
  assert.equal(api().characters[servo2], undefined, "Servo some na vitória");
  assert.equal(api().npcs[servo2], undefined);
});
