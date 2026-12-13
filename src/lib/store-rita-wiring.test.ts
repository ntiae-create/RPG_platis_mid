/**
 * Testes da LIGAÇÃO da Rita na loja (store.ts) — Chamado Temporal.
 *
 * Cobre os pontos 1–4 e 6 da integração; o ponto 5 (Decreto Futuro) e a
 * parte manual do ponto 6 ficam documentados no STORE-WIRING-REPORT.md
 * (não há onde automatizar sem inventar um sistema novo).
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts).
 * Dado fixo (Math.random = 0.5) para as rolagens do combate.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import {
  RITA_ENTRY_CRONICA,
  RITA_ENTRY_PARADOXO,
  RITA_PORTRAIT,
  findRitaId,
  isSpecialRita,
} from "./special-characters/rita-summon.ts";
import { applyDamage } from "./combat.ts";
import { ritaKit } from "../data/character-kits/rita.ts";
import type { Character } from "../data/types.ts";
import type { PassiveCombatState } from "./passives/types.ts";

// Dado determinístico, mas variando (o `uid` da loja usa Math.random:
// um stub constante faria todos os ids colidirem).
let seed = 123456789;
Math.random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

const api = () => usePlatis.getState();

function fresh(): void {
  api().resetAll();
  api().setRole("mestre");
}

function addAlly(
  name: string,
  raceId: string,
  classId: string,
  affinityId: Character["affinityId"],
  agi: number,
): string {
  const ch = createCharacter({ name, gender: "masculino", raceId, classId, affinityId });
  api().addCharacter({ ...ch, allocated: { ...ch.allocated, agi } });
  return ch.id;
}

function addEnemy(name = "Eco Oco", agi = 5): string {
  api().addCombatEnemy({
    name,
    kind: "monster",
    level: 1,
    stats: { hp: 50, mp: 0, est: 0, san: 50, atk: 5, atkMgc: 0, def: 0, res: 0, agi, int: 0 },
    current: { hp: 50, mp: 0, est: 0, san: 50 },
    skills: [],
  });
  const ids = Object.keys(api().combatEnemies);
  return ids[ids.length - 1];
}

/** Batalha com Aldo (agi 20, age primeiro), Bia (agi 10) e um inimigo. */
function startBattle(): { a: string; b: string; enemy: string } {
  const a = addAlly("Aldo", "humano", "guerreiro", "fogo", 20);
  const b = addAlly("Bia", "elfo", "mago", "luz", 10);
  const enemy = addEnemy();
  // Skill aprovada e grátis para o Aldo — a Crônica só conta skill, não ataque básico.
  const chA = api().characters[a];
  api().patchCharacter(a, {
    skills: [
      {
        ...chA.skills[0],
        name: "Golpe Teste",
        type: "ataque",
        target: "unico",
        range: 6,
        cost: { hp: 0, mp: 0, est: 0 },
        status: "approved",
      },
      ...chA.skills.slice(1),
    ],
  });
  api().startCombat();
  assert.equal(api().combatActive, true);
  assert.equal(api().attackerId, a);
  return { a, b, enemy };
}

function ritaId(): string | null {
  return findRitaId(api().combatParticipants.map((id) => api().characters[id]));
}

function cronicaEntry(rid: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === rid && e.id === RITA_ENTRY_CRONICA,
  );
}

function paradoxoEntry(rid: string) {
  return api().combatPassiveState.entries.find(
    (e) => e.characterId === rid && e.id === RITA_ENTRY_PARADOXO,
  );
}

function logText(): string {
  return api().combatLog.map((l) => l.text).join("\n");
}

test("summon registra participação, arma as passivas e só vale 1x por batalha", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  const rita = api().characters[rid];
  assert.equal(rita.name, "Rita");
  // Chronums/Atemporal não estão no catálogo: sem o `allocated` da
  // invocação ela nasceria com 0 de HP. O summon usa os stats da Rita.
  assert.equal(finalStats(rita).hp, 70);
  assert.equal(rita.current.hp, 70);
  assert.equal(finalStats(rita).mp, 65);
  assert.equal(api().ritaSummonDay.participations, 1);
  assert.equal(api().ritaBattle?.summonedThisBattle, true);
  assert.equal(api().ritaBattle?.turnsRemaining, 3);
  const cronica = cronicaEntry(rid);
  assert.ok(cronica);
  assert.equal(cronica.stacks, 0);
  assert.equal(cronica.maxStacks, 6);
  const paradoxo = paradoxoEntry(rid);
  assert.ok(paradoxo);
  assert.equal(paradoxo.meta.armed, true);
  assert.equal(paradoxo.meta.used, false);
  assert.match(logText(), /Chamado Temporal — fica por 3 turnos \(participação 1\/3 hoje\)/);
  // 1x por batalha.
  assert.equal(api().summonRita(), false);
  assert.equal(api().ritaSummonDay.participations, 1);
});

