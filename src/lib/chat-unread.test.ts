/**
 * Contador de não lidas da bolha de chat (12/12/2026).
 *
 *   node --test --loader /tmp/alias-loader.mjs src/lib/chat-unread.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { countUnreadChat } from "./chat-unread.ts";
import type { ChatMsg } from "../data/types.ts";

const msg = (id: string, fromId: string): ChatMsg => ({
  id,
  from: fromId,
  fromId,
  text: "oi",
  at: 0,
});

test("conta só mensagens de outros depois da última vista", () => {
  const chat = [msg("1", "eu"), msg("2", "ana"), msg("3", "eu"), msg("4", "bob")];
  assert.equal(countUnreadChat(chat, "1", "eu"), 2);
  assert.equal(countUnreadChat(chat, "4", "eu"), 0);
});

test("sem última vista, conta as de outros do histórico", () => {
  const chat = [msg("1", "eu"), msg("2", "ana")];
  assert.equal(countUnreadChat(chat, null, "eu"), 1);
  assert.equal(countUnreadChat([], null, "eu"), 0);
});

test("última vista fora do histórico (teto de 80) não quebra", () => {
  const chat = [msg("9", "ana"), msg("10", "eu")];
  assert.equal(countUnreadChat(chat, "sumiu", "eu"), 1);
});
