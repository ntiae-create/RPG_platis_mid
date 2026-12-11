/**
 * Testes do estado do botão "Chamado Temporal" (painel de combate).
 *
 * Cobre só a lógica pura de habilitação/exibição
 * (`ritaSummonButtonState`): habilitado/desabilitado por regra,
 * participações restantes hoje e turno atual da participação.
 * O clique em si chama `summonRita()` da loja (ver
 * `store-rita-wiring.test.ts`); o componente React não é montado
 * aqui — não há React no ambiente de testes isolado.
 *
 * Roda com `node --test` no ambiente isolado (imports relativos .ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyBattleState,
  emptyDayState,
  localDayKey,
  recordParticipation,
  ritaSummonButtonState,
  startParticipation,
} from "@/lib/special-characters/rita-summon.ts";

const NOW = new Date("2026-12-10T20:00:00-03:00");

test("botão habilitado: combate ativo, Rita ainda não invocada, dia zerado", () => {
  const state = ritaSummonButtonState(emptyDayState(NOW), null, true, NOW);
  assert.equal(state.disabled, false);
  assert.equal(state.reason, null);
  assert.equal(state.remainingToday, 3);
  assert.equal(state.activeTurn, null);
});

test("botão desabilitado sem combate ativo", () => {
  const state = ritaSummonButtonState(emptyDayState(NOW), null, false, NOW);
  assert.equal(state.disabled, true);
  assert.match(state.reason ?? "", /Sem combate ativo/);
  assert.equal(state.remainingToday, 3);
});

test("botão desabilitado quando a Rita já foi invocada nesta batalha", () => {
  const battle = startParticipation(emptyBattleState());
  const state = ritaSummonButtonState(emptyDayState(NOW), battle, true, NOW);
  assert.equal(state.disabled, true);
  assert.match(state.reason ?? "", /1x por batalha/);
  // Rita ativa: turno 1 de 3, e a participação já foi contada no dia.
  assert.equal(state.activeTurn, 1);
});

test("botão desabilitado quando as 3 participações do dia acabaram", () => {
  let day = emptyDayState(NOW);
  for (let i = 0; i < 3; i += 1) day = recordParticipation(day, NOW).day;
  const state = ritaSummonButtonState(day, null, true, NOW);
  assert.equal(state.disabled, true);
  assert.match(state.reason ?? "", /esgotado hoje/);
  assert.equal(state.remainingToday, 0);
});

test("participações restantes caem a cada Chamado no mesmo dia", () => {
  let day = emptyDayState(NOW);
  assert.equal(ritaSummonButtonState(day, null, true, NOW).remainingToday, 3);
  day = recordParticipation(day, NOW).day;
  assert.equal(ritaSummonButtonState(day, null, true, NOW).remainingToday, 2);
  day = recordParticipation(day, NOW).day;
  assert.equal(ritaSummonButtonState(day, null, true, NOW).remainingToday, 1);
});

test("virada do dia zera o contador: 3 de 3 de novo", () => {
  let day = emptyDayState(NOW);
  for (let i = 0; i < 3; i += 1) day = recordParticipation(day, NOW).day;
  const nextDay = new Date("2026-12-11T20:00:00-03:00");
  const state = ritaSummonButtonState(day, null, true, nextDay);
  assert.equal(state.disabled, false);
  assert.equal(state.remainingToday, 3);
});

test("turno da participação avança de 1 a 3 conforme os turnos restantes", () => {
  const day = emptyDayState(NOW);
  const battle = startParticipation(emptyBattleState());
  assert.equal(ritaSummonButtonState(day, battle, true, NOW).activeTurn, 1);
  assert.equal(
    ritaSummonButtonState(day, { ...battle, turnsRemaining: 2 }, true, NOW).activeTurn,
    2,
  );
  assert.equal(
    ritaSummonButtonState(day, { ...battle, turnsRemaining: 1 }, true, NOW).activeTurn,
    3,
  );
  // Participação encerrada (0 turnos restantes): sem turno ativo.
  assert.equal(
    ritaSummonButtonState(day, { ...battle, turnsRemaining: 0 }, true, NOW).activeTurn,
    null,
  );
});

test("sem combate ativo o motivo é o combate, mesmo com o dia esgotado", () => {
  let day = emptyDayState(NOW);
  for (let i = 0; i < 3; i += 1) day = recordParticipation(day, NOW).day;
  const state = ritaSummonButtonState(day, null, false, NOW);
  assert.equal(state.disabled, true);
  assert.match(state.reason ?? "", /Sem combate ativo/);
  assert.equal(state.remainingToday, 0);
});

test("contador de outro dia não abate as participações de hoje", () => {
  // Estado persistido de ontem com 3 participações: hoje volta a 3.
  const yesterday = { date: "2026-12-09", participations: 3 };
  const state = ritaSummonButtonState(yesterday, null, true, NOW);
  assert.equal(state.disabled, false);
  assert.equal(state.remainingToday, 3);
  assert.equal(localDayKey(NOW), "2026-12-10");
});