test("4ª invocação no mesmo dia é negada (máx. 3 participações/dia)", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  api().endCombat();
  api().startCombat();
  assert.equal(api().summonRita(), true);
  api().endCombat();
  api().startCombat();
  assert.equal(api().summonRita(), true);
  assert.equal(api().ritaSummonDay.participations, 3);
  api().endCombat();
  api().startCombat();
  assert.equal(api().summonRita(), false);
  assert.equal(api().ritaSummonDay.participations, 3);
  assert.match(logText(), /Chamado Temporal esgotado hoje/);
});

test("Rita some do combate após 3 turnos", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  let ritaTurns = 0;
  let guard = 0;
  while (api().combatParticipants.includes(rid) && guard++ < 40) {
    if (api().attackerId === rid) ritaTurns++;
    api().nextTurn();
  }
  assert.equal(ritaTurns, 3);
  assert.ok(!api().combatParticipants.includes(rid));
  assert.ok(!api().combatOrder.includes(rid));
  assert.equal(api().combatActive, true);
  assert.match(logText(), /Rita desaparece — o Chamado Temporal terminou \(3 turnos\)/);
});

test("Crônica conta quando aliado usa skill; Ascensão desconta o MP da skill da Rita", () => {
  fresh();
  const { a, enemy } = startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  // Aldo usa a skill no inimigo → +1 Crônica.
  api().selectFighter("defender", enemy);
  api().rollCombat("physical", api().characters[a].skills[0].id);
  assert.equal(cronicaEntry(rid)?.stacks, 1);
  // Avança até a vez da Rita: no início do turno dela a Crônica vira Ascensão.
  let guard = 0;
  while (api().attackerId !== rid && guard++ < 20) api().nextTurn();
  assert.equal(api().attackerId, rid);
  assert.equal(cronicaEntry(rid)?.stacks, 0);
  assert.equal(cronicaEntry(rid)?.meta.ascensao, 1);
  // Rita usa Aceleração Temporal (3 MP) no Aldo; a Ascensão absorve 1 MP.
  assert.equal(api().characters[rid].current.mp, 65);
  api().selectFighter("defender", a);
  api().rollCombat("magical", "kit:rita-aceleracao-temporal");
  assert.equal(api().characters[rid].current.mp, 63);
  assert.equal(cronicaEntry(rid)?.meta.ascensao, 0);
  // A própria skill dela não gera Crônica.
  assert.equal(cronicaEntry(rid)?.stacks, 0);
  assert.match(logText(), /Ascensão Cronal absorveu 1 MP do custo de Aceleração Temporal/);
});

