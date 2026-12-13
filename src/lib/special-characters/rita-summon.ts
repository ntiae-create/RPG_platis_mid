/**
 * Rita — personagem especial (suporte temporal).
 *
 * Regras do Chamado Temporal (decididas com o Jota):
 * - A Rita NÃO é um personagem comum nem um NPC fixo: ela aparece em
 *   certas condições, como suporte dos players — uma cartada especial.
 * - Invocação 1x por batalha, no máximo 3 participações por dia
 *   (a virada do dia zera o contador).
 * - Cada participação dura 3 turnos; depois ela some.
 * - 1 skill por turno e cada skill só 1x por batalha (com 4 skills e
 *   3 turnos, ela usa no máximo 3 por aparição — escolha tática).
 * - Tudo temporal: raça Chronums e classe Atemporal são DELA e novas,
 *   fora do catálogo dos players (25 raças / 43 classes). As passivas
 *   são específicas dela — NÃO são as passivas de raça/classe dos players.
 *
 * Este módulo é a fonte única das regras: funções puras, sem depender
 * da loja nem do React, para poder testar com `node --test`.
 * O kit (`src/data/character-kits/rita.ts`) aplica as MESMAS regras
 * dentro do combate, usando as entradas de `passiveState` (mesmo padrão
 * do Fôlego de Guerra da Ayles). A loja usa as funções daqui para o
 * botão do Chamado, o contador diário e os ganchos de Crônica/Ascensão.
 */
import type { Stats } from "@/data/types";
import { normalizeCharName } from "@/data/character-kits/types";
import { RITA_PORTRAIT_DATA_URI } from "./rita-portrait-data";
import type {
  PassiveCombatState,
  PassiveRuntimeEntry,
} from "@/lib/passives/types";

/** Nome normalizado da personagem especial. */
export const RITA_NAME = "rita";

/** Identidade dela — raça e classe exclusivas, fora do catálogo. */
export const RITA_IDENTITY = {
  race: "Chronums",
  class: "Atemporal",
  /** Justiça (Chaos Zero) não existe no Platis; Luz é o mapeamento. */
  affinity: "luz",
  kind: "personagem-especial",
} as const;

/**
 * Retrato próprio da Rita (mulher, tema temporal) — sem ele ela caía
 * no retrato genérico de humano homem.
 *
 * É uma SENTINELA curta gravada em `character.image`, não a imagem em
 * si: o retrato vive como data URI em rita-portrait-data.ts (o JPEG
 * binário não sobe pelo conector GitHub) e a ficha viaja na
 * sincronização P2P — gravar a data URI nela incharia toda mensagem.
 * Na hora de renderizar, `resolveCharacterImage` troca a sentinela
 * pela imagem de verdade.
 */
export const RITA_PORTRAIT = "rita-portrait";

/** Caminho antigo do retrato (versão local de 12/12/2026, nunca subiu
 * ao GitHub). Ficha salva com ele resolve para a imagem nova. */
const RITA_PORTRAIT_LEGACY_PATH = "/portraits/rita.jpg";

/**
 * Resolve `character.image` para exibição: a sentinela da Rita (e o
 * caminho antigo dela) viram a data URI do retrato; qualquer outra
 * imagem (retrato de raça, URL) passa intacta; vazio vira undefined.
 */
export function resolveCharacterImage(
  image: string | null | undefined,
): string | undefined {
  const src = image?.trim();
  if (!src) return undefined;
  if (src === RITA_PORTRAIT || src === RITA_PORTRAIT_LEGACY_PATH) {
    return RITA_PORTRAIT_DATA_URI;
  }
  return src;
}

/** Nível da Rita quando invocada (intermediário, por decisão do Jota). */
export const RITA_LEVEL = 10;

/**
 * Atributos da Rita quando invocada.
 *
 * Chronums/Atemporal NÃO estão no catálogo, então `finalStats` dá base 0
 * para raça/classe desconhecidas — a Rita só tem status porque estes
 * valores vão em `allocated`. Calibragem (sugestão, o mestre ajusta):
 * Humano base é hp 32 / mp 23 / est 40 / atkMgc 4 / int 15 e o bônus do
 * Mago é mp +10 / atkMgc +4 / int +5 / res +2; a Rita fica bem acima de
 * um mago nível 1, mas longe de um boss — forte como suporte, limitada
 * a 3 turnos e 1 skill por turno.
 */
