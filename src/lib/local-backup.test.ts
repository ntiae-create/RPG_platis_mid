import assert from "node:assert/strict";
import test from "node:test";
import {
  backupTextSizeKb,
  backupToCompactJsonString,
  buildBackupObject,
  CUSTOM_COMMANDS_KEY,
  GAME_SAVE_KEY,
  parseBackupText,
  restoreFromBackupText,
} from "./local-backup.ts";

function fakeLocalStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

test("roundtrip por texto: exportar, limpar e importar colando restaura igual", () => {
  const storage = fakeLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;

  const save = {
    state: {
      characters: [{ id: "c1", name: "Ayles", unlockedRaces: ["elfo"] }],
      accountUnlockedRaces: ["elfo", "aqua"],
      slots: [{ id: "s1" }],
      chat: [{ from: "Ayles", text: "oi" }],
    },
    version: 1,
  };
  storage.setItem(GAME_SAVE_KEY, JSON.stringify(save));
  storage.setItem(CUSTOM_COMMANDS_KEY, JSON.stringify([{ name: "grito" }]));

  const text = backupToCompactJsonString(buildBackupObject());
  assert.ok(text.length > 100);
  assert.match(backupTextSizeKb(text), /KB/);

  storage.clear(); // simula desinstalar
  const result = restoreFromBackupText(text);
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(JSON.parse(storage.getItem(GAME_SAVE_KEY)!), save);
  assert.deepEqual(JSON.parse(storage.getItem(CUSTOM_COMMANDS_KEY)!), [
    { name: "grito" },
  ]);
});

test("texto inválido é rejeitado sem tocar no estado", () => {
  const storage = fakeLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;
  const before = JSON.stringify({ state: { characters: [] }, version: 1 });
  storage.setItem(GAME_SAVE_KEY, before);

  for (const bad of ["", "não é json", '{"format":"outro"}', '{"format":"rpg-platis-backup","formatVersion":99,"gameSave":{"state":{}}}']) {
    const parsed = parseBackupText(bad);
    assert.equal(parsed.ok, false, bad);
    const result = restoreFromBackupText(bad);
    assert.equal(result.ok, false, bad);
    assert.equal(storage.getItem(GAME_SAVE_KEY), before);
  }
});

import {
  backupToParts,
  backupToPayload,
  readBackupParts,
  restoreFromBackupParts,
  restoreFromBackupPayload,
} from "./local-backup.ts";

test("payload da conta: save do tamanho do real (~336 mil caracteres) vai e volta idêntico", async () => {
  const storage = fakeLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;
  // Retratos personalizados em data URI: base64 incompressível, como no
  // save real que deu 56 partes de 6.000 caracteres.
  const portrait = () => {
    const bytes = new Uint8Array(55000);
    for (let i = 0; i < bytes.length; i += 65536) {
      crypto.getRandomValues(bytes.subarray(i, i + 65536));
    }
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return "data:image/jpeg;base64," + btoa(binary);
  };
  const save = {
    state: {
      characters: Array.from({ length: 4 }, (_, i) => ({
        id: `c${i}`,
        name: `Personagem ${i}`,
        image: portrait(),
      })),
      accountUnlockedRaces: ["elfo", "aqua"],
      chat: [{ from: "Ayles", text: "oi" }],
    },
    version: 1,
  };
  storage.setItem(GAME_SAVE_KEY, JSON.stringify(save));

  const data = await backupToPayload(buildBackupObject());
  assert.ok(
    data.payload.length > 280_000 && data.payload.length < 420_000,
    `payload com ${data.payload.length} caracteres`,
  );

  storage.clear();
  assert.deepEqual(
    await restoreFromBackupPayload(data.payload, data.kind, data.checksum),
    { ok: true },
  );
  assert.deepEqual(JSON.parse(storage.getItem(GAME_SAVE_KEY)!), save);

  // Conferência errada / payload cortado: recusa sem tocar no estado.
  const before = storage.getItem(GAME_SAVE_KEY);
  assert.equal(
    (await restoreFromBackupPayload(data.payload.slice(0, -10), data.kind, data.checksum)).ok,
    false,
  );
  assert.equal(storage.getItem(GAME_SAVE_KEY), before);
});

test("partes comprimidas: save grande exporta, limpa e restaura fora de ordem", async () => {
  const storage = fakeLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;
  const characters = Array.from({ length: 30 }, (_, i) => ({
    id: `c${i}`,
    name: `Personagem ${i}`,
    skills: Array.from({ length: 4 }, (_, j) => ({
      name: `Habilidade ${j}`,
      description: "Descricao detalhada com efeito, dano e alcance. ".repeat(6),
    })),
    inventory: Array.from({ length: 25 }, (_, j) => ({
      name: `Item ${j}`,
      description: "Descricao do item com raridade e efeito.",
    })),
  }));
  const save = {
    state: {
      characters,
      accountUnlockedRaces: ["elfo", "aqua", "dragonoide"],
      chat: Array.from({ length: 80 }, (_, i) => ({
        from: "Ayles",
        text: `Mensagem da mesa numero ${i} sobre a batalha.`,
      })),
    },
    version: 1,
  };
  storage.setItem(GAME_SAVE_KEY, JSON.stringify(save));

  const { parts } = await backupToParts(buildBackupObject(), 800);
  assert.ok(parts.length > 2, `esperava varias partes, veio ${parts.length}`);
  const joined = parts.join("\n");
  assert.ok(
    joined.length < JSON.stringify(save).length / 3,
    "comprimido deveria ser bem menor que o JSON puro",
  );

  // fora de ordem + quebras de linha extras da colagem
  const shuffled = [...parts].reverse().join("\n\n");
  const status = readBackupParts(shuffled);
  assert.equal(status.state, "complete");

  storage.clear();
  assert.deepEqual(await restoreFromBackupParts(shuffled), { ok: true });
  assert.deepEqual(JSON.parse(storage.getItem(GAME_SAVE_KEY)!), save);
});

test("partes faltando ou cortadas sao recusadas sem tocar no estado", async () => {
  const storage = fakeLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = storage;
  const before = JSON.stringify({ state: { characters: [] }, version: 1 });
  storage.setItem(GAME_SAVE_KEY, before);
  const save = {
    state: { characters: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: `Nome ${i} ${"abcdefghij".split("").map((c) => c + i).join("")}` })) },
    version: 1,
  };
  storage.setItem(GAME_SAVE_KEY, JSON.stringify(save));
  const { parts } = await backupToParts(buildBackupObject(), 1000);
  storage.setItem(GAME_SAVE_KEY, before);

  const missing = readBackupParts(parts.slice(1).join("\n"));
  assert.equal(missing.state, "partial");
  if (missing.state === "partial") assert.deepEqual(missing.missing, [1]);
  assert.equal((await restoreFromBackupParts(parts.slice(1).join("\n"))).ok, false);
  assert.equal(storage.getItem(GAME_SAVE_KEY), before);

  const cut = [...parts];
  cut[0] = cut[0].slice(0, -50);
  assert.equal(readBackupParts(cut.join("\n")).state, "error");
  assert.equal((await restoreFromBackupParts(cut.join("\n"))).ok, false);
  assert.equal(storage.getItem(GAME_SAVE_KEY), before);
});
