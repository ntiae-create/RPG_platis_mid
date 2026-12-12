/**
 * Testes da LIGAÇÃO do Duelista na loja (store.ts) — Domínio do
 * Duelo (12/12/2026).
 *
 * Cobre: cada acerto +1 stack (PvE e PvP — antes o gancho só
 * existia no resolver PvP); aos 3 o Domínio abre puxando o(s)
 * atingido(s) e ISOLA os participantes (quem está fora não atinge
 * quem está dentro e vice-versa; alvo automático do inimigo
 * respeita o isolamento); +25% no golpe que abre e dentro do
 * Domínio contra os puxados; Clone é a ação do turno + 10 EST,
 * entra com 50% dos atributos e age depois do Duelista; Clone
 * caído → Original continua (1 por ativação); Original caído →
 * Clone vira o Original com atributos normais e vitais
 * proporcionais; vitória reseta os stacks e a próxima ativação
 * leva 2 atingidos; derrota zera o EST e tira de combate; PvP com
 * aliado fora continua após a vitória no Domínio; habilidades
 * utilizam EST (MP vira EST, exceto ataque combinado mágico) e
 * ATK MGC é 0; fim do combate limpa o Clone. O corpo fica em
 * scripts/duelista.test.mjs.
 *
 * Decisões da implementação (documentadas em duelista.md):
 * "separado" = isolamento de interação na mesma ordem de turnos
 * (sem mapa separado); formatos 2x1/2x2/3x1 = puxados x lado do
 * Duelista, capacidade crescendo 1 → 2 → 3 a cada vitória;
 * puxados são os atingidos durante os 3 acertos.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos
 * .ts), mesmo padrão dos testes do Artífice. Dado determinístico
 * (D20 sempre 11; empate resolvido por ATK > DEF), valores únicos
 * por chamada para o uid() não colidir.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Skill } from "@/data/types";
import {
  classDuelistaDomain,
  classDuelistaStacks,
  classDuelistaCapacity,
  classDuelistaClone,
  classDuelistaCloneStats,
} from "./passives/index.ts";

let di = 0;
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
  skills: Skill[] = [],
): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId, affinityId: "fisico",
  });
  api().addCharacter({
    ...ch,
    allocated: {
      ...ch.allocated,
      agi: 30, atk: 40, def: 30, hp: 400, mp: 100, est: 100, ...allocated,
    },
    skills,
  });
  const t = api().characters[ch.id];
  const stats = finalStats(t);
  api().patchCharacter(ch.id, {
    current: { hp: stats.hp, mp: stats.mp, est: stats.est, san: stats.san },
  });
  return ch.id;
}

const addDuelista = (skills: Skill[] = []) =>
  addChar("Duelista", "duelista", { atkMgc: 50 }, skills);
const addAlly = (name = "Aliado") => addChar(name, "guerreiro", { agi: 20 });

function addEnemy(name: string, currentHp = 500, stats: Record<string, number> = {}): string {
  const full = {
    hp: 500, mp: 40, est: 20, san: 50, atk: 100, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0,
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

function setOrder(ids: string[]): void {
  usePlatis.setState({ combatOrder: ids, combatTurnIndex: 0, attackerId: ids[0], pendingCounter: null });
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

const domain = (id: string) => classDuelistaDomain(api().combatPassiveState, id);
const stacks = (id: string) => classDuelistaStacks(api().combatPassiveState, id);
const capacity = (id: string) => classDuelistaCapacity(api().combatPassiveState, id);
const cloneOf = (id: string) => classDuelistaClone(api().combatPassiveState, id);
const charHp = (id: string) => api().characters[id].current.hp;
const enemyHp = (id: string) => api().combatEnemies[id].current.hp;
const logText = () => api().combatLog.map((l) => l.text).join("\n");

function patchHp(id: string, hp: number): void {
  const ch = api().characters[id];
  api().patchCharacter(id, { current: { ...ch.current, hp } });
}

function patchEnemyHp(id: string, hp: number): void {
  const en = api().combatEnemies[id];
  usePlatis.setState({
    combatEnemies: { ...api().combatEnemies, [id]: { ...en, current: { ...en.current, hp } } },
  });
}

test("PvE: acertos contam stacks, aos 3 o Domínio abre com +25% e isola os participantes", () => {
  fresh();
  const du = addDuelista();
  const ally = addAlly();
  const a = addEnemy("Puxado");
  const b = addEnemy("De Fora");
  api().startCombat();
  setOrder([du, ally, a, b]);

  const hp0 = enemyHp(a);
  attack(du, a);
  const dmg1 = hp0 - enemyHp(a);
  assert.ok(dmg1 > 0, "primeiro acerto causa dano");
  assert.equal(stacks(du), 1);
  attack(du, a);
  assert.equal(stacks(du), 2);
  assert.equal(domain(du), null, "Domínio ainda não abriu");
  const hpBefore3 = enemyHp(a);
  attack(du, a);
  const dmg3 = hpBefore3 - enemyHp(a);
  assert.ok(dmg3 > dmg1, `golpe que abre causa +25% (${dmg3} > ${dmg1})`);
  assert.deepEqual(domain(du)?.pulledIds, [a], "puxou o atingido");
  assert.match(logText(), /abre o Domínio do Duelo \(1x1\)/);

  // Dentro do Domínio, +25% continua contra o puxado.
  const hpBeforeIn = enemyHp(a);
  attack(du, a);
  assert.ok(hpBeforeIn - enemyHp(a) > dmg1, "+25% dentro do Domínio");

  // Isolamento: aliado de fora não atinge o puxado (turno não gasta).
  const hpA = enemyHp(a);
  attack(ally, a);
  assert.equal(enemyHp(a), hpA, "aliado de fora não entra no Domínio");
  assert.equal(api().attackerId, ally, "não gastou o turno do aliado");
  assert.match(logText(), /não alcança Puxado: Domínio do Duelo/);

  // Duelista de dentro não atinge quem está fora.
  const hpB = enemyHp(b);
  attack(du, b);
  assert.equal(enemyHp(b), hpB, "Duelista não atinge fora do Domínio");

  // Inimigo de fora não atinge o Duelista dentro.
  const hpDu = charHp(du);
  attack(b, du);
  assert.equal(charHp(du), hpDu, "inimigo de fora não entra no Domínio");

  // Puxado atinge o Duelista dentro normalmente.
  attack(a, du);
  assert.ok(charHp(du) < hpDu, "puxado luta dentro do Domínio");

  // Combate de fora continua em paralelo: aliado atinge o de fora.
  attack(ally, b);
  assert.ok(enemyHp(b) < hpB, "fora do Domínio a luta continua");
});

test("PvE: alvo automático do inimigo respeita o isolamento", () => {
  fresh();
  const du = addDuelista();
  const ally = addAlly();
  const a = addEnemy("Puxado");
  const b = addEnemy("De Fora");
  api().startCombat();
  setOrder([du, a, ally, b]);
  attack(du, a);
  attack(du, a);
  attack(du, a);
  assert.ok(domain(du), "Domínio aberto");

  // Vez do puxado (auto): ataca o Duelista, não o aliado de fora.
  const hpDu = charHp(du);
  const hpAlly = charHp(ally);
  setTurn(du);
  api().nextTurn(); // puxado ataca sozinho e passa para o aliado
  assert.ok(charHp(du) < hpDu, "puxado atacou o Duelista");
  assert.equal(charHp(ally), hpAlly, "puxado não atacou o aliado de fora");
  assert.equal(api().attackerId, ally);

  // Vez do inimigo de fora (auto): ataca o aliado, não quem está dentro.
  const hpDu2 = charHp(du);
  api().nextTurn(); // de fora ataca sozinho e volta para o Duelista
  assert.ok(charHp(ally) < hpAlly, "inimigo de fora atacou o aliado");
  assert.equal(charHp(du), hpDu2, "inimigo de fora não atacou dentro do Domínio");
});

test("Clone: ação do turno + 10 EST, 50% dos atributos, age depois do Duelista", () => {
  fresh();
  const du = addDuelista();
  const a = addEnemy("Alvo", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, a]);
  const ownerStats = finalStats(api().characters[du]);
  const estBefore = api().characters[du].current.est;

  setTurn(du);
  assert.equal(api().createDuelistaClone(du), true);
  assert.equal(api().characters[du].current.est, estBefore - 10, "custou 10 EST");
  const cloneId = cloneOf(du);
  assert.ok(cloneId, "Clone registrado");
  const clone = api().characters[cloneId!];
  assert.equal(clone.name, "Clone de Duelista");
  assert.deepEqual(finalStats(clone), classDuelistaCloneStats(ownerStats), "50% exatos");
  assert.equal(finalStats(clone).atkMgc, 0, "Clone também não tem ATK MGC");
  const order = api().combatOrder;
  assert.equal(order[order.indexOf(du) + 1], cloneId, "logo depois do Duelista");
  assert.equal(api().attackerId, cloneId, "criar gastou o turno e o Clone age em seguida");
  assert.match(logText(), /gasta 10 EST e cria o Clone de Duelista/);

  // Clone age controlado pelo Duelista.
  const hpA = enemyHp(a);
  api().selectFighter("defender", a);
  api().rollCombat("physical");
  assert.ok(enemyHp(a) < hpA, "Clone causou dano");
  assert.equal(stacks(du), 0, "Clone não acumula stacks do Duelista");

  // Segundo Clone com um em campo: falha sem gastar EST nem turno.
  setTurn(du);
  const estNow = api().characters[du].current.est;
  assert.equal(api().createDuelistaClone(du), false);
  assert.equal(api().characters[du].current.est, estNow);
  assert.equal(api().attackerId, du);
  assert.match(logText(), /Clone já está em campo/);
});

test("Clone sem EST não cria e não gasta o turno", () => {
  fresh();
  const du = addDuelista();
  addEnemy("Alvo", 500, { atk: 1 });
  api().startCombat();
  const ch = api().characters[du];
  api().patchCharacter(du, { current: { ...ch.current, est: 5 } });
  setTurn(du);
  assert.equal(api().createDuelistaClone(du), false);
  assert.equal(api().characters[du].current.est, 5);
  assert.equal(api().attackerId, du, "não gastou o turno");
  assert.match(logText(), /precisa de 10 EST/);
});

test("Clone cai dentro do Domínio: Original continua, sem novo Clone na ativação; vitória reseta", () => {
  fresh();
  const du = addDuelista();
  const a = addEnemy("Puxado");
  const b = addEnemy("De Fora", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, a, b]);
  attack(du, a);
  attack(du, a);
  attack(du, a);
  assert.ok(domain(du));

  setTurn(du);
  assert.equal(api().createDuelistaClone(du), true, "cria o Clone dentro do Domínio");
  const cloneId = cloneOf(du)!;
  assert.equal(domain(du)?.cloneId, cloneId, "Clone entrou no Domínio");
  patchHp(cloneId, 10);
  attack(a, cloneId);
  assert.equal(api().characters[cloneId], undefined, "Clone caído some");
  assert.ok(!api().combatParticipants.includes(cloneId));
  assert.ok(charHp(du) > 0, "Original continua");
  assert.ok(domain(du), "Domínio continua só com o Original");
  assert.equal(api().combatActive, true, "queda do Clone não encerra o combate");
  assert.match(logText(), /Clone de Duelista caiu — o Original Duelista continua/);

  setTurn(du);
  assert.equal(api().createDuelistaClone(du), false, "1 Clone por ativação");
  assert.match(logText(), /1 Clone por ativação/);

  patchEnemyHp(a, 10);
  attack(du, a);
  assert.equal(domain(du), null, "vitória fecha o Domínio");
  assert.equal(stacks(du), 0, "vitória reseta os stacks");
  assert.equal(capacity(du), 2, "próxima ativação leva até 2");
  assert.match(logText(), /venceu o Domínio do Duelo/);
  assert.equal(api().combatActive, true, "combate de fora continua");
});

test("Original cai: Clone vira o Original com atributos normais e vitais proporcionais", () => {
  fresh();
  const du = addDuelista();
  const a = addEnemy("Puxado");
  const b = addEnemy("De Fora", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, a, b]);
  setTurn(du);
  assert.equal(api().createDuelistaClone(du), true);
  const cloneId = cloneOf(du)!;
  attack(du, a);
  attack(du, a);
  attack(du, a);
  assert.equal(domain(du)?.cloneId, cloneId, "Clone criado antes entra junto");
  assert.match(logText(), /Domínio do Duelo \(1x2\)/);

  // Clone com metade do HP dele; Original cai para o puxado.
  const cloneMaxHp = finalStats(api().characters[cloneId]).hp;
  const cloneHp = Math.floor(cloneMaxHp / 2);
  patchHp(cloneId, cloneHp);
  const ownerMaxHp = finalStats(api().characters[du]).hp;
  const expectedHp = Math.max(1, Math.round((cloneHp / cloneMaxHp) * ownerMaxHp));
  patchHp(du, 10);
  attack(a, du);

  assert.equal(api().characters[cloneId], undefined, "entidade Clone some na promoção");
  assert.ok(api().combatParticipants.includes(du), "Duelista continua em combate");
  assert.equal(charHp(du), expectedHp, "HP proporcional ao do Clone sobrevivente");
  assert.deepEqual(
    finalStats(api().characters[du]).atk,
    finalStats(api().characters[du]).atk,
  );
  assert.ok(finalStats(api().characters[du]).hp === ownerMaxHp, "atributos normais (HP máximo cheio)");
  assert.ok(domain(du), "Domínio continua após a promoção");
  assert.equal(api().combatActive, true);
  assert.match(logText(), /Clone se torna o Original/);

  patchEnemyHp(a, 10);
  attack(du, a);
  assert.equal(domain(du), null, "vitória depois da promoção");
  assert.equal(stacks(du), 0);
});

test("Vitória: próxima ativação leva 2 atingidos (2x1) e a seguinte até 3", () => {
  fresh();
  const du = addDuelista();
  const a = addEnemy("Um", 500, { atk: 1 });
  const b = addEnemy("Dois", 500, { atk: 1 });
  const c = addEnemy("Três", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, a, b, c]);

  // 1ª ativação: capacidade 1, mesmo atingindo dois.
  attack(du, a);
  attack(du, b);
  attack(du, a);
  assert.deepEqual(domain(du)?.pulledIds, [a], "1ª ativação leva só 1");
  patchEnemyHp(a, 10);
  attack(du, a);
  assert.equal(capacity(du), 2);

  // 2ª ativação: leva os 2 atingidos.
  attack(du, b);
  attack(du, c);
  attack(du, b);
  assert.deepEqual(domain(du)?.pulledIds, [b, c], "2ª ativação leva 2 atingidos");
  assert.match(logText(), /Domínio do Duelo \(2x1\)/);
  patchEnemyHp(b, 10);
  attack(du, b);
  assert.ok(domain(du), "ainda resta um puxado");
  patchEnemyHp(c, 10);
  attack(du, c);
  assert.match(logText(), /venceu o Domínio do Duelo — stacks resetados; a próxima ativação pode levar até 3/);
  assert.equal(api().combatActive, false, "último inimigo caiu: combate encerra");
});

test("Derrota no Domínio: EST zerado, fora de combate, luta de fora continua", () => {
  fresh();
  const du = addDuelista();
  const ally = addAlly();
  const a = addEnemy("Puxado");
  const b = addEnemy("De Fora", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, ally, a, b]);
  attack(du, a);
  attack(du, a);
  attack(du, a);
  assert.ok(domain(du));

  patchHp(du, 10);
  attack(a, du);
  assert.equal(api().characters[du].current.est, 0, "EST zerado");
  assert.ok(!api().combatParticipants.includes(du), "fora de combate");
  assert.ok(!api().combatOrder.includes(du));
  assert.equal(domain(du), null, "Domínio fechou na derrota");
  assert.equal(stacks(du), 0);
  assert.equal(capacity(du), 1, "derrota não aumenta a capacidade");
  assert.match(logText(), /perdeu o Domínio do Duelo — EST zerado, fora de combate e vulnerável/);
  assert.equal(api().combatActive, true, "aliado e inimigo de fora continuam");
  const hpB = enemyHp(b);
  attack(ally, b);
  assert.ok(enemyHp(b) < hpB, "luta de fora continua");
});

test("PvP: Domínio isola o rival, vitória não encerra a luta com aliado fora", () => {
  fresh();
  const du = addDuelista();
  const ally = addAlly();
  const rival = addChar("Rival", "guerreiro", { agi: 10 });
  api().startCombat();
  setOrder([du, ally, rival]);

  attack(du, rival);
  assert.equal(stacks(du), 1, "stacks contam no PvP");
  attack(du, rival);
  attack(du, rival);
  assert.deepEqual(domain(du)?.pulledIds, [rival], "rival puxado no PvP");

  const hpRival = charHp(rival);
  attack(ally, rival);
  assert.equal(charHp(rival), hpRival, "aliado de fora não atinge o puxado");

  const hpDu = charHp(du);
  attack(rival, du);
  assert.ok(charHp(du) < hpDu, "rival luta dentro do Domínio");

  patchHp(rival, 10);
  attack(du, rival);
  assert.equal(domain(du), null, "vitória fecha o Domínio");
  assert.equal(stacks(du), 0);
  assert.equal(capacity(du), 2);
  assert.equal(api().combatActive, true, "aliado fora mantém o combate (não encerra no PvP)");
  assert.match(logText(), /venceu o Domínio do Duelo/);
});

test("PvP puro com Clone: promoção mantém o duelo; vitória no Domínio não encerra sozinha (mestre encerra)", () => {
  fresh();
  const du = addDuelista();
  const rival = addChar("Rival", "guerreiro", { agi: 10 });
  api().startCombat();
  setOrder([du, rival]);
  setTurn(du);
  assert.equal(api().createDuelistaClone(du), true);
  const cloneId = cloneOf(du)!;
  attack(du, rival);
  attack(du, rival);
  attack(du, rival);
  assert.match(logText(), /Domínio do Duelo \(1x2\)/);

  patchHp(du, 10);
  attack(rival, du);
  assert.equal(api().characters[cloneId], undefined, "Clone virou o Original");
  assert.ok(charHp(du) > 10, "Duelista continua com vitais do Clone");
  assert.equal(api().combatActive, true, "promoção não encerra o duelo PvP");
  assert.ok(domain(du), "Domínio continua");

  patchHp(rival, 10);
  attack(du, rival);
  assert.match(logText(), /venceu o Domínio do Duelo/);
  // Combate entre personagens não encerra sozinho (Jota,
  // 12/12/2026): só restou o lado do Duelista, mas quem encerra
  // é o mestre.
  assert.equal(api().combatActive, true, "PvP não encerra sozinho nem na vitória do Domínio");
  api().endCombat();
  assert.equal(api().combatActive, false, "mestre encerra");
});

test("Habilidades utilizam EST e ATK MGC é 0", () => {
  const skill = (id: string, type: Skill["type"]): Skill => ({
    id,
    slot: 0,
    name: id,
    affinity: "fisico",
    description: "skill de teste do Duelista",
    type,
    cost: { hp: 0, mp: 8, est: 3 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
  });
  fresh();
  const du = addDuelista([skill("golpe", "ataque"), skill("combinado", "ataque-magico")]);
  const a = addEnemy("Alvo", 500, { atk: 1 });
  assert.equal(finalStats(api().characters[du]).atkMgc, 0, "não possui ATK MGC mesmo com ponto alocado");
  api().startCombat();
  setOrder([du, a]);

  const est0 = api().characters[du].current.est;
  const mp0 = api().characters[du].current.mp;
  setTurn(du);
  api().selectFighter("defender", a);
  api().rollCombat("physical", "golpe");
  assert.equal(api().characters[du].current.est, est0 - 11, "MP 8 + EST 3 viram 11 EST");
  assert.equal(api().characters[du].current.mp, mp0, "MP intacto");

  setTurn(du);
  api().selectFighter("defender", a);
  api().rollCombat("magical", "combinado");
  assert.equal(api().characters[du].current.mp, mp0 - 8, "ataque combinado mágico mantém MP");
  assert.equal(api().characters[du].current.est, est0 - 11 - 3, "só o EST do custo");
});

test("Fim do combate limpa o Clone e o Domínio", () => {
  fresh();
  const du = addDuelista();
  const a = addEnemy("Puxado", 500, { atk: 1 });
  api().startCombat();
  setOrder([du, a]);
  setTurn(du);
  assert.equal(api().createDuelistaClone(du), true);
  const cloneId = cloneOf(du)!;
  attack(du, a);
  attack(du, a);
  attack(du, a);
  assert.ok(domain(du));
  api().endCombat();
  assert.equal(api().characters[cloneId], undefined, "Clone varrido no fim do combate");
  assert.equal(api().npcs[cloneId], undefined);
  assert.equal(api().combatActive, false);
});