export const RITA_ALLOCATED_STATS: Stats = {
  hp: 70,
  mp: 65,
  est: 55,
  san: 100,
  atk: 6,
  atkMgc: 16,
  def: 10,
  res: 12,
  agi: 10,
  int: 20,
};

/** Máximo de participações do Chamado Temporal por dia. */
export const RITA_SUMMON_MAX_PER_DAY = 3;
/** Turnos que a Rita fica em cada participação. */
export const RITA_PARTICIPATION_TURNS = 3;
/** Máximo de pilhas de Crônica. */
export const RITA_CHRONICLE_MAX = 6;
/** HP com que o aliado fica quando o Paradoxo Temporal o salva (25%). */
export const RITA_PARADOX_REVIVE_HP_PCT = 25;

/* =========================================================
   ENTRADAS DE passiveState (fonte da verdade dentro do combate)
   ========================================================= */

export const RITA_ENTRY_CRONICA = "char:rita:cronica-temporal";
export const RITA_ENTRY_PARADOXO = "char:rita:paradoxo-temporal";
export const RITA_ENTRY_SKILL_TURN = "char:rita:skill-usada-neste-turno";

export function ritaSkillUsedEntryId(skillId: string): string {
  return `char:rita:${skillId}-usada`;
}

export function findRitaEntry(
  state: PassiveCombatState,
  ritaId: string,
  entryId: string,
): PassiveRuntimeEntry | undefined {
  return state.entries.find(
    (e) => e.characterId === ritaId && e.id === entryId,
  );
}

/**
 * Acha a Rita entre personagens (por nome normalizado, igual ao kit).
 * A loja usa isso para achar o id dela no combate sem guardar id fixo
 * (ela pode ser criada de novo a cada invocação).
 */
export function findRitaId(
  chars: Array<{ id: string; name: string } | undefined | null>,
): string | null {
  const found = chars.find(
    (c) => c && normalizeCharName(c.name) === RITA_NAME,
  );
  return found?.id ?? null;
}

/**
 * É a Rita especial (suporte temporário do Chamado Temporal)?
 *
 * Ela NÃO é personagem da party: não ocupa slot e não aparece em
 * lista nenhuma de personagens/NPCs, nem é selecionável para o lado
 * dos aliados ou dos inimigos na montagem do combate — a única
 * entrada dela é o Chamado Temporal, por 3 turnos. As listas usam
 * isto para escondê-la (inclusive uma Rita salva de antes da
 * correção) e a loja usa para recusar a seleção dela.
 *
 * Player/NPC comum chamado "Rita" não é escondido: precisa também da
 * identidade dela (Chronums/Atemporal ou o retrato sentinela), que o
 * Chamado sempre grava ao invocá-la.
 */
export function isSpecialRita(
  ch:
    | {
        name: string;
        raceId?: string;
        classId?: string;
        image?: string | null;
      }
    | undefined
    | null,
): boolean {
  if (!ch || normalizeCharName(ch.name) !== RITA_NAME) return false;
  return (
    ch.raceId === "chronums" ||
    ch.classId === "atemporal" ||
    ch.image === RITA_PORTRAIT ||
    ch.image === RITA_PORTRAIT_LEGACY_PATH
  );
}

/* =========================================================
   CONTADOR DIÁRIO (persistido — ver pontos de integração)
   ========================================================= */

export type RitaDayState = {
  /** Data local YYYY-MM-DD do contador. */
  date: string;
  participations: number;
};

export const RITA_DAY_STORAGE_KEY = "rita-chamado-dia";

export type RitaStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/** Data local no formato YYYY-MM-DD (o dia vira à meia-noite local). */
export function localDayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function emptyDayState(now = new Date()): RitaDayState {
  return { date: localDayKey(now), participations: 0 };
}

/** Pode invocar hoje? A virada do dia zera o contador. */
export function canSummonToday(
  day: RitaDayState,
  now = new Date(),
): boolean {
  if (day.date !== localDayKey(now)) return true;
  return day.participations < RITA_SUMMON_MAX_PER_DAY;
}

/**
 * Registra uma participação. Puro: devolve o novo estado e se foi
 * permitido. Se o dia virou, recomeça o contador em 1.
 */
