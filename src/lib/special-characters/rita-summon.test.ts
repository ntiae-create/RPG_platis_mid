import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RITA_CHRONICLE_MAX,
  RITA_ENTRY_CRONICA,
  RITA_PARTICIPATION_TURNS,
  RITA_SUMMON_MAX_PER_DAY,
  advanceRitaTurn,
  canSummonToday,
  canUseSkill,
  emptyBattleState,
  emptyDayState,
  loadDayState,
  localDayKey,
  recordParticipation,
  recordSkillUse,
  RITA_PORTRAIT,
  resolveCharacterImage,
  ritaAscensaoDiscount,
  ritaOnAllySkillUsed,
  saveDayState,
  startParticipation,
} from "./rita-summon.ts";
import type { PassiveCombatState } from "@/lib/passives/types";

function memStorage(): {
  store: Record<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
} {
  const store: Record<string, string> = {};
  return {
    store,
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
  };
}

function stateWithCronica(ritaId: string, stacks: number, ascensao: number): PassiveCombatState {
  return {
    entries: [
      {
        id: RITA_ENTRY_CRONICA,
        characterId: ritaId,
        origin: "character",
        name: "Crônica Temporal",
        stacks,
        maxStacks: RITA_CHRONICLE_MAX,
        turnsRemaining: null,
        active: true,
        meta: { ascensao },
      },
    ],
  };
}

test("limite diário: 3 participações por dia, a 4ª é negada", () => {
  const day = emptyDayState(new Date("2026-12-10T10:00:00"));
  let cur = day;
  for (let i = 1; i <= RITA_SUMMON_MAX_PER_DAY; i++) {
    const r = recordParticipation(cur, new Date("2026-12-10T10:00:00"));
    assert.equal(r.allowed, true);
    assert.equal(r.day.participations, i);
    cur = r.day;
  }
  assert.equal(canSummonToday(cur, new Date("2026-12-10T10:00:00")), false);
  const denied = recordParticipation(cur, new Date("2026-12-10T10:00:00"));
  assert.equal(denied.allowed, false);
  assert.equal(denied.day.participations, 3);
});

test("limite diário: a virada do dia zera o contador", () => {
  const day = { date: "2026-12-10", participations: 3 };
  assert.equal(canSummonToday(day, new Date("2026-12-11T08:00:00")), true);
  const r = recordParticipation(day, new Date("2026-12-11T08:00:00"));
  assert.equal(r.allowed, true);
  assert.deepEqual(r.day, { date: "2026-12-11", participations: 1 });
});

test("localDayKey usa a data local no formato YYYY-MM-DD", () => {
  assert.equal(localDayKey(new Date("2026-12-10T23:59:00")), "2026-12-10");
});

test("load/save do contador diário com armazenamento em memória", () => {
  const storage = memStorage();
  const loaded = loadDayState(storage, new Date("2026-12-10T10:00:00"));
  assert.deepEqual(loaded, { date: "2026-12-10", participations: 0 });
  saveDayState(storage, { date: "2026-12-10", participations: 2 });
  assert.deepEqual(loadDayState(storage), { date: "2026-12-10", participations: 2 });
});

test("loadDayState com JSON corrompido recomeça do zero", () => {
  const storage = memStorage();
  storage.setItem("rita-chamado-dia", "{corrompido");
  assert.deepEqual(loadDayState(storage, new Date("2026-12-10T10:00:00")), {
    date: "2026-12-10",
    participations: 0,
  });
});

test("participação dura 3 turnos e ela some no fim do 3º", () => {
  let b = startParticipation(emptyBattleState());
  assert.equal(b.turnsRemaining, RITA_PARTICIPATION_TURNS);
  assert.equal(b.summonedThisBattle, true);
  let r = advanceRitaTurn(b);
  assert.equal(r.leaves, false);
  assert.equal(r.next.turnsRemaining, 2);
  r = advanceRitaTurn(r.next);
  assert.equal(r.leaves, false);
  assert.equal(r.next.turnsRemaining, 1);
  r = advanceRitaTurn(r.next);
  assert.equal(r.leaves, true);
  assert.equal(r.next.turnsRemaining, 0);
  // Avançar depois do fim não faz nada.
  const again = advanceRitaTurn(r.next);
  assert.equal(again.leaves, false);
  assert.equal(again.next.turnsRemaining, 0);
});