test("Paradoxo Temporal salva aliado com 25% do HP (loja e applyDamage)", () => {
  // Via applyDamage (dano letal no combate): 1x por batalha.
  const state: PassiveCombatState = { entries: [] };
  const fakeRita = {
    id: "rita-1",
    name: "Rita",
    raceId: "humano",
    classId: "mago",
    brasaoXp: 0,
    allocated: {},
  } as unknown as Character;
  ritaKit.onCombatStart?.({
    self: fakeRita,
    allyIds: ["rita-1", "vitima-1"],
    passiveState: state,
    applyStatus: () => {},
    log: () => {},
  });
  const victim = createCharacter({
    name: "Vitima",
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  const maxHp = finalStats(victim).hp;
  // applyDamage é puro: devolve o personagem atualizado em `saved.ch`,
  // sem mutar o original.
  const saved = applyDamage(victim, 999, { paradoxo: { state, ritaId: "rita-1" } });
  assert.equal(saved.paradoxoSaved, true);
  assert.equal(saved.ch.current.hp, Math.max(1, Math.floor((maxHp * 25) / 100)));
  const again = applyDamage(saved.ch, 999, { paradoxo: { state, ritaId: "rita-1" } });
  assert.equal(again.paradoxoSaved, false);
  assert.equal(again.ch.current.hp, 0);

  // Via loja (o mestre aplica na mão quando o dano não passa por applyDamage).
  fresh();
  const { b } = startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  const maxHpB = finalStats(api().characters[b]).hp;
  api().patchCharacter(b, { current: { ...api().characters[b].current, hp: 1 } });
  api().tryRitaParadoxo(b);
  assert.equal(
    api().characters[b].current.hp,
    Math.max(1, Math.floor((maxHpB * 25) / 100)),
  );
  assert.equal(paradoxoEntry(rid)?.meta.used, true);
  // Segunda vez não salva de novo.
  api().patchCharacter(b, { current: { ...api().characters[b].current, hp: 1 } });
  api().tryRitaParadoxo(b);
  assert.equal(api().characters[b].current.hp, 1);
  // A própria Rita não é salva pelo próprio Paradoxo.
  api().patchCharacter(rid, { current: { ...api().characters[rid].current, hp: 1 } });
  api().tryRitaParadoxo(rid);
  assert.equal(api().characters[rid].current.hp, 1);
});

test("botão liberado: jogador invoca a Rita, limites continuam", () => {
  fresh();
  // Fora de combate continua negado, para qualquer papel.
  assert.equal(api().summonRita(), false);
  startBattle();
  api().setRole("jogador");
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  const rita = api().characters[rid];
  assert.equal(rita.gender, "feminino");
  assert.equal(rita.image, RITA_PORTRAIT);
  assert.equal(rita.raceId, "chronums");
  assert.equal(rita.classId, "atemporal");
  // 1x por batalha continua valendo para o jogador.
  assert.equal(api().summonRita(), false);
  assert.equal(api().ritaSummonDay.participations, 1);
});

test("NPC Rita antigo/genérico ganha retrato e identidade dela ao ser invocado", () => {
  fresh();
  startBattle();
  const generic = createCharacter({
    name: "Rita",
    gender: "masculino",
    raceId: "humano",
    classId: "mago",
    affinityId: "luz",
  });
  usePlatis.setState((s) => ({
    npcs: { ...s.npcs, [generic.id]: { ...generic, image: "/portraits/humano_masculino.jpg" } },
  }));
  assert.equal(api().summonRita(), true);
  const rita = api().characters[generic.id];
  assert.equal(rita.gender, "feminino");
  assert.equal(rita.image, RITA_PORTRAIT);
  assert.equal(rita.raceId, "chronums");
  assert.equal(rita.classId, "atemporal");
  assert.ok(rita.current.hp > 0);
});

test("isSpecialRita: só a Rita especial, player chamado Rita não é escondido", () => {
  assert.equal(isSpecialRita({ name: "Rita", raceId: "chronums", classId: "atemporal" }), true);
  assert.equal(isSpecialRita({ name: "Rita", image: RITA_PORTRAIT }), true);
  assert.equal(isSpecialRita({ name: "Rita", image: "/portraits/rita.jpg" }), true);
  assert.equal(isSpecialRita({ name: "Rita", raceId: "humano", classId: "mago" }), false);
  assert.equal(isSpecialRita({ name: "Aldo", raceId: "chronums", classId: "atemporal" }), false);
  assert.equal(isSpecialRita(null), false);
  assert.equal(isSpecialRita(undefined), false);
});

test("Rita invocada está no combate, mas não é selecionável nem ocupa slot", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  // Dentro do combate ela aparece normalmente (participante/token/card).
  assert.ok(api().combatParticipants.includes(rid));
  assert.ok(api().characters[rid]);
  // Não ocupa slot da party.
  assert.ok(!api().slots.includes(rid));
  // Não é selecionável para aliados nem inimigos.
  const participantsBefore = [...api().combatParticipants];
  api().addNpcToCombat(rid);
  assert.deepEqual(api().combatParticipants, participantsBefore);
  api().addNpcAsEnemy(rid);
  assert.ok(
    !Object.values(api().combatEnemies).some((e) => e.name === "Rita"),
    "Rita não entra como inimigo",
  );
});

test("depois dos 3 turnos a Rita some sem deixar personagem para trás", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  for (let i = 0; i < 3; i++) {
    usePlatis.setState({ attackerId: rid });
    api().nextTurn();
  }
  assert.ok(!api().combatParticipants.includes(rid), "fora dos participantes");
  assert.equal(api().characters[rid], undefined, "fora de characters");
  assert.equal(api().npcs[rid], undefined, "fora de npcs (lista nenhuma)");
  assert.ok(!api().combatNpcIds.includes(rid));
  // Limites intactos: participação contou 1x hoje.
  assert.equal(api().ritaSummonDay.participations, 1);
});

test("fim do combate varre a Rita; próxima batalha invoca de novo", () => {
  fresh();
  startBattle();
  assert.equal(api().summonRita(), true);
  const rid = ritaId();
  assert.ok(rid);
  api().endCombat();
  assert.equal(api().characters[rid], undefined);
  assert.equal(api().npcs[rid], undefined);
  assert.equal(api().ritaSummonDay.participations, 1);
  // Nova batalha: Chamado funciona de novo (2ª participação do dia).
  api().startCombat();
  assert.equal(api().combatActive, true);
  assert.equal(api().summonRita(), true);
  assert.ok(ritaId());
  assert.equal(api().ritaSummonDay.participations, 2);
});

test("Rita salva de antes é varrida no início do combate e não é selecionável", () => {
  fresh();
  const saved = createCharacter({
    name: "Rita",
    gender: "feminino",
    raceId: "chronums",
    classId: "atemporal",
    affinityId: "luz",
  });
  const savedRita = { ...saved, image: RITA_PORTRAIT, current: { hp: 70, mp: 65, est: 55, san: 100 } };
  usePlatis.setState((s) => ({
    npcs: { ...s.npcs, [savedRita.id]: structuredClone(savedRita) },
    characters: { ...s.characters, [savedRita.id]: structuredClone(savedRita) },
  }));
  // Nem antes da batalha ela é selecionável para um dos lados.
  api().addNpcToCombat(savedRita.id);
  assert.ok(!api().combatParticipants.includes(savedRita.id));
  api().addNpcAsEnemy(savedRita.id);
  assert.ok(!Object.values(api().combatEnemies).some((e) => e.name === "Rita"));
  startBattle();
  assert.equal(api().npcs[savedRita.id], undefined, "varrida de npcs");
  assert.equal(api().characters[savedRita.id], undefined, "varrida de characters");
  assert.ok(!api().combatParticipants.includes(savedRita.id));
});
