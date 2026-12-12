/**
 * Testes da LIGAÇÃO do Xamã na loja (store.ts) — Pacto dos Espíritos.
 *
 * Desenho do Jota (12/12/2026, ajuste do mesmo dia): a escolha do
 * espírito NÃO é permanente na ficha. Quando a batalha começa, quem
 * controla o Xamã escolhe 1 dos 3 espíritos no painel de combate
 * (chooseXamaSpirit); o escolhido fica travado até o fim da batalha,
 * reseta com o estado de combate e na batalha seguinte escolhe de
 * novo. Sem escolha feita na batalha, nenhum ramo fica ativo — nem
 * mesmo com o campo antigo `xamaSpirit` salvo na ficha (legado
 * ignorado). Fera/Guardião nos resolvers ficam em scripts/xama.test.mjs;
 * aqui entram o ciclo de vida da escolha e a Fúria Elemental/Fera no
 * rollCombat.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts),
 * mesmo padrão dos testes do Runomante (store-runomante.test.ts).
 * Dado determinístico: os D20s sempre dão 11 (0,50–0,54 → 1+floor(r*20)
 * = 11); no empate, o desempate mágico favorece o Xamã (ATK MGC alocado
 * > RES 0 do alvo) → acerto sempre. Os 5 valores diferentes evitam
 * colisão total nos ids (o `uid` da loja usa Math.random). Para comparar
 * dano com/sem espírito, o índice do dado é zerado entre os cenários.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import type { Character, Skill, XamaSpirit } from "../data/types.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
Math.random = () => dice[di++ % dice.length];

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  api().resetAll();
  api().setRole("mestre");
}

function makeSkill(
  id: string,
  affinity: Skill["affinity"],
  type: Skill["type"],
): Skill {
  return {
    id,
    slot: 0,
    name: id,
    affinity,
    description: "skill de teste do Xamã",
    type,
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
}

/** `legacySpirit` simula ficha salva antiga (campo permanente) — deve ser ignorado. */
function addXama(legacySpirit?: XamaSpirit, name = "Xamã"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "xama",
    affinityId: "fogo",
  });
  // ATK MGC 8 alocado: no desempate mágico (D20s empatados em 11 pelo
  // dado fixo) o Xamã vence o RES do alvo e acerta sempre — mesmo
  // padrão do teste do Runomante.
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 20, atkMgc: 8 },
    xamaSpirit: legacySpirit,
    skills: [
      makeSkill("xama-fogo-magica", "fogo", "ataque-magico"),
      makeSkill("xama-fogo-fisica", "fogo", "ataque"),
      makeSkill("xama-fisico-magica", "fisico", "ataque-magico"),
    ],
  });
  return ch.id;
}

function addTarget(name = "Alvo"): string {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, hp: 300, agi: 10 } });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", currentHp = 200): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 200, mp: 0, est: 0, san: 50, atk: 1, atkMgc: 0, def: 0, res: 0, agi: 1, int: 0 },
    current: { hp: currentHp, mp: 0, est: 0, san: 50 },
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

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

function spiritEntry(id: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === id && e.id === "class:xama:espirito",
  );
}

test("fora de combate não escolhe — e nada é salvo na ficha", () => {
  fresh();
  const xama = addXama();
  assert.equal(api().chooseXamaSpirit(xama, "fera"), false);
  assert.equal(spiritEntry(xama), undefined);
  assert.equal(api().characters[xama].xamaSpirit, undefined);
});

test("escolha no início da batalha ativa o ramo (sem tocar na ficha)", () => {
  fresh();
  const xama = addXama();
  addEnemy();
  api().startCombat();
  assert.ok(api().combatParticipants.includes(xama));
  // Aviso no log de início para a escolha não passar batida.
  assert.match(logText(), /Pacto dos Espíritos — escolha o espírito no painel de combate/);
  assert.equal(spiritEntry(xama), undefined);
  assert.equal(api().chooseXamaSpirit(xama, "elemental"), true);
  assert.equal(spiritEntry(xama)?.meta?.spirit, "elemental");
  assert.match(logText(), /Elemental — Fúria Elemental escolhido para esta batalha/);
  // Nada permanente: a ficha continua sem espírito salvo.
  assert.equal(api().characters[xama].xamaSpirit, undefined);
});

test("troca durante a batalha é bloqueada (travado até o fim)", () => {
  fresh();
  const xama = addXama();
  addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "fera"), true);
  assert.equal(api().chooseXamaSpirit(xama, "guardiao"), false);
  assert.equal(api().chooseXamaSpirit(xama, "elemental"), false);
  assert.equal(spiritEntry(xama)?.meta?.spirit, "fera");
});

test("fim da batalha reseta; na próxima escolhe outro espírito", () => {
  fresh();
  const xama = addXama();
  addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "fera"), true);
  api().endCombat();
  assert.equal(api().combatActive, false);
  assert.equal(spiritEntry(xama), undefined);
  // Próxima batalha: escolha nova, outro espírito.
  addEnemy();
  api().startCombat();
  assert.equal(spiritEntry(xama), undefined);
  assert.equal(api().chooseXamaSpirit(xama, "guardiao"), true);
  assert.equal(spiritEntry(xama)?.meta?.spirit, "guardiao");
});