test("1 skill por turno: a 2ª skill no mesmo turno é bloqueada", () => {
  let b = startParticipation(emptyBattleState());
  assert.equal(canUseSkill(b, "rita-aceleracao-temporal").ok, true);
  b = recordSkillUse(b, "rita-aceleracao-temporal");
  const blocked = canUseSkill(b, "rita-rebobinar");
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason ?? "", /1 skill por turno/);
  // No turno seguinte, libera de novo.
  b = advanceRitaTurn(b).next;
  assert.equal(canUseSkill(b, "rita-rebobinar").ok, true);
});

test("cada skill só 1x por batalha, mesmo em turnos diferentes", () => {
  let b = startParticipation(emptyBattleState());
  b = recordSkillUse(b, "rita-aceleracao-temporal");
  b = advanceRitaTurn(b).next;
  const blocked = canUseSkill(b, "rita-aceleracao-temporal");
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason ?? "", /1x por batalha/);
  // Outra skill ainda pode ser usada.
  assert.equal(canUseSkill(b, "rita-rebobinar").ok, true);
});

test("sem invocação, nenhuma skill pode ser usada", () => {
  const b = emptyBattleState();
  const r = canUseSkill(b, "rita-aceleracao-temporal");
  assert.equal(r.ok, false);
});

test("Crônica: aliado usando skill dá +1, com teto de 6", () => {
  const state = stateWithCronica("rita-1", 5, 0);
  assert.equal(ritaOnAllySkillUsed(state, "rita-1"), true);
  assert.equal(state.entries[0].stacks, 6);
  // No teto, não conta mais.
  assert.equal(ritaOnAllySkillUsed(state, "rita-1"), false);
  assert.equal(state.entries[0].stacks, 6);
});

test("Crônica: sem entrada armada (Rita fora da batalha), não conta", () => {
  const state: PassiveCombatState = { entries: [] };
  assert.equal(ritaOnAllySkillUsed(state, "rita-1"), false);
});

test("Ascensão: cada pilha desconta 1 MP, sem passar do custo", () => {
  const state = stateWithCronica("rita-1", 0, 4);
  // Custo 10 MP, só 4 de Ascensão: desconta 4 e zera.
  assert.equal(ritaAscensaoDiscount(state, "rita-1", 10), 4);
  assert.equal(state.entries[0].meta.ascensao, 0);
  // Sem Ascensão, desconto 0.
  assert.equal(ritaAscensaoDiscount(state, "rita-1", 10), 0);
  // Ascensão maior que o custo: desconta só o custo.
  const state2 = stateWithCronica("rita-1", 0, 5);
  assert.equal(ritaAscensaoDiscount(state2, "rita-1", 3), 3);
  assert.equal(state2.entries[0].meta.ascensao, 2);
});

test("Ascensão: sem entrada armada, desconto 0", () => {
  const state: PassiveCombatState = { entries: [] };
  assert.equal(ritaAscensaoDiscount(state, "rita-1", 10), 0);
});

test("retrato: sentinela curta na ficha resolve para a data URI", () => {
  // A ficha guarda só a sentinela (não incha a sincronização P2P).
  assert.equal(RITA_PORTRAIT, "rita-portrait");
  const resolved = resolveCharacterImage(RITA_PORTRAIT);
  assert.ok(resolved?.startsWith("data:image/jpeg;base64,"));
  assert.ok((resolved?.length ?? 0) > 10000);
});

test("retrato: caminho antigo /portraits/rita.jpg resolve para a imagem nova", () => {
  assert.equal(
    resolveCharacterImage("/portraits/rita.jpg"),
    resolveCharacterImage(RITA_PORTRAIT),
  );
});

test("retrato: imagem comum passa intacta e vazio vira undefined", () => {
  assert.equal(
    resolveCharacterImage("/portraits/humano_masculino.jpg"),
    "/portraits/humano_masculino.jpg",
  );
  assert.equal(
    resolveCharacterImage("https://exemplo.com/foto.png"),
    "https://exemplo.com/foto.png",
  );
  assert.equal(resolveCharacterImage(""), undefined);
  assert.equal(resolveCharacterImage("   "), undefined);
  assert.equal(resolveCharacterImage(null), undefined);
  assert.equal(resolveCharacterImage(undefined), undefined);
});