export function recordParticipation(
  day: RitaDayState,
  now = new Date(),
): { day: RitaDayState; allowed: boolean } {
  const key = localDayKey(now);
  if (day.date !== key) {
    return { day: { date: key, participations: 1 }, allowed: true };
  }
  if (day.participations >= RITA_SUMMON_MAX_PER_DAY) {
    return { day, allowed: false };
  }
  return {
    day: { date: key, participations: day.participations + 1 },
    allowed: true,
  };
}

/** Lê o contador diário; estado ausente ou corrompido recomeça em 0. */
export function loadDayState(
  storage: RitaStorage | null | undefined,
  now = new Date(),
): RitaDayState {
  try {
    const raw = storage?.getItem(RITA_DAY_STORAGE_KEY) ?? null;
    if (raw) {
      const parsed = JSON.parse(raw) as RitaDayState;
      if (
        parsed &&
        typeof parsed.date === "string" &&
        typeof parsed.participations === "number"
      ) {
        return parsed;
      }
    }
  } catch {
    // Estado corrompido: recomeça do zero em vez de travar o Chamado.
  }
  return emptyDayState(now);
}

export function saveDayState(
  storage: RitaStorage | null | undefined,
  day: RitaDayState,
): void {
  try {
    storage?.setItem(RITA_DAY_STORAGE_KEY, JSON.stringify(day));
  } catch {
    // Sem armazenamento (ex.: SSR): o contador vive só na sessão.
  }
}

/* =========================================================
   ESTADO DA BATALHA (espelho das regras para a loja / UI)
   ========================================================= */

export type RitaBattleState = {
  summonedThisBattle: boolean;
  turnsRemaining: number;
  skillsUsed: string[];
  skillUsedThisTurn: boolean;
};

export function emptyBattleState(): RitaBattleState {
  return {
    summonedThisBattle: false,
    turnsRemaining: 0,
    skillsUsed: [],
    skillUsedThisTurn: false,
  };
}

/** Inicia uma participação: 3 turnos, nenhuma skill usada ainda. */
export function startParticipation(
  battle: RitaBattleState,
): RitaBattleState {
  return {
    summonedThisBattle: true,
    turnsRemaining: RITA_PARTICIPATION_TURNS,
    skillsUsed: [],
    skillUsedThisTurn: false,
  };
}

/**
 * Avança um turno da Rita. Devolve o novo estado e `leaves: true`
 * quando os 3 turnos acabaram e ela some.
 */
export function advanceRitaTurn(battle: RitaBattleState): {
  next: RitaBattleState;
  leaves: boolean;
} {
  if (!battle.summonedThisBattle || battle.turnsRemaining <= 0) {
    return { next: battle, leaves: false };
  }
  const turnsRemaining = battle.turnsRemaining - 1;
  return {
    next: { ...battle, turnsRemaining, skillUsedThisTurn: false },
    leaves: turnsRemaining <= 0,
  };
}

/** Pode usar esta skill agora? (1 por turno, 1x por skill por batalha) */
export function canUseSkill(
  battle: RitaBattleState,
  skillId: string,
): { ok: boolean; reason?: string } {
  if (!battle.summonedThisBattle) {
    return { ok: false, reason: "Rita não foi invocada nesta batalha" };
  }
  if (battle.turnsRemaining <= 0) {
    return { ok: false, reason: "A participação da Rita terminou" };
  }
  if (battle.skillUsedThisTurn) {
    return {
      ok: false,
      reason: "Rita já usou uma skill neste turno (1 skill por turno)",
    };
  }
  if (battle.skillsUsed.includes(skillId)) {
    return {
      ok: false,
      reason: "Esta skill já foi usada nesta batalha (1x por batalha)",
    };
  }
  return { ok: true };
}

export function recordSkillUse(
  battle: RitaBattleState,
  skillId: string,
): RitaBattleState {
  return {
    ...battle,
    skillsUsed: [...battle.skillsUsed, skillId],
    skillUsedThisTurn: true,
  };
}

/* =========================================================
   CRÔNICA / ASCENSÃO (ganchos da loja — ver BUILD-REPORT.md)
   ========================================================= */

/** Pilhas de Crônica atuais da Rita (0–6), lidas da entrada. */
export function ritaChronicle(
  state: PassiveCombatState,
  ritaId: string,
): number {
  return findRitaEntry(state, ritaId, RITA_ENTRY_CRONICA)?.stacks ?? 0;
}

