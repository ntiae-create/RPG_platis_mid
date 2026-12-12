/**
 * Testes do fim de combate e do 0 HP fora da batalha (12/12/2026).
 *
 * Bug relatado pelo Jota: personagem atacando player encerrava o
 * combate na primeira queda, com a mensagem errada ("todos os
 * inimigos foram derrotados") — num combate sem inimigos,
 * remainingEnemies era 0 desde o início.
 *
 * Desenho decidido pelo Jota (12/12/2026):
 * - Combate entre personagens NÃO encerra sozinho; quem encerra é
 *   o mestre (endCombat). Encerramento automático só quando os
 *   dois lados tinham participantes e um caiu por completo, com a
 *   mensagem do lado que caiu.
 * - Player com 0 HP não participa do combate: não age, não pode
 *   ser alvo de ataque, não conta como participante ativo, e quem
 *   começa com 0 HP já entra sem participar. Continua presente
 *   como caído curável/revivível: cura que levanta (HP > 0) o
 *   coloca de volta na batalha.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos
 * .ts), mesmo padrão dos testes do Necromante. Dado determinístico:
 * D20 sempre 11; empate resolvido por ATK > DEF.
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
    name, gender: "masculino", raceId: "humano", classId, affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 10, atk: 20, hp: 300, ...allocated },
    skills,
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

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

function setHp(id: string, hp: number): void {
  const ch = api().characters[id];
  api().patchCharacter(id, { current: { ...ch.current, hp } });
}

function setTurn(id: string): void {
  const idx = api().combatOrder.indexOf(id);
  assert.ok(idx >= 0, "ator está na ordem de combate");
  usePlatis.setState({ attackerId: id, combatTurnIndex: idx, pendingCounter: null });
}

function attack(attackerId: string, defenderId: string, skillId?: string): void {
  setTurn(attackerId);
  api().selectFighter("defender", defenderId);
  api().rollCombat("physical", skillId);
}

const logText = () => api().combatLog.map((l) => l.text).join("\n");
const hpOf = (id: string) => api().characters[id].current.hp;

function healSkill(): Skill {
  return {
    id: "cura-teste",
    slot: 0,
    name: "Cura de Teste",
    affinity: "luz",
    description: "cura 50% do HP máximo do alvo",
    type: "heal",
    cost: { hp: 0, mp: 0, est: 0 },
    target: "unico",
    areaCount: 0,
    areaSquares: 0,
    direction: "cima",
    range: 5,
    duration: 0,
    cooldown: 0,
    status: "approved",
    effects: [{ effectId: "heal", target: "defender", percent: 50, chance: 100 }],
  };
}

test("(a) PvP personagem x personagem NÃO encerra sozinho quando um cai; mestre encerra", () => {
  fresh();
  const a = addChar("Atacante", "guerreiro", { agi: 30, atk: 100 });
  const b = addChar("Defensor", "guerreiro", { agi: 20 });
  api().startCombat();
  assert.equal(api().combatActive, true);

  setHp(b, 10);
  attack(a, b);
  assert.ok(hpOf(b) <= 0, "defensor caiu");
  assert.equal(api().combatActive, true, "combate entre personagens continua");
  assert.ok(!logText().includes("Combate encerrado"), "sem mensagem de encerramento");
  assert.ok(!api().combatParticipants.includes(b), "caído fora dos participantes");
  assert.ok(!api().combatOrder.includes(b), "caído fora da ordem de turnos");

  api().endCombat();
  assert.equal(api().combatActive, false, "mestre encerra quando quer");
});

test("(b) PvE: inimigos caem → encerra com mensagem de vitória", () => {
  fresh();
  const a = addChar("Herói", "guerreiro", { agi: 30, atk: 100 });
  const enemy = addEnemy("Monstro", 5);
  api().startCombat();

  attack(a, enemy);
  assert.ok(api().combatEnemies[enemy].current.hp <= 0, "inimigo caiu");
  assert.equal(api().combatActive, false, "combate encerrou");
  assert.ok(
    logText().includes("Combate encerrado: todos os inimigos foram derrotados."),
    "mensagem do lado que caiu (inimigos)",
  );
});

test("(b) PvE: players caem → encerra com mensagem de derrota", () => {
  fresh();
  const a = addChar("Herói", "guerreiro", { agi: 30 });
  const enemy = addEnemy("Monstro Forte", 200, { atk: 100, agi: 20 });
  api().startCombat();

  setHp(a, 10);
  attack(enemy, a);
  assert.ok(hpOf(a) <= 0, "player caiu");
  assert.equal(api().combatActive, false, "combate encerrou");
  assert.ok(
    logText().includes("Combate encerrado: todos os jogadores foram derrotados."),
    "mensagem do lado que caiu (jogadores)",
  );
});

test("(c) 0 HP não age e não pode ser alvo de ataque; seleção/toggle não recolocam o caído", () => {
  fresh();
  const a = addChar("Atacante", "guerreiro", { agi: 30, atk: 100 });
  const b = addChar("Defensor", "guerreiro", { agi: 20 });
  const c = addChar("Terceiro", "guerreiro", { agi: 10 });
  api().startCombat();

  setHp(b, 10);
  attack(a, b);
  assert.ok(hpOf(b) <= 0, "defensor caiu");
  assert.equal(api().combatActive, true);

  // Caído selecionado como atacante: não age, ninguém perde HP.
  const hpA = hpOf(a);
  api().selectFighter("attacker", b);
  assert.ok(!api().combatParticipants.includes(b), "selecionar caído não o recoloca");
  api().selectFighter("defender", a);
  api().rollCombat("physical");
  assert.equal(hpOf(a), hpA, "caído não causou dano");
  assert.ok(logText().includes("não participa do combate"), "log explica a barra");

  // Ataque contra o caído: barrado, sem dano e sem encerrar nada.
  setTurn(a);
  api().selectFighter("defender", b);
  assert.ok(!api().combatParticipants.includes(b), "mirar no caído não o recoloca");
  api().rollCombat("physical");
  assert.equal(hpOf(b), 0, "caído não tomou dano");
  assert.ok(logText().includes("não pode ser alvo de ataque"), "log explica a barra");
  assert.equal(api().combatActive, true, "combate segue para os vivos");

  // Toggle manual também não coloca caído na batalha.
  api().toggleCombatParticipant(b);
  assert.ok(!api().combatParticipants.includes(b), "toggle não adiciona caído");

  // O terceiro, vivo, continua participando normalmente.
  assert.ok(api().combatParticipants.includes(c));
});

test("(d) cura levanta o caído e ele volta a participar (sem dano da rolagem de suporte)", () => {
  fresh();
  const a = addChar("Atacante", "guerreiro", { agi: 30, atk: 100 });
  const b = addChar("Aliado", "guerreiro", { agi: 20 });
  const healer = addChar("Curandeiro", "clerigo", { agi: 25 }, [healSkill()]);
  api().startCombat();

  setHp(b, 10);
  attack(a, b);
  assert.ok(hpOf(b) <= 0, "aliado caiu");
  assert.ok(!api().combatParticipants.includes(b));

  const maxHp = finalStats(api().characters[b]).hp;
  const expectedHeal = Math.ceil(maxHp * 50 / 100);
  attack(healer, b, "cura-teste");
  assert.equal(hpOf(b), expectedHeal, "curou sem tomar dano da rolagem de suporte");
  assert.ok(api().combatParticipants.includes(b), "voltou aos participantes");
  assert.ok(api().combatOrder.includes(b), "voltou à ordem de turnos");
  assert.ok(logText().includes("voltou ao combate"), "log registra a volta");
  assert.equal(api().combatActive, true, "PvP segue sem encerrar sozinho");

  // De volta à batalha, pode ser alvo de novo.
  const hpBefore = hpOf(b);
  attack(a, b);
  assert.ok(hpOf(b) < hpBefore, "voltou a poder ser atacado");
});

test("(e) quem começa o combate com 0 HP já entra sem participar", () => {
  fresh();
  const a = addChar("Atacante", "guerreiro", { agi: 30, atk: 100 });
  const b = addChar("Defensor", "guerreiro", { agi: 20 });
  const fallen = addChar("Caído de Antes", "guerreiro", { agi: 25 });
  setHp(fallen, 0);

  api().startCombat();
  assert.equal(api().combatActive, true, "combate começa com os vivos");
  assert.ok(!api().combatParticipants.includes(fallen), "0 HP fora dos participantes");
  assert.ok(!api().combatOrder.includes(fallen), "0 HP fora da ordem de turnos");
  assert.ok(!(fallen in api().combatPositions), "0 HP sem casa no grid");

  // Nem age nem é alvo.
  const hpA = hpOf(a);
  api().selectFighter("attacker", fallen);
  api().selectFighter("defender", a);
  api().rollCombat("physical");
  assert.equal(hpOf(a), hpA, "quem entrou caído não age");

  setTurn(a);
  api().selectFighter("defender", fallen);
  api().rollCombat("physical");
  assert.equal(hpOf(fallen), 0, "quem entrou caído não é alvo");
  assert.ok(!api().combatParticipants.includes(fallen), "continua fora da batalha");

  // E a luta dos vivos segue: B cai e o PvP não encerra sozinho.
  setHp(b, 10);
  attack(a, b);
  assert.ok(hpOf(b) <= 0);
  assert.equal(api().combatActive, true);
});