test("chooseXamaSpirit ignora quem não é Xamã ou não está na batalha", () => {
  fresh();
  const xama = addXama();
  const target = addTarget();
  addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(target, "fera"), false);
  assert.equal(spiritEntry(target), undefined);
  // Xamã fora dos participantes também não escolhe.
  const fora = addXama(undefined, "Xamã de fora");
  assert.ok(!api().combatParticipants.includes(fora));
  assert.equal(api().chooseXamaSpirit(fora, "fera"), false);
  assert.equal(spiritEntry(fora), undefined);
  assert.ok(api().combatParticipants.includes(xama));
});

test("Fúria Elemental: +20% na skill mágica de afinidade (loja, PvE)", () => {
  // Com espírito Elemental escolhido nesta batalha.
  fresh();
  const xama = addXama();
  const enemy = addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "elemental"), true);
  advanceTo(xama);
  api().selectFighter("defender", enemy);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  di = 0;
  api().rollCombat("magical", "xama-fogo-magica");
  const lossWith = hpBefore - api().combatEnemies[enemy].current.hp;
  assert.match(logText(), /Fúria Elemental \+20%/);
  assert.ok(lossWith > 0);

  // Controle: sem escolha na batalha — mesmo com o campo antigo salvo
  // na ficha (legado ignorado), nenhum bônus.
  fresh();
  const xama2 = addXama("elemental");
  const enemy2 = addEnemy();
  api().startCombat();
  advanceTo(xama2);
  api().selectFighter("defender", enemy2);
  const hpBefore2 = api().combatEnemies[enemy2].current.hp;
  di = 0;
  api().rollCombat("magical", "xama-fogo-magica");
  const lossWithout = hpBefore2 - api().combatEnemies[enemy2].current.hp;
  assert.doesNotMatch(logText(), /Fúria Elemental \+20%/);
  assert.ok(lossWithout > 0);
  assert.equal(lossWith, Math.round(lossWithout * 1.2));
});

test("Fúria Elemental: +20% na skill mágica de afinidade (loja, PvP)", () => {
  fresh();
  const xama = addXama();
  const target = addTarget();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "elemental"), true);
  advanceTo(xama);
  api().selectFighter("defender", target);
  const hpBefore = api().characters[target].current.hp;
  di = 0;
  api().rollCombat("magical", "xama-fogo-magica");
  const lossWith = hpBefore - api().characters[target].current.hp;
  assert.match(logText(), /Fúria Elemental \+20%/);

  fresh();
  const xama2 = addXama();
  const target2 = addTarget();
  api().startCombat();
  advanceTo(xama2);
  api().selectFighter("defender", target2);
  const hpBefore2 = api().characters[target2].current.hp;
  di = 0;
  api().rollCombat("magical", "xama-fogo-magica");
  const lossWithout = hpBefore2 - api().characters[target2].current.hp;
  assert.doesNotMatch(logText(), /Fúria Elemental \+20%/);
  assert.equal(lossWith, Math.round(lossWithout * 1.2));
});

test("Fúria Elemental não vale em skill física nem de afinidade física", () => {
  fresh();
  const xama = addXama();
  const enemy = addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "elemental"), true);
  advanceTo(xama);
  api().selectFighter("defender", enemy);
  api().rollCombat("physical", "xama-fogo-fisica");
  assert.doesNotMatch(logText(), /Fúria Elemental \+20%/);
  api().rollCombat("magical", "xama-fisico-magica");
  assert.doesNotMatch(logText(), /Fúria Elemental \+20%/);
});

test("Fera: +30% contra inimigo com ≤50% HP (loja, PvE); sem escolha, sem bônus", () => {
  // Inimigo com 100/200 HP = 50% → Instinto Predador dispara.
  fresh();
  const xama = addXama();
  const enemy = addEnemy("Eco Oco", 100);
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "fera"), true);
  advanceTo(xama);
  api().selectFighter("defender", enemy);
  const hpBefore = api().combatEnemies[enemy].current.hp;
  di = 0;
  api().rollCombat("physical");
  const lossWith = hpBefore - api().combatEnemies[enemy].current.hp;
  assert.match(logText(), /Instinto Predador \+30%/);
  assert.ok(lossWith > 0);

  fresh();
  const xama2 = addXama();
  const enemy2 = addEnemy("Eco Oco", 100);
  api().startCombat();
  advanceTo(xama2);
  api().selectFighter("defender", enemy2);
  const hpBefore2 = api().combatEnemies[enemy2].current.hp;
  di = 0;
  api().rollCombat("physical");
  const lossWithout = hpBefore2 - api().combatEnemies[enemy2].current.hp;
  assert.doesNotMatch(logText(), /Instinto Predador/);
  assert.ok(lossWithout > 0);
  assert.equal(lossWith, Math.round(lossWithout * 1.3));
});

test("nada permanente na ficha: batalha inteira sem escrever xamaSpirit", () => {
  fresh();
  const xama = addXama("fera"); // ficha antiga com campo legado
  addEnemy();
  api().startCombat();
  assert.equal(api().chooseXamaSpirit(xama, "guardiao"), true);
  api().endCombat();
  // O campo legado nem é lido nem reescrito pela escolha da batalha.
  assert.equal((api().characters[xama] as Character).xamaSpirit, "fera");
});
