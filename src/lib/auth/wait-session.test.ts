import assert from "node:assert/strict";
import test from "node:test";
import { waitForSession } from "./wait-session.ts";

const noSleep = async () => {};

test("sessão que demora a aparecer (cookie do WebView) ainda entra", async () => {
  let calls = 0;
  const session = await waitForSession(
    async () => ({ data: ++calls >= 3 ? { user: { id: "1" } } : null }),
    { sleep: noSleep },
  );
  assert.deepEqual(session, { user: { id: "1" } });
  assert.equal(calls, 3);
});

test("sessão imediata retorna na primeira tentativa", async () => {
  let calls = 0;
  const session = await waitForSession(
    async () => {
      calls++;
      return { data: { user: { id: "1" } } };
    },
    { sleep: noSleep },
  );
  assert.ok(session);
  assert.equal(calls, 1);
});

test("erro transitório não desiste; sem sessão retorna null após as tentativas", async () => {
  let calls = 0;
  const session = await waitForSession(
    async () => {
      calls++;
      if (calls === 1) throw new Error("rede");
      return { data: null };
    },
    { attempts: 3, sleep: noSleep },
  );
  assert.equal(session, null);
  assert.equal(calls, 3);
});
