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
