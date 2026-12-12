/**
 * Testes do desbloqueio e mudança de raças (desenho do Jota,
 * 12/12/2026): 25 raças em tiers, 5 iniciais livres; cada raça
 * bloqueada pede 3 itens específicos dela — juntou os 3,
 * desbloqueia na conta do player e o personagem muda consumindo
 * os itens, nível volta para 1 com status/passiva da raça nova,
 * mantendo classe/afinidade/habilidades. Sem troca livre: mudar
 * de novo pede os 3 itens da raça alvo outra vez (inclusive
 * retorno a uma inicial, que também tem 3 itens).
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/store-desbloqueio-racas.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";
import { RACES, RACE_BY_ID } from "../data/races.ts";
import {
  ALL_RACE_ITEMS,
  INITIAL_RACE_IDS,
  completeRaceChanges,
  raceAvailableForCreation,
  raceItemProgress,
  raceItems,
} from "../data/race-unlock.ts";
import type { Character } from "../data/types.ts";

const api = () => usePlatis.getState();

function makeChar(raceId = "humano", level = 1): Character {
  const ch = createCharacter({
    name: "Teste",
    gender: "masculino",
    raceId,
    classId: "guerreiro",
    affinityId: "fogo",
  });
  return { ...ch, level };
}

function device(ch: Character): void {
  api().resetAll();
  api().setRole("jogador");
  api().addCharacter(structuredClone(ch), true);
}

function giveRaceItems(characterId: string, raceId: string): void {
  for (const item of raceItems(raceId)) {
    api().grantItem(characterId, { ...item });
  }
}

test("catálogo: 25 raças, 5 iniciais, 60 itens de desbloqueio + 15 de retorno", () => {
  assert.equal(RACES.length, 25);
  assert.deepEqual(
    [...INITIAL_RACE_IDS].sort(),
    ["besta", "elfo", "humano", "meio-elfo", "semi-besta"],
  );
  const locked = RACES.filter((r) => r.tier !== "basic");
  assert.equal(locked.length, 20);
  for (const race of RACES) {
    assert.equal(raceItems(race.id).length, 3, race.id);
  }
  assert.equal(ALL_RACE_ITEMS.length, 75);
  assert.equal(new Set(ALL_RACE_ITEMS.map((i) => i.id)).size, 75);
});

test("nomes dos itens de desbloqueio são os oficiais do Jota", () => {
  const names = (raceId: string) => raceItems(raceId).map((i) => i.name);
  assert.deepEqual(names("goblin"), [
    "Orelha de goblin",
    "Ossos de goblin",
    "Olho de um rei goblin",
  ]);
  assert.deepEqual(names("aqua"), [
    "Águas cristalinas",
    "Asas de Aqua",
    "Afinidade água",
  ]);
  // O parêntese do Jota ("moradia dos Aqua") vai na descrição.
  assert.match(raceItems("aqua")[0].desc, /Moradia dos Aqua\./);
  assert.deepEqual(names("dragonoide"), [
    "Coração de dragão",
    "Chamas do alvorecer",
    "Lazu",
  ]);
  assert.deepEqual(names("kitsune"), [
    "Cauda de Kitsune",
    "Selo K",
    "Conclusão de Missão Extra",
  ]);
  assert.deepEqual(names("doppelganger"), [
    "Máscara de doppelganger",
    "Selo D",
    "Conclusão de missão Extra",
  ]);
  // Ids estáveis, independente do nome.
  assert.deepEqual(
    raceItems("doppelganger").map((i) => i.id),
    ["race-item-doppelganger-1", "race-item-doppelganger-2", "race-item-doppelganger-3"],
  );
});

test("criação: sem desbloqueio só iniciais; desbloqueada na conta libera", () => {
  const account = [...INITIAL_RACE_IDS];
  assert.equal(raceAvailableForCreation("humano", account), true);
  assert.equal(raceAvailableForCreation("kitsune", account), false);
  assert.equal(
    raceAvailableForCreation("kitsune", [...account, "kitsune"]),
    true,
  );
});

test("sem os 3 itens não muda; com 2 de 3 também não", () => {
  const ch = makeChar();
  device(ch);
  assert.equal(api().changeRace(ch.id, "kitsune"), false);
  const [a, b] = raceItems("kitsune");
  api().grantItem(ch.id, { ...a });
  api().grantItem(ch.id, { ...b });
  assert.equal(raceItemProgress(api().characters[ch.id].inventory, "kitsune").have, 2);
  assert.equal(api().changeRace(ch.id, "kitsune"), false);
  assert.equal(api().characters[ch.id].raceId, "humano");
});

test("juntar os 3 desbloqueia na conta e muda consumindo os itens, nível 1", () => {
  const ch = makeChar("humano", 12);
  ch.xp = 5000;
  ch.attrPoints = 9;
  ch.poolPoints = 8;
  ch.allocated = { atk: 10, hp: 20, san: 22 };
  ch.skills[0] = { ...ch.skills[0], name: "Corte Teste", status: "approved" };
  device(ch);
  giveRaceItems(ch.id, "dragonoide");

  assert.equal(api().changeRace(ch.id, "dragonoide"), true);
  const next = api().characters[ch.id];
  assert.equal(next.raceId, "dragonoide");
  assert.equal(next.level, 1);
  assert.equal(next.xp, 0);
  assert.equal(next.attrPoints, 0);
  assert.equal(next.poolPoints, 0);
  assert.deepEqual(next.allocated, {});
  // Classe, afinidade e habilidades ficam.
  assert.equal(next.classId, "guerreiro");
  assert.equal(next.affinityId, "fogo");
  assert.equal(next.skills[0].name, "Corte Teste");
  // Status são os da raça nova no nível 1 (sem sobrepor o antigo).
  const stats = finalStats(next);
  assert.equal(next.current.hp, stats.hp);
  assert.equal(
    stats.atk,
    RACE_BY_ID["dragonoide"].base.atk +
      (finalStats({ ...next, raceId: "dragonoide" }).atk - RACE_BY_ID["dragonoide"].base.atk),
  );
  // Itens consumidos e raça desbloqueada na conta e na ficha.
  assert.equal(raceItemProgress(next.inventory, "dragonoide").have, 0);
  assert.ok(api().accountUnlockedRaces.includes("dragonoide"));
  assert.ok(next.unlockedRaces.includes("dragonoide"));
  // Personagem novo pode nascer na raça desbloqueada.
  assert.equal(
    raceAvailableForCreation("dragonoide", api().accountUnlockedRaces),
    true,
  );
});

test("sem troca livre: mudar de novo pede 3 itens outra vez, inclusive retorno a inicial", () => {
  const ch = makeChar();
  device(ch);
  giveRaceItems(ch.id, "vampiro");
  assert.equal(api().changeRace(ch.id, "vampiro"), true);
  // Já desbloqueada na conta, mas sem itens não volta nem troca.
  assert.equal(api().changeRace(ch.id, "humano"), false);
  assert.equal(api().changeRace(ch.id, "fae"), false);
  // Com os 3 itens de retorno do humano, volta — nível 1 de novo.
  giveRaceItems(ch.id, "humano");
  assert.equal(api().changeRace(ch.id, "humano"), true);
  assert.equal(api().characters[ch.id].raceId, "humano");
  assert.equal(api().characters[ch.id].level, 1);
  // E para ir de novo ao vampiro, outros 3 itens.
  assert.equal(api().changeRace(ch.id, "vampiro"), false);
  giveRaceItems(ch.id, "vampiro");
  assert.equal(api().changeRace(ch.id, "vampiro"), true);
});

test("personagem existente em raça bloqueada continua jogável", () => {
  const ch = makeChar("kitsune", 7);
  device(ch);
  const stored = api().characters[ch.id];
  assert.equal(stored.raceId, "kitsune");
  assert.equal(stored.level, 7);
  assert.ok(finalStats(stored).hp > 0);
});

test("mestre entrega os itens pelos caminhos existentes (grantItem)", () => {
  const ch = makeChar();
  device(ch);
  api().setRole("mestre");
  giveRaceItems(ch.id, "umbral");
  assert.equal(
    raceItemProgress(api().characters[ch.id].inventory, "umbral").complete,
    true,
  );
});

test("ficha própria recebida de outro aparelho alimenta a conta", () => {
  const ch = makeChar();
  device(ch);
  const remote = {
    ...structuredClone(api().characters[ch.id]),
    raceId: "fae",
    unlockedRaces: [...INITIAL_RACE_IDS, "fae"],
    updatedAt: Date.now() + 1000,
  };
  assert.equal(api().receiveRemoteCharacter(remote), true);
  assert.ok(api().accountUnlockedRaces.includes("fae"));
});

test("botão de mudar só com os 3 itens completos (frente D, decisão do Jota)", () => {
  const goblin = raceItems("goblin");
  // Sem itens / incompleto: nenhum botão (lista vazia).
  assert.deepEqual(completeRaceChanges([], "humano"), []);
  assert.deepEqual(completeRaceChanges(goblin.slice(0, 2), "humano"), []);
  // Com os 3: botão daquela raça.
  assert.deepEqual(completeRaceChanges(goblin, "humano"), ["goblin"]);
  // Duas raças completas: um botão para cada; a raça atual não entra.
  const orc = raceItems("orc");
  assert.deepEqual(
    completeRaceChanges([...goblin, ...orc], "humano").sort(),
    ["goblin", "orc"],
  );
  assert.deepEqual(completeRaceChanges(goblin, "goblin"), []);
});
