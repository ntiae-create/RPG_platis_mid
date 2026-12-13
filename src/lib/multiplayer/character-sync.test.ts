/**
 * Poção do player refletindo para o mestre (12/12/2026).
 *
 * Relato do Jota: "as poções de cura não estão funcionando (pros
 * players curam mas pro mestre continuam sem HP)".
 *
 * Causa: a ficha do player só era enviada ao conectar. Depois
 * disso, usar poção mudava só o aparelho dele. Estes testes
 * simulam os dois aparelhos e a mensagem `character` que a mesa
 * agora publica a cada mudança da própria ficha.
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/multiplayer/character-sync.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { usePlatis } from "../store.ts";
import { createCharacter, finalStats } from "../stats.ts";
import type { Character, InventoryItem } from "../../data/types.ts";
import {
  characterSyncFingerprint,
  mergeSnapshotCharacters,
  nextOwnCharacterToPublish,
} from "./character-sync.ts";

const api = () => usePlatis.getState();
const POTION: InventoryItem = {
  id: "pocao-sync",
  name: "Poção de cura",
  desc: "Recupera 20 HP.",
  effect: "potion:hp:20",
  qty: 1,
  price: 0,
  tier: "basic",
};

function makeChar(name: string, inventory: InventoryItem[] = []): Character {
  const ch = createCharacter({
    name,
    gender: "masculino",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "luz",
  });
  return {
    ...ch,
    current: { ...ch.current, hp: 1 },
    inventory: inventory.map((item) => ({ ...item })),
    updatedAt: 1_000,
  };
}

function device(self: Character, others: Character[], role: "mestre" | "jogador") {
  api().resetAll();
  api().setRole(role);
  api().addCharacter(structuredClone(self), true);
  for (const other of others) api().addCharacter(structuredClone(other), false);
}

test("poção usada pelo player é publicada e o mestre vê o HP novo", () => {
  const master = makeChar("Mestre");
  const player = makeChar("Player", [POTION]);

  // Aparelho do player: bebe a poção (HP sobe e item some).
  device(player, [master], "jogador");
  const before = characterSyncFingerprint(api().characters[player.id]);
  api().useItem(POTION.id);
  const healed = api().characters[player.id];
  assert.ok(healed.current.hp > 1, "poção curou no aparelho do player");
  assert.equal(healed.inventory.length, 0, "poção foi consumida");

  // A mesa detecta a mudança da própria ficha e publica.
  const message = nextOwnCharacterToPublish(before, api());
  assert.ok(message, "mudança da ficha gera publicação");
  assert.equal(message.character.current.hp, healed.current.hp);

  // Aparelho do mestre: ainda vê HP 1 até a mensagem chegar.
  device(master, [player], "mestre");
  assert.equal(api().characters[player.id].current.hp, 1);
  assert.equal(api().receiveRemoteCharacter(structuredClone(message.character)), true);
  assert.equal(api().characters[player.id].current.hp, healed.current.hp);
  assert.equal(api().characters[player.id].inventory.length, 0);
});

test("sem mudança na própria ficha, nada é publicado de novo", () => {
  const player = makeChar("Player", [POTION]);
  device(player, [], "jogador");
  const fingerprint = characterSyncFingerprint(api().characters[player.id]);
  assert.equal(nextOwnCharacterToPublish(fingerprint, api()), null);
});

test("outra cura local da própria ficha também entra na publicação", () => {
  const player = makeChar("Player");
  device(player, [], "jogador");
  const before = characterSyncFingerprint(api().characters[player.id]);
  const maxHp = finalStats(player).hp;
  api().patchCharacter(player.id, {
    current: { ...api().characters[player.id].current, hp: maxHp },
  });
  const message = nextOwnCharacterToPublish(before, api());
  assert.equal(message?.character.current.hp, maxHp);
});

test("snapshot de combate antigo não desfaz a poção recém-bebida", () => {
  const player = makeChar("Player", [POTION]);
  const staleMasterCopy = structuredClone(player);
  const healedLocal: Character = {
    ...structuredClone(player),
    current: { ...player.current, hp: 21 },
    inventory: [],
    updatedAt: 2_000,
  };

  const merged = mergeSnapshotCharacters(
    { [player.id]: healedLocal },
    { [player.id]: staleMasterCopy },
  );
  assert.equal(merged[player.id].current.hp, 21);
  assert.equal(merged[player.id].inventory.length, 0);

  // Snapshot realmente mais novo continua entrando.
  const newerMasterCopy: Character = {
    ...healedLocal,
    current: { ...healedLocal.current, hp: 25 },
    updatedAt: 3_000,
  };
  assert.equal(
    mergeSnapshotCharacters({ [player.id]: healedLocal }, { [player.id]: newerMasterCopy })[player.id].current.hp,
    25,
  );
});