/** Pilhas de Ascensão Cronal atuais da Rita, lidas da entrada. */
export function ritaAscensao(
  state: PassiveCombatState,
  ritaId: string,
): number {
  const entry = findRitaEntry(state, ritaId, RITA_ENTRY_CRONICA);
  return Number(entry?.meta?.ascensao ?? 0);
}

/**
 * Gancho "aliado usou uma habilidade": +1 Crônica (máx. 6).
 * A loja chama isso no bloco "Skill used" do store, depois de
 * qualquer skill de um aliado — só conta se a Rita estiver na batalha
 * (entrada de Crônica armada). Devolve false quando não contou.
 */
export function ritaOnAllySkillUsed(
  state: PassiveCombatState,
  ritaId: string,
): boolean {
  const entry = findRitaEntry(state, ritaId, RITA_ENTRY_CRONICA);
  if (!entry || !entry.active) return false;
  if (entry.stacks >= RITA_CHRONICLE_MAX) return false;
  entry.stacks += 1;
  return true;
}

/**
 * Desconto de MP com Ascensão Cronal: cada pilha vale 1 MP.
 * A loja chama isso no bloco de desconto de custo do kit, ANTES de
 * descontar o MP da skill — o kit sozinho não consegue devolver MP.
 * Consome as pilhas usadas e devolve quanto foi descontado.
 */
export function ritaAscensaoDiscount(
  state: PassiveCombatState,
  ritaId: string,
  costMp: number,
): number {
  const entry = findRitaEntry(state, ritaId, RITA_ENTRY_CRONICA);
  if (!entry || !entry.active) return 0;
  const ascensao = Number(entry.meta?.ascensao ?? 0);
  const discount = Math.max(0, Math.min(ascensao, costMp));
  if (discount > 0) {
    entry.meta = { ...entry.meta, ascensao: ascensao - discount };
  }
  return discount;
}

/* =========================================================
   ESTADO DO BOTÃO "CHAMADO TEMPORAL" (painel de combate)
   ========================================================= */

/** O que o botão "Chamado Temporal" mostra no painel de combate (liberado para mestre e players). */
export type RitaSummonButtonState = {
  /** Desabilitado quando não há combate ativo, a Rita já foi invocada
      nesta batalha ou as 3 participações do dia acabaram. */
  disabled: boolean;
  /** Motivo da desabilitação (mesmo texto que a loja registra no log
      quando o summon é negado); null quando o botão está habilitado. */
  reason: string | null;
  /** Participações que ainda restam hoje (0–3). */
  remainingToday: number;
  /** Turno atual da participação (1–3) enquanto a Rita está no
      combate; null quando ela não está participando. */
  activeTurn: number | null;
};

/**
 * Estado do botão, puro (sem loja/React) para o painel e para testes.
 * Não decide nada novo: só espelha as regras do `summonRita` da loja.
 */
export function ritaSummonButtonState(
  day: RitaDayState,
  battle: RitaBattleState | null,
  combatActive: boolean,
  now = new Date(),
): RitaSummonButtonState {
  const remainingToday =
    day.date === localDayKey(now)
      ? Math.max(0, RITA_SUMMON_MAX_PER_DAY - day.participations)
      : RITA_SUMMON_MAX_PER_DAY;
  const activeTurn =
    battle?.summonedThisBattle && battle.turnsRemaining > 0
      ? RITA_PARTICIPATION_TURNS - battle.turnsRemaining + 1
      : null;
  if (!combatActive) {
    return {
      disabled: true,
      reason: "Sem combate ativo — inicie o combate para invocar a Rita.",
      remainingToday,
      activeTurn,
    };
  }
  if (battle?.summonedThisBattle) {
    return {
      disabled: true,
      reason: "Rita já foi invocada nesta batalha (Chamado Temporal: 1x por batalha).",
      remainingToday,
      activeTurn,
    };
  }
  if (!canSummonToday(day, now)) {
    return {
      disabled: true,
      reason: "Chamado Temporal esgotado hoje — Rita já participou de 3 batalhas.",
      remainingToday,
      activeTurn,
    };
  }
  return { disabled: false, reason: null, remainingToday, activeTurn };
}
