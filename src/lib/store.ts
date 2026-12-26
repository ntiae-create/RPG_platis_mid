import {
  emptyWendigoMeta,
  resolveWendigoSkill,
  wendigoAbsorbShield,
  wendigoOnTurnAdvance,
  wendigoEstCostMultiplier,
  wendigoBlocksHeal,
  type WendigoMeta,
  emptyTsuchigumoMeta,
  resolveTsuchigumoSkill,
  tsuchiOnTurnAdvance,
  type TsuchigumoMeta,
  emptyCamazotzMeta,
  resolveCamazotzSkill,
  camazotzOnTurnAdvance,
  camazotzPlayerHealMult,
  type CamazotzMeta,
  emptyAmmitMeta,
  resolveAmmitSkill,
  ammitOnTurnAdvance,
  ammitRegisterHitTaken,
  ammitIncomingDamageMult,
  addWeight as ammitAddWeight,
  type AmmitMeta,
  emptyFenrirMeta,
  resolveFenrirSkill,
  fenrirOnTurnAdvance,
  fenrirWeakenGleipnir,
  fenrirAddFury,
  type FenrirMeta,
  emptyRaijuMeta,
  resolveRaijuSkill,
  raijuOnTurnAdvance,
  raijuMeleeReflect,
  raijuBlocksHeal,
  type RaijuMeta,
  emptyJormungandrMeta,
  resolveJormungandrSkill,
  jormungandrOnTurnAdvance,
  jormungandrPhysicalDamageTakenMult,
  type JormungandrMeta,
  emptyRatatoskrMeta,
  resolveRatatoskrSkill,
  ratatoskrOnTurnAdvance,
  ratatoskrFellTree,
  type RatatoskrMeta,
  emptyEikthyrnirMeta,
  resolveEikthyrnirSkill,
  eikthyrnirOnTurnAdvance,
  eikthyrnirOnDamaged,
  eikthyrnirApplyIncomingDamage,
  type EikthyrnirMeta,
  emptyHatiSkollMeta,
  createDuoHatiSkollMeta,
  twinApplyDamage,
  twinDisplayCurrent,
  twinActionOrder,
  twinBothDefeated,
  twinPickDamageTarget,
  resolveHatiSkill,
  resolveSkollSkill,
  hatiSkollOnTurnAdvance,
  twinOnBrotherFallen,
  type HatiSkollMeta,
  emptyHraesvelgrMeta,
  resolveHraesvelgrSkill,
  hraesvelgrOnTurnAdvance,
  hraesvelgrBlocksMelee,
  type HraesvelgrMeta,
} from "@/data/world-boss-kits";
import { getCharacterKit, getKitSkill, ritaKit } from "@/data/character-kits";
import {
  RITA_ALLOCATED_STATS,
  RITA_ENTRY_PARADOXO,
  RITA_LEVEL,
  RITA_NAME,
  RITA_PARADOX_REVIVE_HP_PCT,
  advanceRitaTurn,
  canSummonToday,
  emptyBattleState,
  emptyDayState,
  findRitaId,
  isSpecialRita,
  recordParticipation,
  ritaAscensao,
  ritaAscensaoDiscount,
  ritaOnAllySkillUsed,
  startParticipation,
  type RitaBattleState,
  type RitaDayState,
  RITA_PORTRAIT,
} from "@/lib/special-characters/rita-summon";
import { canUnlockTreeNode, getCharacterTree } from "@/data/character-trees";
import { rollDie } from "@/lib/utils";
import { parseSkillCommands, normalizeSkillPercent } from "./skill-command-runtime";
import type { TradeProposal, TradeCurrencyOffer, TradeKind, TradeP2PMessage } from "./trade/types";
import { applyTradeTransfer, buildOfferFromInventory, currencyTotal } from "./trade/engine";
import {
  addStatusEffect,
  removeStatusEffect,
  blockAffinityReaction,
  isAffinityReactionBlocked,
  resolveAffinityReaction,
  tickAffinityReactionBlocks,
  type AffinityReactionBlock,
} from "./status-effects";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { STATUS_EFFECTS } from "@/data/types";
import {
  DEFAULT_PLATIS_DATE,
  advancePlatisDate,
  isPlatisDate,
  type PlatisDate,
} from "@/data/calendar";
import type { StatusEffectInstance } from "@/data/types";
import type {
  Character,
  CombatEnemy,
  InventoryItem,
  ChatMsg,
  CombatLogEntry,
  MapEntity,
  Skill,
  StatKey,
  XamaSpirit,
} from "@/data/types";
import { CLASS_BY_ID } from "@/data/classes";
import { RACE_BY_ID } from "@/data/races";
import {
  INITIAL_RACE_IDS,
  raceItemProgress,
  raceItems,
} from "@/data/race-unlock";
import {
  BOSSES,
  GRID_H,
  GRID_W,
  WORLD_BOSS_DETAILS,
  type WorldBossSkill,
} from "@/data/world";
import { createCharacter, finalStats, getCharacterImage, makeEmptySkills, skillSlots } from "./stats";
import { applyDamage, attackCrit, resolveAttack, resolveEnemyAttack, type CombatKind } from "./combat";
import {
  ARENA_COLS,
  ARENA_ROWS,
  BOSS_PARTICIPANT_ID,
  MOVE_PER_TURN,
  canMoveParticipant,
  clampArenaPos,
  mirrorArenaPos,
  movementCost,
  resolveArenaSelfId,
} from "./combat-arena";
import {
  emptyPassiveState,
  raceCombatStart,
  classBufaoCombatStart,
  classCronomanteTryRewind,
  ARTIFICE_PROJECT_MP_COST,
  classArtificeProject,
  classArtificeProjectStats,
  classArtificeCanCreate,
  classArtificeMarkCompleted,
  classArtificeRegisterProject,
  classArtificeProjects,
  classArtificeIsProject,
  classArtificeRemoveProject,
  DUELISTA_CLONE_EST_COST,
  classDuelistaDomain,
  classDuelistaDomains,
  classDuelistaDomainOf,
  classDuelistaCanInteract,
  classDuelistaCapacity,
  classDuelistaPendingDomain,
  classDuelistaOpenDomain,
  classDuelistaCloseDomain,
  classDuelistaResetStacks,
  classDuelistaCloneStats,
  classDuelistaCanCreateClone,
  classDuelistaRegisterClone,
  classDuelistaClone,
  classDuelistaIsClone,
  classDuelistaCloneOwner,
  classDuelistaRemoveClone,
  classDuelistaSkillCost,
  classGladiadorSetAdversary,
  classGladiadorCanSteal,
  combatSetHidden,
  classCacadorRastroScan,
  classBatedorScan,
  classCavaleiroArmInvestida,
  classCavaleiroInvestidaPush,
  classMarioneteAbsorbDamage,
  classDomadorShareDamage,
  classPaladinoShareDamage,
  classFeiticeiroOnSkill,
  classRoninOnTurnStart,
  classRoninVengeanceOnAllyDefeated,
  classRoninVengeanceOnDefeated,
  classEspadachimOnTurn,
  classEspadachimCombatStart,
  classCavaleiroCelesteCombatStart,
  classCavaleiroCelesteArmDescida,
  classCavaleiroCelesteLandDescida,
  classCavaleiroCelesteResetTurn,
  classOraculoCombatStart,
  classOraculoPredict,
  classOraculoResolvePrediction,
  type OraculoPrediction,
  classArmadilheiroPrepare,
  classArmadilheiroTraps,
  classArmadilheiroStepOn,
  classArmadilheiroResolve,
  type ArmadilhaTipo,
  classElementalistaOnSkill,
  classAlquimistaSombrioOnSkill,
  classAlquimistaSombrioOnPoison,
  classRunomanteOnSkill,
  classXamaElementalOnSkill,
  classXamaChooseSpirit,
  classMongeArmMeditacao,
  classBruxoOnSkill,
  classCeifadorOnKill,
  classClerigoOnSupport,
  classClerigoMarkBlessed,
  classBufferHealerOnSupport,
  classBardoOnSupport,
  classNecromanteOnKill,
  NECROMANTE_SERVO_ALMA_COST,
  NECROMANTE_MAX_SERVOS,
  NECROMANTE_ALLY_ALMA_COST,
  NECROMANTE_ALLY_REVIVE_HP,
  classNecromanteAlmas,
  classNecromanteSpendAlmas,
  classNecromanteServoStats,
  classNecromanteRegisterCorpse,
  classNecromanteCorpses,
  classNecromanteConsumeCorpse,
  classNecromanteRegisterServo,
  classNecromanteServos,
  classNecromanteIsServo,
  classNecromanteRemoveServo,
  INVOCADOR_SUMMON_MP_COST,
  INVOCADOR_MAX_STACKS,
  INVOCADOR_ALEISTER_LEVEL,
  INVOCADOR_ALEISTER_ID,
  classInvocadorCreature,
  classInvocadorCreatureStats,
  classInvocadorAleisterStats,
  classInvocadorStacks,
  classInvocadorCanAleister,
  classInvocadorOnSummon,
  classInvocadorConsumeAleister,
  classInvocadorRegisterSummon,
  classInvocadorSummons,
  classInvocadorIsSummon,
  classInvocadorRemoveSummon,
  classPugilistaReset,
  classMagoOnSkill,
  classBufaoOnTurn,
  classDancarinoOnMove,
  classLanceiroOnEnemyMove,
  classDancarinoResetTurn,
  classDancarinoBlocksAgiEffect,
  raceAfterDamageTaken,
  raceHealReceivedMult,
  raceTurnStartHeal,
  tickPassiveDurations,
  isAllyNearby,
  raceOrcCombatStart,
  raceDoppelOnTurn,
  raceVampireOnSkill,
  raceAdaptStatusDuration,
  raceOnNegativeStatus,
  raceKitsuneOnAttackTurn,
  raceHomunculusTryReactivate,
  raceKitsuneJokerExtraStack,
  raceDoppelMirrorTurnReset,
  raceDoppelMirrorAbsorb,
  raceDoppelRoninDamageMult,
  raceDesperationStatMult,
  raceDoppelCheckDesperation,
  raceKitsuneCheckDesperation,
  raceKitsuneOnDamageTaken,
  raceUmbralOnArenaEnter,
  raceFaeOnNegativeStatus,
  raceUmbralCheckForm,
  raceIsUntargetable,
  raceDoppelAssimilate,
  raceDoppelTryRestore,
  raceDoppelCanAssimilate,
  isNaturalTerrain,
  raceVampireLifestealMult,
  classTankDamageTakenMult,
  classGuerreiroSetStance,
  classMarioneteCombatStart,
  classMarioneteRecreate,
  classMarioneteOnPuppetLost,
  classMarioneteSombranecoReady,
  classMarioneteConsumeSombraneco,
  classDomadorSetBond,
  classDomadorOnCreatureDefeated,
  classAssassinRecordFacing,
  classAssassinIsStealth,
  classPaladinoCombatStart,
  registerLazuliHit,
  computeTankShare,
  type PassiveCombatState,
  type PassiveRuntimeEntry,
} from "./passives";
import { xpToNextLevel } from "@/data/progression";
import { uid } from "./utils";

/**
 * Detecção de escondidos (Caçador 11/12/2026 + Batedor 12/12/2026):
 * varre os escondidos para cada Caçador e cada Batedor vivos em
 * combate. Rastro de Sangue grava o registro SÓ no estado do
 * Caçador (decisão do Jota: revela só pra ele — sem linha no log
 * compartilhado, que revelaria aos aliados; sem bônus). Olhos do
 * Predador marca o alvo como REVELADO por 2 turnos para todos os
 * aliados ("aliados próximos" = todos os aliados, o motor não tem
 * times) e devolve os recém-revelados para a loja registrar no log
 * compartilhado. Alvos: inimigos de `combatEnemies` (PvE) e
 * personagens (rival em duelo PvP; sem times, um aliado escondido
 * também seria detectado/revelado — mesma leitura das classes
 * anteriores). Posição sem registro usa o padrão do painel
 * (personagem x=1, inimigo x=14). Devolve estado novo + revelações
 * do Batedor, ou null se nada mudou.
 */
function scanHiddenDetection(
  state: PassiveCombatState,
  characters: Record<string, Character>,
  combatEnemies: Record<string, CombatEnemy>,
  combatParticipants: string[],
  combatPositions: Record<string, { x: number; y: number }>,
): { passiveState: PassiveCombatState; reveals: { batedorName: string; targetName: string }[] } | null {
  const detectors = combatParticipants
    .map((id) => characters[id])
    .filter((ch): ch is Character => Boolean(ch) && ch.current.hp > 0);
  const cacadores = detectors.filter((ch) => ch.classId === "cacador");
  const batedores = detectors.filter((ch) => ch.classId === "batedor");
  if (cacadores.length === 0 && batedores.length === 0) return null;
  if (!state.entries.some((e) => e.id === "combat:hidden" && e.active)) return null;
  const posOf = (id: string) =>
    combatPositions[id] ?? {
      x: combatEnemies[id] ? 14 : 1,
      y: Math.min(11, 2 + Math.max(0, combatParticipants.indexOf(id)) * 2),
    };
  const targets = [
    ...Object.values(combatEnemies).map((e) => ({ id: e.id, hp: e.current.hp, maxHp: e.stats.hp, pos: posOf(e.id) })),
    ...combatParticipants
      .map((id) => characters[id])
      .filter((ch): ch is Character => Boolean(ch))
      .map((ch) => ({ id: ch.id, hp: ch.current.hp, maxHp: finalStats(ch).hp, pos: posOf(ch.id) })),
  ];
  const st = { ...state, entries: state.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
  for (const cacador of cacadores) classCacadorRastroScan(st, cacador, targets);
  const reveals: { batedorName: string; targetName: string }[] = [];
  for (const batedor of batedores) {
    for (const targetId of classBatedorScan(st, batedor, targets, posOf(batedor.id))) {
      reveals.push({
        batedorName: batedor.name,
        targetName: (characters[targetId] ?? combatEnemies[targetId])?.name ?? targetId,
      });
    }
  }
  if (JSON.stringify(st.entries) === JSON.stringify(state.entries)) return null;
  return { passiveState: st, reveals };
}

/**
 * Oráculo — Presságio (12/12/2026): o inimigo previsto fez uma ação
 * (ataque básico, movimento ou skill) — resolve as previsões pendentes
 * sobre ele. Acertou o tipo = +1 stack (3 = esquiva automática armada
 * contra ele); fez outra coisa = sem stack e a previsão expira. Quem
 * chama: rollCombat (ataque/skill, no fim da rolagem — depois da
 * esquiva do resolver, para o stack novo não ser zerado por ela) e
 * moveCombatParticipant (movimento). Contra-ataque, empurrão forçado
 * e ação bloqueada por stun/freeze/immobilize NÃO resolvem: a
 * previsão continua valendo para a próxima ação de verdade dele.
 * Devolve o estado novo + linhas de log, ou null se nada resolveu.
 */
function resolveOraculoPredictions(
  state: PassiveCombatState,
  characters: Record<string, Character>,
  combatEnemies: Record<string, CombatEnemy>,
  actorId: string,
  kind: OraculoPrediction,
): { passiveState: PassiveCombatState; logTexts: string[] } | null {
  if (!state.entries.some(
    (e) => e.id === "class:oraculo:prep" && e.meta?.predictTargetId === actorId,
  )) return null;
  const st = { ...state, entries: state.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
  const results = classOraculoResolvePrediction(st, actorId, kind);
  if (results.length === 0) return null;
  const actorName = (characters[actorId] ?? combatEnemies[actorId])?.name ?? actorId;
  return {
    passiveState: st,
    logTexts: results.map(
      (r) => `${characters[r.oraculoId]?.name ?? "Oráculo"}: ${r.note} (${actorName} fez ${kind})`,
    ),
  };
}

export type Role = "jogador" | "mestre";

export type WorldBossCooldown = {
  skillName: string;
  remaining: number;
};

export type WorldBossEffect = {
  id: string;
  name: string;
  stacks: number;
  duration: number | null;
  source: "boss" | "player" | "system";
  targetId: string;
  damageValues?: number[];
};

export type WorldBossCombatState = {
  bossId: string;
  level: number;
  current: {
    hp: number;
    mp: number;
    est: number;
    san: number;
  };
  turnOrder: string[];
  turnIndex: number;
  round: number;
  targetId: string | null;
  effects: WorldBossEffect[];
  cooldowns: WorldBossCooldown[];
  affinityReactionBlocks: AffinityReactionBlock[];
  /** Kit Wendigo (só bossId === wendigo) */
  wendigoMeta?: WendigoMeta;
  tsuchigumoMeta?: TsuchigumoMeta;
  camazotzMeta?: CamazotzMeta;
  ammitMeta?: AmmitMeta;
  fenrirMeta?: FenrirMeta;
  raijuMeta?: RaijuMeta;
  jormungandrMeta?: JormungandrMeta;
  ratatoskrMeta?: RatatoskrMeta;
  eikthyrnirMeta?: EikthyrnirMeta;
  hatiSkollMeta?: HatiSkollMeta;
  hraesvelgrMeta?: HraesvelgrMeta;
};
export type MesaTab =
  | "personagem"
  | "mapa"
  | "combate"
  | "config-combate"
  | "habilidades"
  | "inventario"
  | "mundo"
  | "mesa";

export type LayerFrame = { x: number; y: number };

export type MasterEventType =
  | "cte"
  | "emboscada"
  | "escolha"
  | "puzzle"
  | "teste"
  | "narrativo";

export type MasterEventStatus =
  | "rascunho"
  | "ativo"
  | "resolvido"
  | "cancelado";

export type MasterEventCteStatus =
  | "aguardando"
  | "executado";

export type MasterEventCteResult =
  | "sucesso"
  | "falha";

export type MasterEventTarget =
  | "todos"
  | "jogadores"
  | "especificos";

export type MasterEventChoice = {
  id: string;
  label: string;
  consequence?: string;
};

export type MasterEventEncounter = {
  name: string;
  description: string;
  level?: number;
  quantity?: number;
};

export type MasterEventTrap = {
  name: string;
  description: string;
  difficulty?: number;
  trigger?: "manual" | "entrada" | "movimento";
};

export type MasterEventReward = {
  xp?: number;
  brasao?: number;
  bronze?: number;
  silver?: number;
  gold?: number;
  platinum?: number;
  itemIds?: string[];
};

export type QuestStatus = "rascunho" | "publicada" | "concluida" | "cancelada";
export type Quest = {
  id: string;
  title: string;
  description: string;
  objective: string;
  difficulty: string;
  status: QuestStatus;
  createdAt: number;
  completedAt?: number;
  reward: { xp?: number; brasao?: number; bronze?: number; silver?: number; gold?: number; platinum?: number };
  participations: { characterId: string; status: "aceita" | "recusada" | "concluida"; acceptedAt?: number; rewardedAt?: number; rewardSnapshot?: { xp?: number; brasao?: number; bronze?: number; silver?: number; gold?: number; platinum?: number } }[];
};

export type MasterEvent = {
  id: string;
  type: MasterEventType;
  title: string;
  description: string;
  status: MasterEventStatus;
  createdAt: number;

  target: MasterEventTarget;
  targetCharacterIds: string[];

  timerMs?: number;

  cteStatus?: MasterEventCteStatus;
  cteResult?: MasterEventCteResult;
  cteExecutedAt?: number;


  choices?: MasterEventChoice[];

  puzzleAnswer?: string;

  testAttribute?: string;
  testDifficulty?: number;

  encounter?: MasterEventEncounter;

  trap?: MasterEventTrap;

  reward?: MasterEventReward;
};

type AppState = {
  version: number;
  role: Role | null;
  selfId: string | null;
  /**
   * Raças desbloqueadas na conta do player (desenho do Jota,
   * 12/12/2026): juntar os 3 itens de uma raça e mudar para ela
   * desbloqueia a raça na conta — personagem novo pode nascer
   * nela. A conta é o perfil local deste aparelho (não há login):
   * a lista é persistida aqui e também espelhada em
   * `Character.unlockedRaces`, que viaja na ficha pelo P2P.
   */
  accountUnlockedRaces: string[];
  /**
   * Nome declarado pelo jogador no seletor "Sou o..." da arena — o
   * vínculo por nome de quem ele controla (ver combat-arena.ts).
   * Persistido: sobrevive a recarregar a página.
   */
  arenaIdentityName: string | null;
  characters: Record<string, Character>;
  npcs: Record<string, Character>;
  shopCatalog: InventoryItem[];
  combatNpcIds: string[];
  slots: (string | null)[];
  masterId: string | null;
  movementLocked: boolean;
  showGrid: boolean;
  worldMapView: "map" | "globe";
  continentId: string | null;
  layer: number;
  layers: LayerFrame[];
  viewX: number;
  viewY: number;
  explored: Record<string, string[]>;
  entities: MapEntity[];
  hiddenEntities: string[];
  combatActive: boolean;
  combatMode: "normal" | "world-boss";
  combatParticipants: string[];
  combatXpParticipants: string[];
  combatPositions: Record<string, { x: number; y: number }>;
  /** Casas de movimento restantes neste turno, por participante. */
  combatMovement: Record<string, number>;
  /**
   * Quem está voando na arena, por participante. Conceito geral para
   * seres voadores (o primeiro é o Hræsvelgr, cujo `airborne` do meta
   * é espelhado aqui em `combatAirborne["world-boss"]`). Sincronizado
   * pelo snapshot de combate, como combatMovement.
   */
  combatAirborne: Record<string, boolean>;
  allowBossEscape: boolean;
  attackerId: string | null;
  defenderId: string | null;
  combatEnemies: Record<string, CombatEnemy>;
  combatStatusEffects: StatusEffectInstance[];
  combatPassiveState: PassiveCombatState;
  /** Chamado Temporal da Rita: participações do dia (persistido). */
  ritaSummonDay: RitaDayState;
  /** Chamado Temporal da Rita: estado da participação na batalha atual (só combate, não persistido). */
  ritaBattle: RitaBattleState | null;
  /** Retratos de HP/MP/EST no início dos turnos (Cronomante — Retrocesso):
   * por personagem, até 2 retratos: [início do turno anterior, início do
   * turno atual]. Vazio no 1º turno (sem retrato anterior). */
  combatTurnSnapshots: Record<string, { hp: number; mp: number; est: number }[]>;
  combatArena: string | null;
  worldBossCombat: WorldBossCombatState | null;
  worldBossId: string | null;
  combatOrder: string[];
  combatTurnIndex: number;
  combatRound: number;
  combatLog: CombatLogEntry[];
  lastRoll: {
    sides: number;
    value: number;
    attacker: number;
    defender: number;
    label: string;
  } | null;
  pendingCounter: { defenderId: string; attackerId: string } | null;
  combatXpAward: number;
  chat: ChatMsg[];
  tab: MesaTab;
  trap: { cell: string; remaining: number; armed: boolean } | null;
  masterEvents: MasterEvent[];
  createQuest: (quest: Quest) => void;
  updateQuest: (id: string, updates: Partial<Quest>) => void;
  respondToQuest: (questId: string, characterId: string, accept: boolean) => void;
  completeQuest: (questId: string, characterId: string) => void;
  quests: Quest[];
  syncQuests: (quests: Quest[]) => void;
  /** Data atual da campanha no calendário de Platis (ano de 333 dias). */
  platisDate: PlatisDate;
  advancePlatisDay: () => void;
  setPlatisDate: (date: PlatisDate) => void;
  syncPlatisDate: (date: PlatisDate) => void;
  activeMasterEventId: string | null;

  setRole: (role: Role) => void;
  setTab: (tab: MesaTab) => void;
  createMasterEvent: (event: MasterEvent) => void;
  activateMasterEvent: (id: string) => void;
  resolveMasterEvent: (id: string) => void;
  cancelMasterEvent: (id: string) => void;
  respondToCte: (id: string, result: "sucesso" | "falha") => void;
  clearActiveMasterEvent: () => void;
  addCharacter: (ch: Character, asSelf?: boolean) => void;
  createNpc: (npc: Character) => void;
  addNpcToCombat: (npcId: string) => void;
  addNpcAsEnemy: (npcId: string) => void;
  updateNpc: (id: string, patch: Partial<Character>) => void;
  removeNpc: (id: string) => void;
  grantNpcXp: (id: string, amount: number) => void;
  publishCharacterAsNpc: (characterId: string) => void;
  setActiveMasterCharacter: (characterId: string) => void;
  removeCharacter: (characterId: string) => void;
  updateSelf: (patch: Partial<Character>) => void;
  patchCharacter: (id: string, patch: Partial<Character>) => void;
  /**
   * Aplica uma ficha recebida de outro aparelho (P2P). Recusa cópia
   * mais antiga que a local (carimbo `updatedAt`) para uma ficha
   * reenviada ao reconectar não apagar alteração mais nova — ex.:
   * item entregue pelo mestre enquanto o player estava fora.
   * Retorna se aplicou.
   */
  receiveRemoteCharacter: (ch: Character) => boolean;
  seedDemo: () => void;
  resetAll: () => void;

  submitSkill: (slot: number, skill: Omit<Skill, "id" | "slot" | "status">) => void;
  masterSkill: (
    characterId: string,
    skillId: string,
    action: "approve" | "reject" | "edit",
    edit?: Partial<Skill>,
  ) => void;
  setPersonalPassive: (name: string, description: string) => void;

  grantXp: (characterId: string, amount: number) => void;
  grantBrasaoXp: (characterId: string, amount: number) => void;
  completeQuestAndReward: (questId: string) => string[];
  spendAttr: (key: StatKey, pool?: boolean) => void;
  /**
   * Mudança de raça (desenho do Jota, 12/12/2026): exige os 3
   * itens específicos da raça alvo no inventário, consome os 3,
   * desbloqueia a raça na conta do player e muda o personagem —
   * nível volta para 1 com status/passiva da raça nova; classe,
   * afinidade, habilidades e o resto ficam. Sem troca livre:
   * mudar de novo (inclusive de volta a uma inicial) pede os 3
   * itens da raça alvo outra vez. Retorna se a mudança valeu.
   */
  changeRace: (characterId: string, raceId: string) => boolean;

  setWorldMapView: (view: "map" | "globe") => void;
  openContinent: (id: string) => void;
  closeContinent: () => void;
  zoomIntoCell: (x: number, y: number) => void;
  zoomOut: () => void;
  panTo: (x: number, y: number) => void;
  moveSelf: (dx: number, dy: number) => void;
  teleport: (characterId: string, x: number, y: number) => void;
  toggleGrid: () => void;
  toggleLock: () => void;
  toggleHidden: (id: string) => void;
  addEntity: (e: Omit<MapEntity, "id">) => void;
  centerOn: (characterId: string) => void;

  selectFighter: (which: "attacker" | "defender", id: string | null) => void;
  toggleCombatParticipant: (id: string) => void;
  moveCombatParticipant: (id: string, x: number, y: number) => void;
  /** Marca um participante como voador (ou não) na arena. */
  setCombatAirborne: (id: string, airborne: boolean) => void;
  /** Declara o nome do personagem que o jogador controla na arena. */
  setArenaIdentityName: (name: string | null) => void;
  setAllowBossEscape: (value: boolean) => void;
  startCombat: () => void;
  setCombatArena: (arenaId: string) => void;
  setWarriorStance: (characterId: string, stance: "ofensiva" | "defensiva" | "mobilidade") => void;
  armCavaleiroInvestida: (characterId: string) => void;
  /** Monge — Meditação: adia o turno (perde a vez, ataca no fim da rodada com +20% do ATK). */
  meditateMonge: (characterId: string) => void;
  /** Oráculo — Presságio: prever é a ação do turno (escolhe 1 inimigo + tipo da próxima ação dele; gasta o turno). */
  predictOraculo: (characterId: string, targetId: string, kind: OraculoPrediction) => void;
  /** Armadilheiro — Armadilha Mortal: preparar é a ação do turno (casa do grid escolhida no painel, máx. 3 ativas). */
  prepareArmadilha: (characterId: string, x: number, y: number) => void;
  /** Armadilheiro: armadilha disparada fica pendente e SÓ o mestre da mesa escolhe o tipo na ativação. */
  resolveArmadilha: (pendingId: string, tipo: ArmadilhaTipo) => void;
  /** Necromante — Servos da Morte: reviver é a ação do turno. Com 3 Almas (consome 3) revive 1 inimigo derrotado como Servo com 50% dos atributos (máx. 3 Servos); o Servo entra na ordem logo depois do Necromante e age na vez dele. Quem clica é quem controla o Necromante (jogador ou mestre operando o painel) — não é concessão do mestre, porque nasce da passiva e custa as Almas do jogador. */
  reviveNecromanteServo: (characterId: string, targetId: string) => boolean;
  /** Necromante: com 15 Almas (consome as 15) revive 1 aliado derrotado com 10 HP; ele volta na ordem logo depois do Necromante. Também é a ação do turno. */
  reviveNecromanteAlly: (characterId: string, targetId: string) => boolean;
  /** Invocador — Vínculo de Invocação: invocar é a ação do turno e custa 10 MP. 1 criatura ativa por Invocador (nova invocação substitui a atual); ela entra na ordem logo depois dele e age na vez dele. Criatura diferente da anterior = +1 stack; com 5 stacks e nível 20, creatureId "aleister" invoca o ALEISTER (dobro dos atributos básicos, consome os 5 stacks). Quem clica é quem controla o Invocador — não é concessão do mestre, porque custa o MP dele. */
  summonInvocadorCreature: (characterId: string, creatureId: string) => boolean;
  useSombraneco: (characterId: string, targetId: string) => void;
  /** Cavaleiro Celeste — Descida Celestial: ação livre 1x por turno enquanto aéreo (+30% de dano, pousa no chão, não gasta a ação do turno). */
  descidaCelestial: (characterId: string) => void;
  setGladiadorAdversary: (characterId: string, targetId: string) => void;
  /** Xamã — Pacto dos Espíritos: escolha do espírito no início da batalha (decisão do Jota, 12/12/2026). Quem escolhe é quem controla o Xamã (jogador dono ou mestre operando o painel) — não é concessão do mestre. Escolhido, fica travado até o fim da batalha (nova escolha é recusada) e reseta com o estado de combate; na próxima batalha escolhe de novo. Sem escolha, nenhum ramo ativo. Retorna se a escolha valeu. */
  chooseXamaSpirit: (characterId: string, spirit: XamaSpirit) => boolean;
  /** Estado escondido de combate (mestre marca — ainda não há skill de furtividade; base do Rastro do Caçador e dos Olhos do Predador do Batedor). */
  setCombatHidden: (targetId: string, hidden: boolean) => void;
  /** Re-varre a detecção de escondidos: Rastro de cada Caçador (registro só dele, sem log) + Olhos do Predador de cada Batedor (revela aos aliados por 2 turnos, com log). */
  refreshHiddenDetection: () => void;
  /** Alias de refreshHiddenDetection (nome antigo, do lote do Caçador). */
  refreshCacadorRastro: () => void;
  /** Artífice — Mestre das Criações: criar projeto é a ação do turno e custa 10 MP. Cada projeto (1=1/3, 2=2/3, 3=100% básicos/90% HP-MP; tier 4 = Engenhoca Viva, 175%/100%, após completar os 3) entra na arena como entidade própria, na ordem logo depois do Artífice. Projetos coexistem (1 de cada), ordem obrigatória 1→2→3, destruído pode ser refeito e a Engenhoca soma. Quem clica é quem controla o Artífice — não é concessão do mestre, porque custa o MP dele. */
  createArtificeProject: (characterId: string, tier: 1 | 2 | 3 | 4) => boolean;
  /** Duelista — Domínio do Duelo: criar o Clone é a ação do turno e custa 10 EST. O Clone entra com 50% dos atributos, na ordem logo depois do Duelista, controlado por ele; dentro do Domínio ele entra no Domínio (1 Clone por ativação). Quem clica é quem controla o Duelista — não é concessão do mestre, porque custa o EST dele. */
  createDuelistaClone: (characterId: string) => boolean;
  tryCronomanteRewind: (characterId: string, targetId: string) => void;
  /** Invoca a Rita no combate (Chamado Temporal: 1x por batalha, máx. 3 participações por dia). */
  summonRita: () => boolean;
  /** Paradoxo Temporal da Rita: salva um aliado com 25% do HP (1x por batalha; o mestre aplica). */
  tryRitaParadoxo: (targetId: string) => void;
  setPaladinoOath: (characterId: string, allyId: string) => void;
  /** Laço Bestial: só o mestre da mesa concede a fera e escolhe o rank (HP base = % do HP máximo do Domador, ceil; padrão D). */
  setDomadorBond: (characterId: string, rank?: string) => void;
  /** Nova Marionete / definir rank (HP cheio): só o mestre da mesa concede e escolhe o rank (padrão D). */
  recreateMarionete: (characterId: string, rank?: string) => void;
  assimilateTarget: (doppelId: string, targetId: string) => void;
  startWorldBossCombat: (bossId: string, level: number) => void;
  worldBossAttack: (characterId: string) => void;
  worldBossMasterAction: (skillName: string | null, targetId: string) => void;
  nextWorldBossTurn: (skillName?: string | null, targetId?: string) => void;
  nextTurn: () => void;
  endCombat: () => void;
  applyCombatStatusEffect: (effectId: string, targetId: string, options?: { sourceId?: string; stacks?: number; duration?: number | null; power?: number }) => boolean;
  removeCombatStatusEffect: (effectId: string, targetId: string) => void;
  clearCombatStatusEffects: () => void;
  addCombatEnemy: (enemy: Omit<CombatEnemy, "id">) => void;
  setWorldBoss: (id: string | null) => void;
  removeCombatEnemy: (id: string) => void;
  removeCombatEnemySkill: (enemyId: string, skillId: string) => void;
  updateCombatEnemySkill: (
    enemyId: string,
    skillId: string,
    patch: Partial<Skill>,
  ) => void;
  clearCombatLog: () => void;
  rollCombat: (kind: CombatKind, skillId?: string) => void;
  attemptEscape: (characterId: string) => void;
  resolveCounter: (mode: "attack" | "defend") => void;
  rollLoose: (sides: number) => void;
  setCombatXpAward: (n: number) => void;
  awardCombatXp: () => void;

  sendChat: (text: string, fromName?: string) => void;
  buyMysteryBox: () => void;
  equipItem: (itemId: string) => void;
  equipItemFor: (characterId: string, itemId: string) => void;
  unequipItemFor: (characterId: string, slot: "arma" | "armadura" | "botas" | "reliquia" | "colar") => void;
  useItemFor: (characterId: string, itemId: string) => void;
  restoreVitals: (characterId: string) => void;
  /** Mestre: HP, MP, EST e Sanidade cheios de todos os personagens da mesa. Retorna quantos foram restaurados. */
  healAllCharacters: () => number;
  unequipItem: (slot: "arma" | "armadura" | "botas" | "reliquia" | "colar") => void;
  discardItem: (itemId: string) => void;
  useItem: (itemId: string) => void;
  grantItem: (characterId: string, item: InventoryItem) => void;
  trades: TradeProposal[];
  createTradeProposal: (input: {
    kind: TradeKind;
    toCharacterId: string;
    fromItems: { itemId: string; qty: number }[];
    toItems?: { itemId: string; qty: number }[];
    fromCurrency?: TradeCurrencyOffer;
    toCurrency?: TradeCurrencyOffer;
  }) => string | null;
  acceptTradeProposal: (tradeId: string) => boolean;
  rejectTradeProposal: (tradeId: string) => void;
  cancelTradeProposal: (tradeId: string) => void;
  /**
   * Aplica uma mensagem de negociação vinda de outro aparelho
   * (proposta nova, aceite, recusa ou cancelamento). Cada aparelho
   * aplica a transferência no máximo uma vez: proposta já em estado
   * final não transfere de novo, então reenvios são inofensivos.
   */
  receiveTradeMessage: (message: TradeP2PMessage) => void;
  addShopListing: (item: InventoryItem) => void;
  removeShopListing: (itemId: string) => void;
  buyFromShop: (characterId: string, itemId: string) => boolean;
  grantCurrency: (characterId: string, amount: { bronze?: number; silver?: number; gold?: number; platinum?: number }) => void;
  /** Dá pontos de raízes ao personagem (recompensa de missão). */
  grantRootPoints: (characterId: string, amount: number) => void;
  /** Desbloqueia um nó da árvore do personagem gastando 1 ponto de raiz. */
  unlockTreeNode: (characterId: string, nodeId: string) => boolean;
  disarmTrap: () => void;
};

const SAVE_VERSION = 1;

const persistStorage = createJSONStorage(() => {
  if (typeof window === "undefined") {
    return {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
  }
  return localStorage;
});

function empty(): Pick<
  AppState,
  | "version"
  | "role"
  | "selfId"
  | "accountUnlockedRaces"
  | "arenaIdentityName"
  | "characters"
  | "npcs"
  | "trades"
  | "shopCatalog"
  | "combatNpcIds"
  | "slots"
  | "masterId"
  | "movementLocked"
  | "showGrid"
  | "worldMapView"
  | "continentId"
  | "layer"
  | "layers"
  | "viewX"
  | "viewY"
  | "explored"
  | "entities"
  | "hiddenEntities"
  | "combatActive"
  | "combatMode"
  | "combatParticipants"
  | "combatXpParticipants"
  | "combatPositions"
  | "combatMovement"
  | "combatAirborne"
  | "allowBossEscape"
  | "combatOrder"
  | "combatTurnIndex"
  | "combatRound"
  | "attackerId"
  | "combatEnemies"
  | "combatStatusEffects"
  | "combatPassiveState"
  | "ritaSummonDay"
  | "ritaBattle"
  | "combatTurnSnapshots"
  | "combatArena"
  | "worldBossId"
  | "worldBossCombat"
  | "defenderId"
  | "combatLog"
  | "lastRoll"
  | "pendingCounter"
  | "combatXpAward"
  | "chat"
  | "tab"
  | "trap"
  | "masterEvents"
  | "activeMasterEventId"
  | "quests"
  | "platisDate"
> {
  return {
    version: SAVE_VERSION,
    role: null,
    selfId: null,
    accountUnlockedRaces: [...INITIAL_RACE_IDS],
    arenaIdentityName: null,
    characters: {},
    npcs: {},
    trades: [],
    shopCatalog: [],
    combatNpcIds: [],
    slots: Array.from({ length: 8 }, () => null),
    masterId: null,
    movementLocked: false,
    showGrid: true,
    worldMapView: "map",
    continentId: null,
    layer: 0,
    layers: [],
    viewX: 990,
    viewY: 1490,
    explored: {},
    entities: [],
    hiddenEntities: [],
    combatActive: false,
    combatMode: "normal",
    combatParticipants: [],
    combatXpParticipants: [],
    combatPositions: {},
    combatMovement: {},
    combatAirborne: {},
    allowBossEscape: false,
    attackerId: null,
    combatEnemies: {},
    combatStatusEffects: [],
    combatPassiveState: emptyPassiveState(),
    ritaSummonDay: emptyDayState(),
    ritaBattle: null,
    combatTurnSnapshots: {},
    combatArena: null,
    worldBossId: null,
    worldBossCombat: null,
    defenderId: null,
    combatOrder: [],
    combatTurnIndex: 0,
    combatRound: 0,
    combatLog: [],
    lastRoll: null,
    pendingCounter: null,
    combatXpAward: 50,
    chat: [],
    tab: "personagem",
    trap: null,
    masterEvents: [],
    quests: [],
    platisDate: { ...DEFAULT_PLATIS_DATE },
    activeMasterEventId: null,
  };
}

function demoParty(): Character[] {
  const kael = createCharacter({
    name: "Kael Vard",
    raceId: "humano",
    classId: "guerreiro",
    affinityId: "fogo",
  });
  kael.isDemo = true;
  kael.position = { continentId: "platis", layer: 0, x: 1002, y: 1500 };
  kael.skills[0] = {
    ...kael.skills[0],
    name: "Corte Ardente",
    description: "Golpe em arco que deixa brasa no ferro.",
    type: "ataque",
    cost: { hp: 0, mp: 0, est: 4 },
    status: "approved",
  };

  const lyra = createCharacter({
    name: "Lyra Quel",
    raceId: "elfo",
    classId: "mago",
    affinityId: "luz",
  });
  lyra.isDemo = true;
  lyra.position = { continentId: "platis", layer: 0, x: 998, y: 1501 };
  lyra.skills[0] = {
    ...lyra.skills[0],
    name: "Octagrama Menor",
    description: "Selo de luz que fere e marca.",
    type: "ataque-magico",
    cost: { hp: 0, mp: 8, est: 0 },
    status: "approved",
  };

  const rusk = createCharacter({
    name: "Rusk",
    raceId: "besta",
    classId: "berserk",
    affinityId: "fisico",
  });
  rusk.isDemo = true;
  rusk.position = { continentId: "platis", layer: 0, x: 1001, y: 1498 };
  rusk.skills[0] = {
    ...rusk.skills[0],
    name: "Dilacerar",
    description: "Investida em linha reta.",
    type: "ataque",
    cost: { hp: 0, mp: 0, est: 5 },
    status: "approved",
  };

  return [kael, lyra, rusk];
}

/**
 * Área de perigo do Boss mundial (desenho do Jota, 12/12/2026):
 * quadrado de 20x20 ao redor do Boss — 10 casas para cada lado
 * na grade de exploração, borda incluída. Entrar nessa área
 * andando dispara a Boss fight (moveSelf), e o mapa pinta a
 * mesma área em vermelho translúcido (continent-grid). Gatilho
 * e desenho usam esta constante e estes limites para nunca
 * dessincronizarem. (Era 40x40; o Jota achou muita coisa.)
 */
export const WORLD_BOSS_DANGER_RADIUS = 10;

export function worldBossDangerBounds(bossX: number, bossY: number) {
  return {
    minX: bossX - WORLD_BOSS_DANGER_RADIUS,
    maxX: bossX + WORLD_BOSS_DANGER_RADIUS,
    minY: bossY - WORLD_BOSS_DANGER_RADIUS,
    maxY: bossY + WORLD_BOSS_DANGER_RADIUS,
  };
}

export function insideWorldBossDangerArea(
  bossX: number,
  bossY: number,
  x: number,
  y: number,
): boolean {
  const b = worldBossDangerBounds(bossX, bossY);
  return x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
}

function bossEntities(): MapEntity[] {
  return BOSSES.map((b) => ({
    id: `boss-${b.id}`,
    kind: "boss" as const,
    name: b.name,
    continentId: b.continentId,
    // Layer 1 = grade do continente (2000x3000), onde o jogador
    // anda. Era 0, e o gatilho de proximidade exigia a mesma layer
    // do movimento (1, ou 2/3 no zoom) — nunca disparava.
    layer: 1,
    x: 400 + (hash(b.id) % 1200),
    y: 500 + (hash(b.id + "y") % 2000),
    hp: 120 + b.bonusPct,
    hpMax: 120 + b.bonusPct,
  }));
}

/**
 * Garante as entidades dos Bosses mundiais na lista. Save antigo
 * pode ter entities sem nenhum Boss (antes eles só eram semeados
 * se a lista estivesse completamente vazia) — sem entidade, o
 * Boss nem aparece no mapa e a proximidade nunca dispara.
 */
function withBossEntities(entities: MapEntity[]): MapEntity[] {
  const present = new Set(entities.map((e) => e.id));
  const missing = bossEntities().filter((e) => !present.has(e.id));
  return missing.length ? [...missing, ...entities] : entities;
}

/**
 * Fim da Boss fight (12/12/2026): antes não havia saída — vitória
 * e derrota não encerravam o combate e o endCombat era bloqueado
 * no modo world-boss, prendendo a party em combatActive para
 * sempre. Agora vitória (Boss a 0 HP), derrota (todos os players
 * a 0 HP) e o encerramento manual do mestre fecham a luta.
 */
function worldBossOutcome(s: AppState): "vitoria" | "derrota" | null {
  const combat = s.worldBossCombat;
  if (!combat || !s.combatActive || s.combatMode !== "world-boss") return null;
  if (combat.current.hp <= 0) return "vitoria";
  const playerIds = combat.turnOrder.filter((id) => id !== "world-boss");
  if (
    playerIds.length > 0 &&
    playerIds.every((id) => (s.characters[id]?.current.hp ?? 0) <= 0)
  ) {
    return "derrota";
  }
  return null;
}

function worldBossName(s: AppState): string {
  const bossId = s.worldBossCombat?.bossId;
  return (
    BOSSES.find((b) => b.id === bossId)?.name ??
    WORLD_BOSS_DETAILS.find((b) => b.id === bossId)?.creatureType ??
    "Boss mundial"
  );
}

function worldBossEndPatch(s: AppState, message: string): Partial<AppState> {
  return {
    combatActive: false,
    combatMode: "normal",
    worldBossCombat: null,
    combatParticipants: [],
    combatXpParticipants: [],
    combatOrder: [],
    combatTurnIndex: 0,
    combatRound: 0,
    attackerId: null,
    combatEnemies: {},
    combatPositions: {},
    combatMovement: {},
    combatAirborne: {},
    combatStatusEffects: [],
    combatPassiveState: emptyPassiveState(),
    ritaBattle: null,
    combatTurnSnapshots: {},
    defenderId: null,
    pendingCounter: null,
    combatLog: [
      { id: uid("lg"), at: Date.now(), kind: "system" as const, text: message },
      ...s.combatLog,
    ].slice(0, 80),
  };
}

/** Se a Boss fight já acabou (vitória/derrota), aplica o fim e retorna true. */
function finishWorldBossIfEnded(
  get: () => AppState,
  set: (patch: Partial<AppState>) => void,
): boolean {
  const s = get();
  const outcome = worldBossOutcome(s);
  if (!outcome) return false;
  const name = worldBossName(s);
  set(
    worldBossEndPatch(
      s,
      outcome === "vitoria"
        ? `Boss mundial derrotado: ${name}. Combate encerrado.`
        : `Todos os jogadores caíram diante de ${name}. Combate encerrado.`,
    ),
  );
  return true;
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function exploreKey(characterId: string, continentId: string, layer: number) {
  return `${characterId}:${continentId}:${layer}`;
}

function addWorldBossEffect(
  effects: WorldBossEffect[],
  effect: Omit<WorldBossEffect, "stacks"> & { stacks?: number },
): WorldBossEffect[] {
  const existing = effects.find(
    (item) =>
      item.id === effect.id &&
      item.targetId === effect.targetId,
  );

  const maxStacks = STATUS_EFFECTS[effect.id]?.maxStacks;

  if (existing) {
    const nextStacks = existing.stacks + (effect.stacks ?? 1);

    return effects.map((item) =>
      item === existing
        ? {
            ...item,
            stacks:
              maxStacks !== undefined
                ? Math.min(maxStacks, nextStacks)
                : nextStacks,
            duration: effect.duration,
          }
        : item,
    );
  }

  const initialStacks = effect.stacks ?? 1;

  return [
    ...effects,
    {
      ...effect,
      stacks:
        maxStacks !== undefined
          ? Math.min(maxStacks, initialStacks)
          : initialStacks,
    },
  ];
}

function tickWorldBossEffects(
  effects: WorldBossEffect[],
): WorldBossEffect[] {
  return effects
    .map((effect) =>
      effect.duration === null
        ? effect
        : {
            ...effect,
            duration: Math.max(0, effect.duration - 1),
          },
    )
    .filter(
      (effect) =>
        effect.duration === null || effect.duration > 0,
    );
}

function removeWorldBossEffect(
  effects: WorldBossEffect[],
  effectId: string,
  targetId: string,
  stacks = 1,
): WorldBossEffect[] {
  return effects
    .map((effect) => {
      if (effect.id !== effectId || effect.targetId !== targetId) {
        return effect;
      }

      return {
        ...effect,
        stacks: Math.max(0, effect.stacks - stacks),
      };
    })
    .filter(
      (effect) =>
        effect.stacks > 0 ||
        effect.id !== effectId ||
        effect.targetId !== targetId,
    );
}

function hasWorldBossEffect(
  effects: WorldBossEffect[],
  effectId: string,
  targetId: string,
): boolean {
  return effects.some(
    (effect) =>
      effect.id === effectId &&
      effect.targetId === targetId &&
      effect.stacks > 0,
  );
}

function initializeWorldBossEffects(
  bossId: string,
): WorldBossEffect[] {
  const effects: WorldBossEffect[] = [];

  switch (bossId) {
    default:
      return effects;
  }
}

function getWorldBossAvailableSkills(
  bossId: string,
  level: number,
) {
  const boss = WORLD_BOSS_DETAILS.find(
    (entry) => entry.id === bossId,
  );

  if (!boss) return [];

  return boss.skills.filter(
    (skill) =>
      !skill.ultimate &&
      (!skill.unlockLevel || level >= skill.unlockLevel),
  );
}

function getWorldBossCooldown(
  cooldowns: WorldBossCooldown[],
  skillName: string,
): number {
  return (
    cooldowns.find((cooldown) => cooldown.skillName === skillName)
      ?.remaining ?? 0
  );
}

function setWorldBossCooldown(
  cooldowns: WorldBossCooldown[],
  skillName: string,
  turns = 1,
): WorldBossCooldown[] {
  const existing = cooldowns.some(
    (cooldown) => cooldown.skillName === skillName,
  );

  if (existing) {
    return cooldowns.map((cooldown) =>
      cooldown.skillName === skillName
        ? { ...cooldown, remaining: turns }
        : cooldown,
    );
  }

  return [
    ...cooldowns,
    {
      skillName,
      remaining: turns,
    },
  ];
}

function tickWorldBossCooldowns(
  cooldowns: WorldBossCooldown[],
): WorldBossCooldown[] {
  return cooldowns
    .map((cooldown) => ({
      ...cooldown,
      remaining: Math.max(0, cooldown.remaining - 1),
    }))
    .filter((cooldown) => cooldown.remaining > 0);
}

function chooseWorldBossSkill(
  bossId: string,
  level: number,
  cooldowns: WorldBossCooldown[],
  requestedSkillName?: string,
): WorldBossSkill | null {
  const available = getWorldBossAvailableSkills(bossId, level).filter(
    (skill) => getWorldBossCooldown(cooldowns, skill.name) === 0,
  );

  if (requestedSkillName) {
    return available.find((skill) => skill.name === requestedSkillName) ?? null;
  }

  if (available.length === 0) return null;

  return available[Math.floor(Math.random() * available.length)] ?? null;
}

function canUseWorldBossSkill(
  skill: WorldBossSkill,
  cooldowns: WorldBossCooldown[],
): boolean {
  return getWorldBossCooldown(cooldowns, skill.name) === 0;
}

function getWorldBossSkillCooldown(
  level: number,
  skill: WorldBossSkill,
): number {
  if (skill.ultimate) return 0;

  if (level >= 400) return 6;
  if (level >= 300) return 5;
  if (level >= 200) return 4;
  if (level >= 100) return 3;
  return 2;
}

function executeWorldBossSkill(
  combat: WorldBossCombatState,
  requestedSkillName?: string,
): {
  skill: WorldBossSkill;
  cooldowns: WorldBossCooldown[];
} | null {
  const skill = chooseWorldBossSkill(
    combat.bossId,
    combat.level,
    combat.cooldowns,
    requestedSkillName,
  );

  if (!skill || !canUseWorldBossSkill(skill, combat.cooldowns)) {
    return null;
  }

  const cooldowns = setWorldBossCooldown(
    combat.cooldowns,
    skill.name,
    getWorldBossSkillCooldown(combat.level, skill),
  );

  return {
    skill,
    cooldowns,
  };
}

function applyCharacterXpProgression(
  character: Character,
  amount: number,
): { next: Character; gained: number } {
  let xp = character.xp + amount;
  const next = { ...character, xp };
  let gained = 0;
  const maxLevel = next.isMaster ? 999 : 150;

  while (next.level < maxLevel && xp >= xpToNextLevel(next.level)) {
    xp -= xpToNextLevel(next.level);
    next.level += 1;
    next.attrPoints += 3;
    next.allocated = {
      ...next.allocated,
      san: (next.allocated.san ?? 0) + 2,
    };
    if (next.level % 5 === 0) next.poolPoints += 8;
    gained += 1;
  }

  next.xp = xp;
  const stats = finalStats(next);
  next.current = { ...next.current, san: stats.san };

  return { next, gained };
}

/** Contexto do Paradoxo Temporal para o applyDamage (só quando a Rita está no combate). */
function ritaParadoxoOpts(
  s: AppState,
): { state: PassiveCombatState; ritaId: string } | undefined {
  const ritaId = findRitaId(s.combatParticipants.map((id) => s.characters[id]));
  if (!ritaId) return undefined;
  return { state: s.combatPassiveState, ritaId };
}

/**
 * Necromante — Servos da Morte (12/12/2026): o Servo é um personagem
 * NPC temporário (mesmo padrão da Rita: raça/classe fora do catálogo,
 * atributos no `allocated` — finalStats devolve exatamente os 50% do
 * derrotado, sem passiva de raça/classe nem kit do original). O
 * classId abaixo é o marcador dele: Servo derrotado de novo some, e o
 * fim do combate (endCombat, vitória/derrota ou novo startCombat)
 * varre qualquer Servo restante para ele não vazar para a lista de
 * personagens nem para a próxima batalha.
 */
const SERVO_CLASS_ID = "servo-da-morte";
/** Invocador: mesmo padrão do Servo — criatura invocada (ou ALEISTER)
 * é personagem NPC temporário com este classId marcador; some ao ser
 * derrotada/substituída e o fim do combate varre qualquer restante. */
const SUMMON_CLASS_ID = "criatura-invocada";
/** Artífice: mesmo padrão do Servo/invocação — projeto (ou Engenhoca
 * Viva) é personagem NPC temporário com este classId marcador; some
 * ao ser destruído e o fim do combate varre qualquer restante. */
const PROJECT_CLASS_ID = "projeto-artifice";
/** Duelista: mesmo padrão do Servo/invocação/projeto — o Clone é
 * personagem NPC temporário com este classId marcador; some ao cair,
 * ao virar o Original (promoção) e na limpeza do fim do combate. */
const CLONE_CLASS_ID = "clone-duelista";

function sweepByClassId(s: {
  characters: Record<string, Character>;
  npcs: Record<string, Character>;
  combatNpcIds: string[];
}, classId: string): {
  characters: Record<string, Character>;
  npcs: Record<string, Character>;
  combatNpcIds: string[];
  removedIds: string[];
} {
  const removedIds = [
    ...new Set([
      ...Object.values(s.characters),
      ...Object.values(s.npcs),
    ].filter((c) => c.classId === classId).map((c) => c.id)),
  ];
  if (removedIds.length === 0) return { ...s, removedIds };
  const characters = { ...s.characters };
  const npcs = { ...s.npcs };
  for (const id of removedIds) {
    delete characters[id];
    delete npcs[id];
  }
  return {
    characters,
    npcs,
    combatNpcIds: s.combatNpcIds.filter((id) => !removedIds.includes(id)),
    removedIds,
  };
}

function sweepServos(s: {
  characters: Record<string, Character>;
  npcs: Record<string, Character>;
  combatNpcIds: string[];
}) {
  return sweepByClassId(s, SERVO_CLASS_ID);
}

/** Rita: mesmo padrão dos temporários — suporte do Chamado Temporal
 * com classId marcador "atemporal" (fora do catálogo, só ela tem).
 * Não é personagem da party: início/fim do combate varrem qualquer
 * Rita restante para ela não ficar em lista de personagens/NPCs nem
 * ser selecionável para aliados/inimigos; a próxima invocação cria
 * uma nova (vitais cheios, limites no contador diário). */
function sweepTemporaries(s: {
  characters: Record<string, Character>;
  npcs: Record<string, Character>;
  combatNpcIds: string[];
}) {
  const servos = sweepServos(s);
  const summons = sweepByClassId(servos, SUMMON_CLASS_ID);
  const projects = sweepByClassId(summons, PROJECT_CLASS_ID);
  const clones = sweepByClassId(projects, CLONE_CLASS_ID);
  const rita = sweepByClassId(clones, "atemporal");
  return {
    ...rita,
    removedIds: [...servos.removedIds, ...summons.removedIds, ...projects.removedIds, ...clones.removedIds, ...rita.removedIds],
  };
}

/** Casa livre perto do Necromante para o Servo/aliado revivido entrar. */
function freeCellNear(
  positions: Record<string, { x: number; y: number }>,
  anchorId: string,
): { x: number; y: number } {
  const anchor = positions[anchorId] ?? { x: 1, y: 5 };
  const occupied = new Set(Object.values(positions).map((p) => `${p.x},${p.y}`));
  for (let r = 1; r <= 4; r += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const pos = clampArenaPos(anchor.x + dx, anchor.y + dy);
        if (!occupied.has(`${pos.x},${pos.y}`)) return pos;
      }
    }
  }
  return clampArenaPos(anchor.x + 1, anchor.y);
}

/**
 * Ordem de combate com o recém-chegado logo depois do Necromante (e
 * depois dos Servos dele que já estavam colados ali, para os Servos
 * agirem na ordem em que foram revividos). É assim que o Servo "age na
 * vez do Necromante": reviver gasta a ação do turno dele e o próximo
 * da ordem é o Servo, controlado por quem controla o Necromante.
 */
function orderAfterNecromante(
  order: string[],
  necromanteId: string,
  newcomerId: string,
  servoIds: string[],
): string[] {
  const without = order.filter((id) => id !== newcomerId);
  let idx = without.indexOf(necromanteId);
  if (idx < 0) return [...without, newcomerId];
  while (idx + 1 < without.length && servoIds.includes(without[idx + 1])) idx += 1;
  return [...without.slice(0, idx + 1), newcomerId, ...without.slice(idx + 1)];
}

/** Personagem da classe vivo, na vez dele, sem efeito incapacitante
 * (mesmo padrão do prever/preparar; usado por Necromante e Invocador). */
function classTurnGuard(s: AppState, characterId: string, classId: string): Character | null {
  if (!s.combatActive || s.combatMode !== "normal") return null;
  const ch = s.characters[characterId];
  if (!ch || ch.classId !== classId || ch.current.hp <= 0) return null;
  if (!s.combatParticipants.includes(characterId)) return null;
  if (s.attackerId !== characterId) return null;
  if (s.combatOrder.length > 0 && s.combatOrder[s.combatTurnIndex] !== characterId) return null;
  const blocked = s.combatStatusEffects.some(
    (effect) =>
      effect.targetId === characterId && effect.stacks > 0 &&
      ["stun", "freeze", "immobilize"].includes(effect.id),
  );
  return blocked ? null : ch;
}

function necromanteTurnGuard(s: AppState, characterId: string): Character | null {
  return classTurnGuard(s, characterId, "necromante");
}

/**
 * 0 HP não participa do combate (decisão do Jota, 12/12/2026): quem
 * cai sai dos participantes/ordem (bloco de abate do rollCombat) e
 * quem começa com 0 HP nem entra (startCombat). O caído continua
 * presente como cadáver curável/revivível — cura que o levanta
 * (HP > 0) o coloca de volta na batalha por aqui: participantes,
 * fim da ordem de turnos, casa no lado dos personagens e movimento
 * cheio. O cadáver registrado é consumido (não revive de novo pelo
 * Necromante). Temporário caído (Servo/invocação/projeto/Clone)
 * some na queda e não volta por cura. Revive do Necromante tem
 * caminho próprio (reviveNecromanteAlly) e não passa por aqui.
 */
function rejoinCombatAfterHeal(
  get: () => AppState,
  set: (partial: Partial<AppState>) => void,
  characterId: string,
): void {
  const s = get();
  if (!s.combatActive || s.combatMode !== "normal") return;
  const ch = s.characters[characterId];
  if (!ch || ch.current.hp <= 0) return;
  if (s.combatParticipants.includes(characterId)) return;
  if (
    ch.classId === SERVO_CLASS_ID ||
    ch.classId === SUMMON_CLASS_ID ||
    ch.classId === PROJECT_CLASS_ID ||
    ch.classId === CLONE_CLASS_ID
  ) return;
  const st = clonePassiveState(s);
  classNecromanteConsumeCorpse(st, characterId);
  const sameSideCount = s.combatParticipants.filter(
    (id) => Boolean(s.characters[id]),
  ).length;
  set({
    combatParticipants: [...s.combatParticipants, characterId],
    combatOrder: s.combatOrder.length > 0
      ? [...s.combatOrder, characterId]
      : s.combatOrder,
    combatPositions: {
      ...s.combatPositions,
      [characterId]: s.combatPositions[characterId] ?? {
        x: 1,
        y: Math.min(11, 2 + sameSideCount * 2),
      },
    },
    combatMovement: { ...s.combatMovement, [characterId]: MOVE_PER_TURN },
    combatPassiveState: st,
    combatLog: [{
      id: uid("lg"),
      at: Date.now(),
      kind: "system" as const,
      text: `${ch.name} voltou ao combate (HP acima de 0) — participa de novo.`,
    }, ...s.combatLog].slice(0, 80),
  });
}

function clonePassiveState(s: AppState): PassiveCombatState {
  return {
    ...s.combatPassiveState,
    entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
  };
}

export const usePlatis = create<AppState>()(
  persist(
    (set, get) => ({
      ...empty(),

      createNpc: (npc) => set((s) => ({
        npcs: { ...s.npcs, [npc.id]: npc },
      })),

      addNpcToCombat: (npcId) => set((s) => {
        if (s.combatMode === "world-boss") return s;
        const npc = s.npcs[npcId];
        // Rita não é selecionável: só entra pelo Chamado Temporal.
        if (!npc || npc.current.hp <= 0 || isSpecialRita(npc)) return s;
        const alreadyIncluded = s.combatParticipants.includes(npcId);
        const existingCharacter = s.characters[npcId];
        const characters = existingCharacter
          ? s.characters
          : { ...s.characters, [npcId]: { ...npc, isMaster: false } };
        const combatNpcIds = existingCharacter
          ? s.combatNpcIds
          : [...new Set([...s.combatNpcIds, npcId])];
        const combatParticipants = alreadyIncluded
          ? s.combatParticipants
          : [...s.combatParticipants, npcId];
        const combatPositions = {
          ...s.combatPositions,
          ...(s.combatActive && !s.combatPositions[npcId]
            ? { [npcId]: { x: 1, y: Math.min(11, 2 + combatParticipants.length * 2) } }
            : {}),
        };
        const combatOrder = s.combatActive && !s.combatOrder.includes(npcId)
          ? [...s.combatOrder, npcId]
          : s.combatOrder;
        const combatLog = alreadyIncluded ? s.combatLog : [
          ...s.combatLog,
          { id: uid("lg"), at: Date.now(), kind: "system" as const,
            text: npc.name + " foi adicionado como aliado ao combate." },
        ].slice(-80);
        return {
          characters, combatNpcIds, combatParticipants, combatPositions,
          combatOrder,
          combatXpParticipants: s.combatActive && !s.combatXpParticipants.includes(npcId)
            ? [...s.combatXpParticipants, npcId] : s.combatXpParticipants,
          combatLog,
        };
      }),
      addNpcAsEnemy: (npcId) => {
        const s = get();
        if (s.combatMode === "world-boss") return;
        const npc = s.npcs[npcId];
        // Rita não é selecionável: só entra pelo Chamado Temporal.
        if (!npc || npc.current.hp <= 0 || isSpecialRita(npc)) return;
        const stats = finalStats(npc);
        const id = uid("enemy");
        const enemy = {
          id,
          name: npc.name,
          kind: "monster" as const,
          level: npc.level || 1,
          stats: { ...stats },
          current: {
            hp: npc.current.hp,
            mp: npc.current.mp,
            est: npc.current.est,
            san: npc.current.san,
          },
          skills: Array.isArray(npc.skills) ? npc.skills.map((sk) => ({ ...sk })) : [],
          image: npc.image || undefined,
        };
        const combatEnemies = { ...s.combatEnemies, [id]: enemy };
        let combatParticipants = s.combatParticipants;
        let combatOrder = s.combatOrder;
        let combatPositions = { ...s.combatPositions };
        if (s.combatActive && !combatParticipants.includes(id)) {
          combatParticipants = [...combatParticipants, id];
          combatOrder = [...combatOrder, id];
          combatPositions[id] = { x: 14, y: Math.min(11, 2 + Object.keys(combatEnemies).length * 2) };
        }
        set({
          combatEnemies,
          combatParticipants,
          combatOrder,
          combatPositions,
          combatLog: [{
            id: uid("lg"),
            at: Date.now(),
            kind: "system" as const,
            text: npc.name + " entrou como INIMIGO no combate.",
          }, ...s.combatLog].slice(0, 80),
        });
      },

      updateNpc: (id, patch) => set((s) => {
        const current = s.npcs[id];
        if (!current) return s;
        return { npcs: { ...s.npcs, [id]: { ...current, ...patch, id } } };
      }),
      removeNpc: (id) => set((s) => {
        const npcs = { ...s.npcs };
        delete npcs[id];
        return { npcs };
      }),
      grantNpcXp: (id, amount) => {
        const npc = get().npcs[id];
        if (!npc || !Number.isFinite(amount) || amount <= 0) return;

        const xpAmount = Math.floor(amount);
        if (xpAmount <= 0) return;

        if (npc.npcSourceCharacterId) {
          const sourceId = npc.npcSourceCharacterId;
          if (!get().characters[sourceId]) return;

          get().grantXp(sourceId, xpAmount);

          const updatedCharacter = get().characters[sourceId];
          if (!updatedCharacter) return;

          set((s) => {
            const currentNpc = s.npcs[id];
            if (!currentNpc) return s;

            return {
              npcs: {
                ...s.npcs,
                [id]: {
                  ...currentNpc,
                  ...updatedCharacter,
                  id,
                  isMaster: currentNpc.isMaster,
                  npcSourceCharacterId: sourceId,
                },
              },
            };
          });
          return;
        }

        let gained = 0;
        let finalLevel = npc.level;

        set((s) => {
          const currentNpc = s.npcs[id];
          if (!currentNpc) return s;

          const result = applyCharacterXpProgression(currentNpc, xpAmount);
          gained = result.gained;
          finalLevel = result.next.level;

          return {
            npcs: {
              ...s.npcs,
              [id]: result.next,
            },
          };
        });

        if (gained > 0) {
          set((s) => ({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "xp" as const,
              text: `${npc.name} sobe ${gained} nível(is) → Nv. ${finalLevel}.`,
            }, ...s.combatLog].slice(0, 80),
          }));
        }
      },
      publishCharacterAsNpc: (characterId) => set((s) => {
        const character = s.characters[characterId];
        if (!character || !character.isMaster) return s;
        return {
          npcs: {
            ...s.npcs,
            [characterId]: { ...character, isMaster: false, npcSourceCharacterId: characterId },
          },
        };
      }),

      setRole: (role) => set({ role, tab: role === "mestre" ? "mesa" : "personagem" }),
      setTab: (tab) => set({ tab }),

      syncQuests: (quests) => set({ quests }),
      advancePlatisDay: () =>
        set((s) => ({ platisDate: advancePlatisDate(s.platisDate) })),
      setPlatisDate: (date) => {
        if (isPlatisDate(date)) set({ platisDate: date });
      },
      syncPlatisDate: (date) => {
        if (isPlatisDate(date)) set({ platisDate: date });
      },
      createQuest: (quest) =>
        set((s) => ({ quests: [...s.quests, quest] })),
      updateQuest: (id, updates) =>
        set((s) => ({ quests: s.quests.map((q) => q.id === id ? { ...q, ...updates } : q) })),
      respondToQuest: (questId, characterId, accept) =>
        set((s) => ({ quests: s.quests.map((q) => {
          if (q.id !== questId || q.status !== "publicada") return q;
          const old = q.participations.find((p) => p.characterId === characterId);
          if (old) return q;
          return { ...q, participations: [...q.participations, {
            characterId, status: accept ? "aceita" as const : "recusada" as const,
            ...(accept ? { acceptedAt: Date.now() } : {})
          }] };
        }) })),
      completeQuest: (questId, characterId) =>
        set((s) => ({ quests: s.quests.map((q) => q.id !== questId ? q : {
          ...q, participations: q.participations.map((p) =>
            p.characterId === characterId && p.status === "aceita"
              ? { ...p, status: "concluida" as const } : p)
        }) })),
      completeQuestAndReward: (questId) => {
        const state = get();
        if (state.role !== "mestre") return [];
        const quest = state.quests.find((q) => q.id === questId && q.status === "publicada");
        if (!quest) return [];
        const eligible = quest.participations.filter(
          (p) => p.status === "aceita" && !p.rewardedAt
        );
        if (eligible.length === 0) return [];
        return eligible.map((p) => p.characterId);
      },
      createMasterEvent: (event) =>
        set((s) => ({
          masterEvents: [...s.masterEvents, event],
        })),

      activateMasterEvent: (id) =>
        set((s) => ({
          masterEvents: s.masterEvents.map((event) =>
            event.id === id
              ? { ...event, status: "ativo" }
              : event,
          ),
          activeMasterEventId: id,
        })),

      resolveMasterEvent: (id) =>
        set((s) => ({
          masterEvents: s.masterEvents.map((event) =>
            event.id === id
              ? { ...event, status: "resolvido" }
              : event,
          ),
          activeMasterEventId:
            s.activeMasterEventId === id
              ? null
              : s.activeMasterEventId,
        })),

      cancelMasterEvent: (id) =>
        set((s) => ({
          masterEvents: s.masterEvents.map((event) =>
            event.id === id
              ? { ...event, status: "cancelado" }
              : event,
          ),
          activeMasterEventId:
            s.activeMasterEventId === id
              ? null
              : s.activeMasterEventId,
        })),

      respondToCte: (id, result) =>
        set((s) => ({
          masterEvents: s.masterEvents.map((event) =>
            event.id === id
              ? { ...event, cteStatus: "executado", cteResult: result, cteExecutedAt: Date.now() }
              : event,
          ),
        })),
      clearActiveMasterEvent: () =>
        set({
          activeMasterEventId: null,
        }),


      setActiveMasterCharacter: (characterId) => {
    const ch = get().characters[characterId];
    if (!ch?.isMaster) return;
    set({ masterId: characterId, selfId: characterId });
  },

  addCharacter: (ch, asSelf = true) => {
        const s = get();
        // Ficha sem carimbo (antiga ou recém-criada) ganha um agora;
        // ficha recebida de outro aparelho mantém o carimbo de origem,
        // para a comparação de versão continuar valendo.
        const stamped: Character =
          typeof ch.updatedAt === "number" ? ch : { ...ch, updatedAt: Date.now() };
        const characters = { ...s.characters, [stamped.id]: stamped };
        const slots = [...s.slots];
        let masterId = s.masterId;

        if (ch.isMaster) {
          masterId = ch.id;
        } else {
          const existingIdx = slots.findIndex((id) => id === ch.id);
          if (existingIdx < 0) {
            const emptyIdx = slots.findIndex((id) => id === null);
            if (emptyIdx >= 0) slots[emptyIdx] = ch.id;
          }
        }

        const entities = [
          ...s.entities.filter((e) => e.id !== ch.id),
          {
            id: ch.id,
            kind: "player" as const,
            name: ch.name,
            continentId: ch.position.continentId,
            layer: ch.position.layer,
            x: ch.position.x,
            y: ch.position.y,
            image: ch.image,
          },
        ];

        set({
          characters,
          slots,
          masterId,
          selfId: asSelf ? ch.id : s.selfId,
          entities: withBossEntities(entities),
          // Ficha própria que já traz raças desbloqueadas (ex.:
          // mudança feita em outro aparelho) alimenta a conta.
          accountUnlockedRaces: asSelf
            ? Array.from(
                new Set([
                  ...s.accountUnlockedRaces,
                  ...(stamped.unlockedRaces ?? []),
                ]),
              )
            : s.accountUnlockedRaces,
        });
      },

      removeCharacter: (characterId) => {
        const s = get();
        const characters = { ...s.characters };
        delete characters[characterId];
        const slots = s.slots.map((id) => (id === characterId ? null : id));
        const entities = s.entities.filter((e) => e.id !== characterId);
        set({
          characters,
          slots,
          entities,
          selfId: s.selfId === characterId ? null : s.selfId,
          masterId: s.masterId === characterId ? null : s.masterId,
        });
      },
      updateSelf: (patch) => {
        const id = get().selfId;
        if (!id) return;
        get().patchCharacter(id, patch);
      },

      patchCharacter: (id, patch) => {
        const ch = get().characters[id];
        if (!ch) return;
        let safePatch = patch;
        if (
          patch.current &&
          typeof patch.current.hp === "number" &&
          patch.current.hp > ch.current.hp
        ) {
          const st = get();
          if (
            st.combatMode === "world-boss" &&
            st.worldBossCombat
          ) {
            if (st.worldBossCombat.bossId === "wendigo") {
              const maxHp = finalStats(ch).hp;
              const ratio = maxHp > 0 ? ch.current.hp / maxHp : 1;
              if (wendigoBlocksHeal(ratio)) {
                safePatch = {
                  ...patch,
                  current: { ...patch.current, hp: ch.current.hp },
                };
                set({
                  combatLog: [
                    {
                      id: uid("lg"),
                      at: Date.now(),
                      kind: "system" as const,
                      text: ch.name + ": Vazio Interior bloqueia cura (HP < 25%).",
                    },
                    ...get().combatLog,
                  ].slice(0, 80),
                });
              }
            } else if (st.worldBossCombat.bossId === "camazotz") {
              const mult = camazotzPlayerHealMult(
                st.worldBossCombat.camazotzMeta || emptyCamazotzMeta()
              );
              if (mult < 1) {
                const gained = patch.current.hp - ch.current.hp;
                const reduced = Math.floor(gained * mult);
                safePatch = {
                  ...patch,
                  current: { ...patch.current, hp: ch.current.hp + reduced },
                };
              }
            }
          }
        }
        // Toda alteração local carimba a ficha. Patch que já traz
        // `updatedAt` (ficha inteira vinda de outro aparelho) mantém
        // o carimbo de origem — senão cópia antiga pareceria nova.
        const next = {
          ...ch,
          ...safePatch,
          updatedAt:
            typeof safePatch.updatedAt === "number" ? safePatch.updatedAt : Date.now(),
        };
        const entities = get().entities.map((e) =>
          e.id === id
            ? {
                ...e,
                name: next.name,
                image: next.image,
                continentId: next.position.continentId,
                layer: next.position.layer,
                x: next.position.x,
                y: next.position.y,
              }
            : e,
        );
        const state = get();
        const linkedNpc = state.npcs[id];
        const npcs = linkedNpc?.npcSourceCharacterId === id
          ? { ...state.npcs, [id]: { ...next, isMaster: false, npcSourceCharacterId: id } }
          : state.npcs;
        set({ characters: { ...state.characters, [id]: next }, entities, npcs });
      },

      receiveRemoteCharacter: (ch) => {
        const existing = get().characters[ch.id];
        if (
          existing &&
          typeof existing.updatedAt === "number" &&
          typeof ch.updatedAt === "number" &&
          ch.updatedAt < existing.updatedAt
        ) {
          // Cópia mais antiga que a local: aplicar apagaria uma
          // alteração mais nova (ex.: entrega do mestre feita
          // enquanto o player estava desconectado).
          return false;
        }
        if (existing) get().patchCharacter(ch.id, ch);
        else get().addCharacter(ch, false);
        // Ficha própria vinda de outro aparelho: raças que ela já
        // desbloqueou entram na conta deste aparelho também.
        if (ch.id === get().selfId && ch.unlockedRaces?.length) {
          set({
            accountUnlockedRaces: Array.from(
              new Set([...get().accountUnlockedRaces, ...ch.unlockedRaces]),
            ),
          });
        }
        return true;
      },

      seedDemo: () => {
        const s = get();
        if (s.role !== "mestre") return;
        const party = demoParty();
        const characters = { ...s.characters };
        const slots = [...s.slots];
        const extras: MapEntity[] = [];
        party.forEach((ch) => {
          const emptyIdx = slots.findIndex((x) => x === null);
          if (emptyIdx < 0) return;
          characters[ch.id] = ch;
          slots[emptyIdx] = ch.id;
          extras.push({
            id: ch.id,
            kind: "player",
            name: ch.name,
            continentId: ch.position.continentId,
            layer: ch.position.layer,
            x: ch.position.x,
            y: ch.position.y,
            image: ch.image,
          });
        });
        const entities = [
          ...(s.entities.length ? s.entities : bossEntities()),
          ...extras.filter((e) => !s.entities.some((x) => x.id === e.id)),
        ];
        set({ characters, slots, entities });
      },

      resetAll: () => set({ ...empty() }),

      submitSkill: (slot, skill) => {
        const id = get().selfId;
        if (!id) return;
        const ch = get().characters[id];
        if (!ch) return;
        const max = skillSlots(ch.brasaoXp);
        if (slot >= max) return;
        const prev = ch.skills.find((item) => item.slot === slot);
        const nextSkill = {
          ...(prev ?? makeEmptySkills(1)[0]),
          ...skill,
          id: prev?.id ?? uid("sk"),
          slot: slot as 0 | 1 | 2 | 3,
          status: "pending" as const,
        };
        const skills = [
          ...ch.skills.filter((item) => item.slot !== slot),
          nextSkill,
        ].sort((a, b) => a.slot - b.slot);
        get().patchCharacter(id, { skills });
      },

      masterSkill: (characterId, skillId, action, edit) => {
        const ch = get().characters[characterId];
        if (!ch) return;
        const skills = ch.skills.map((sk) => {
          if (sk.id !== skillId) return sk;
          if (action === "approve") return { ...sk, ...edit, status: "approved" as const };
          if (action === "reject")
            return { ...sk, status: "rejected" as const, masterNote: edit?.masterNote };
          return { ...sk, ...edit, status: "pending" as const };
        });
        get().patchCharacter(characterId, { skills });
      },

      setPersonalPassive: (name, description) => {
        const id = get().selfId;
        if (!id) return;
        get().patchCharacter(id, {
          personalPassive: { name, description, stacks: 0 },
        });
      },

      grantXp: (characterId, amount) => {
        const ch = get().characters[characterId];
        if (!ch) return;

        const { next, gained } = applyCharacterXpProgression(ch, amount);
        get().patchCharacter(characterId, next);

        if (gained) {
          set({
            combatLog: [
              {
                id: uid("lg"),
                at: Date.now(),
                kind: "xp" as const,
                text: `${ch.name} sobe ${gained} nível(is) → Nv. ${next.level}.`,
              },
              ...get().combatLog,
            ].slice(0, 80),
          });
        }
      },

      grantBrasaoXp: (characterId, amount) => {
        const ch = get().characters[characterId];
        if (!ch) return;
        const brasaoXp = Math.max(0, ch.brasaoXp + amount);
        const skills = [...ch.skills];
        if (skillSlots(brasaoXp) === 4 && skills.length < 4) {
          skills.push({
            ...makeEmptySkills(1)[0],
            slot: 3,
          });
        }
        get().patchCharacter(characterId, { brasaoXp, skills });
      },

      spendAttr: (key, pool = false) => {
        const id = get().selfId;
        if (!id) return;
        const ch = get().characters[id];
        if (!ch) return;
        if (pool) {
          if (ch.poolPoints <= 0) return;
          if (key !== "hp" && key !== "mp" && key !== "est") return;
          const allocated = { ...ch.allocated, [key]: (ch.allocated[key] ?? 0) + 1 };
          const next = { ...ch, poolPoints: ch.poolPoints - 1, allocated };
          const s = finalStats(next);
          next.current = {
            hp: key === "hp" ? ch.current.hp + 1 : ch.current.hp,
            mp: key === "mp" ? s.mp : ch.current.mp,
            est: key === "est" ? s.est : ch.current.est,
            san: ch.current.san,
          };
          get().patchCharacter(id, next);
        } else {
          if (ch.attrPoints <= 0) return;
          const combatKeys: StatKey[] = ["atk", "atkMgc", "def", "res", "agi", "int"];
          if (!combatKeys.includes(key)) return;
          const allocated = { ...ch.allocated, [key]: (ch.allocated[key] ?? 0) + 1 };
          get().patchCharacter(id, { attrPoints: ch.attrPoints - 1, allocated });
        }
      },

      changeRace: (characterId, raceId) => {
        const s = get();
        const ch = s.characters[characterId];
        const race = RACE_BY_ID[raceId];
        if (!ch || !race) return false;
        if (ch.raceId === raceId) return false;
        // Sem troca livre nem no meio da luta: mudança de raça é
        // fora de combate, consumindo os 3 itens da raça alvo.
        if (s.combatActive && s.combatParticipants.includes(characterId)) {
          return false;
        }
        const progress = raceItemProgress(ch.inventory, raceId);
        if (!progress.complete) return false;

        const itemIds = new Set(raceItems(raceId).map((item) => item.id));
        const inventory = ch.inventory
          .map((item) =>
            itemIds.has(item.id) ? { ...item, qty: item.qty - 1 } : item,
          )
          .filter((item) => item.qty > 0);

        // Nível volta para 1 com os status da raça nova: pontos
        // distribuídos e alocações do nível antigo saem para não
        // sobrepor status de uma raça sobre a outra. Classe,
        // afinidade, habilidades, brasão, árvore e o resto ficam.
        const next: Character = {
          ...ch,
          raceId,
          level: 1,
          xp: 0,
          attrPoints: 0,
          poolPoints: 0,
          allocated: {},
          inventory,
          unlockedRaces: Array.from(
            new Set([...(ch.unlockedRaces ?? []), raceId]),
          ),
          // Retrato da raça acompanha a raça nova; imagem
          // personalizada (upload/URL) é mantida.
          image:
            ch.image.startsWith("/portraits/") ||
            ch.image.startsWith("/character-art/")
              ? getCharacterImage(raceId, ch.gender)
              : ch.image,
        };
        const stats = finalStats(next);
        next.current = {
          hp: stats.hp,
          mp: stats.mp,
          est: stats.est,
          san: stats.san,
        };

        // Desbloqueia na conta do player (persistido neste
        // aparelho) e espelha na ficha, que viaja pelo P2P.
        set({
          accountUnlockedRaces: Array.from(
            new Set([...s.accountUnlockedRaces, raceId]),
          ),
        });
        get().patchCharacter(characterId, next);
        set({
          combatLog: [
            {
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `${ch.name} mudou de raça para ${race.name} (nível 1).`,
            },
            ...get().combatLog,
          ].slice(0, 80),
        });
        return true;
      },

      setWorldMapView: (view) => set({ worldMapView: view }),
      openContinent: (id) =>
        set({
          continentId: id,
          layer: 1,
          layers: [],
          viewX: 990,
          viewY: 1490,
          tab: "mapa",
        }),
      closeContinent: () => set({ continentId: null, layer: 0, layers: [] }),
      zoomIntoCell: (x, y) => {
        const s = get();
        if (s.layer >= 3 || !s.continentId) return;
        set({
          layer: s.layer + 1,
          layers: [...s.layers, { x, y }],
          viewX: 990,
          viewY: 1490,
        });
      },
      zoomOut: () => {
        const s = get();
        if (s.layer <= 1) {
          set({
            continentId: null,
            layer: 0,
            layers: [],
            viewX: 990,
            viewY: 1490,
          });
          return;
        }
        const layers = s.layers.slice(0, -1);
        const last = layers[layers.length - 1];
        set({
          layer: s.layer - 1,
          layers,
          viewX: last ? last.x - 10 : 990,
          viewY: last ? last.y - 10 : 1490,
        });
      },
      panTo: (x, y) => set({ viewX: x, viewY: y }),

      moveSelf: (dx, dy) => {
        const s = get();
        if (s.movementLocked && s.role !== "mestre") return;
        const id = s.selfId;
        if (!id) return;
        const ch = s.characters[id];
        if (!ch) return;
        if (!s.continentId) return;
        const x = Math.max(0, Math.min(GRID_W - 1, ch.position.x + dx));
        const y = Math.max(0, Math.min(GRID_H - 1, ch.position.y + dy));
        const key = exploreKey(id, s.continentId, s.layer);
        const setExplored = new Set(s.explored[key] ?? []);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const seenX = x + ox;
            const seenY = y + oy;
            if (
              seenX >= 0 &&
              seenX < GRID_W &&
              seenY >= 0 &&
              seenY < GRID_H
            ) {
              setExplored.add(`${seenX},${seenY}`);
            }
          }
        }

        // Boss mundial (desenho do Jota, 12/12/2026): entrar na
        // área de perigo de 20x20 do Boss (10 casas para cada
        // lado, na grade do continente — ver
        // WORLD_BOSS_DANGER_RADIUS, a mesma área pintada de
        // vermelho no mapa) dispara a Boss fight. Só na
        // entrada da área — andar lá dentro não re-dispara; sair e
        // reentrar dispara de novo. A layer não entra na conta: o
        // Boss vive na grade do continente e aparece em qualquer
        // zoom (a renderização já ignorava a layer para Boss).
        // Exigir entity.layer === layer atual era o bug: a
        // entidade nascia na layer 0 e o movimento só acontece com
        // continente aberto (layer 1, ou 2/3 no zoom), então a
        // condição nunca era verdadeira e a luta nunca começava.
        const reachedBoss = !s.combatActive
          ? s.entities.find((entity) => {
              if (
                entity.kind !== "boss" ||
                entity.continentId !== s.continentId
              ) return false;

              const insideNow = insideWorldBossDangerArea(
                entity.x, entity.y, x, y,
              );
              const wasOutside = !insideWorldBossDangerArea(
                entity.x, entity.y, ch.position.x, ch.position.y,
              );

              return insideNow && wasOutside;
            })
          : undefined;

        const trapRoll = Math.random();
        let trap = s.trap;
        if (trapRoll < 0.04 && !trap) {
          trap = { cell: `${x},${y}`, remaining: 1800, armed: true };
        }
        get().patchCharacter(id, {
          position: { ...ch.position, continentId: s.continentId, layer: s.layer, x, y },
        });

        if (reachedBoss) {
          const bossId = reachedBoss.id.replace(/^boss-/, "");
          const bossDef = BOSSES.find((b) => b.id === bossId);
          get().startWorldBossCombat(bossId, bossDef?.levelStart ?? 12);
        }

        set({
          explored: { ...s.explored, [key]: [...setExplored] },
          trap,
          worldBossId: reachedBoss
            ? reachedBoss.id.replace(/^boss-/, "")
            : s.worldBossId,
        });
      },

      teleport: (characterId, x, y) => {
        const ch = get().characters[characterId];
        if (!ch) return;
        const continentId = get().continentId ?? ch.position.continentId;
        get().patchCharacter(characterId, {
          position: { ...ch.position, continentId, layer: get().layer, x, y },
        });
        set({ viewX: x - 10, viewY: y - 10 });
      },

      toggleGrid: () => set({ showGrid: !get().showGrid }),
      toggleLock: () => set({ movementLocked: !get().movementLocked }),
      toggleHidden: (id) => {
        const hid = new Set(get().hiddenEntities);
        if (hid.has(id)) hid.delete(id);
        else hid.add(id);
        set({ hiddenEntities: [...hid] });
      },
      addEntity: (e) => set({ entities: [...get().entities, { ...e, id: uid("en") }] }),
      centerOn: (characterId) => {
        const ch = get().characters[characterId];
        if (!ch) return;
        set({
          continentId: ch.position.continentId,
          layer: ch.position.layer,
          viewX: ch.position.x - 10,
          viewY: ch.position.y - 10,
          tab: "mapa",
        });
      },

      toggleCombatParticipant: (id) => {
        const participants = get().combatParticipants;
        const exists = participants.includes(id);

        if (exists) {
          const combatMovement = { ...get().combatMovement };
          delete combatMovement[id];
          set({
            combatParticipants: participants.filter((participantId) => participantId !== id),
            combatMovement,
          });
          return;
        }

        // 0 HP não participa do combate (Jota, 12/12/2026): caído
        // não entra nem pelo toggle manual — ele volta por cura
        // (rejoinCombatAfterHeal) ou revive do Necromante.
        const fighter = get().characters[id] ?? get().combatEnemies[id];
        if (fighter && fighter.current.hp <= 0) return;

        set({
          combatParticipants: [...participants, id],
        });
      },

      moveCombatParticipant: (id, x, y) => {
        const state = get();
        if (!state.combatParticipants.includes(id)) return;
        // 0 HP não participa do combate (Jota, 12/12/2026): caído
        // não se move (rede de segurança — a queda já o tira dos
        // participantes, então ele nem chega aqui).
        const mover = state.characters[id] ?? state.combatEnemies[id];
        if (!mover || mover.current.hp <= 0) return;
        // Dono do movimento: o mestre move todo mundo; o jogador move
        // só o próprio personagem, pelo vínculo por NOME (o nome
        // declarado no seletor "Sou o..." resolve para o id — ver
        // combat-arena.ts). Sem isso qualquer um movia qualquer token.
        const ownId = resolveArenaSelfId(
          state.role,
          state.arenaIdentityName,
          state.characters,
          state.selfId,
        );
        if (!canMoveParticipant(state.role, ownId, id)) return;

        const from = state.combatPositions[id] ?? {
          x: state.combatEnemies[id] ? 14 : 1,
          y: 2,
        };
        const intended = clampArenaPos(x, y);
        // Ilusionista — Inversão Sensorial (12/12/2026): quem está com
        // o efeito `inversao` move espelhado em relação à casa atual
        // (esquerda↔direita, frente↔trás — mirrorArenaPos). O custo é
        // o do deslocamento REAL (espelhado): espelho preso na borda
        // custa menos, e espelho de 0 casas (já na borda) não move nem
        // gasta movimento. Casa de destino ocupada não bloqueia —
        // igual ao movimento normal. Empurrão forçado (Investida) não
        // passa por aqui e não é espelhado. Direção gravada (Assassino),
        // Passo de Dança, previsão do Oráculo e Domínio da Lança leem o
        // destino real, como em qualquer movimento.
        const inverted = state.combatStatusEffects.some(
          (e) => e.targetId === id && e.id === "inversao" && e.stacks > 0,
        );
        const target = inverted ? mirrorArenaPos(from, intended) : intended;
        const cost = movementCost(from, target);
        if (inverted && (intended.x !== from.x || intended.y !== from.y)) {
          const moverName =
            state.characters[id]?.name ?? state.combatEnemies[id]?.name ?? id;
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: cost === 0
                ? `Inversão Sensorial: ${moverName} tenta se mover, mas o espelho bate na borda da arena e ele fica na casa (${from.x},${from.y})`
                : `Inversão Sensorial: ${moverName} tenta ir para (${intended.x},${intended.y}), mas vai para (${target.x},${target.y})`,
            }, ...get().combatLog].slice(0, 80),
          });
        }
        if (cost === 0) return;
        // Limite de movimento: 5 casas por turno (ver combat-arena.ts).
        // Sem registro, o participante ainda tem o turno cheio.
        const remaining = state.combatMovement[id] ?? MOVE_PER_TURN;
        if (cost > remaining) return;

        set({
          combatPositions: {
            ...get().combatPositions,
            [id]: target,
          },
          combatMovement: {
            ...get().combatMovement,
            [id]: remaining - cost,
          },
        });

        // Assassino — Ponto Fraco (11/12/2026): o último movimento grava
        // a direção do participante (sinal do deslocamento) — é ela que
        // define as "costas" dele para o Assassino. Vale para personagem
        // e inimigo (o defensor no PvE também tem direção). Movimento
        // de 0 casas já retornou acima, sem gravar.
        {
          if (classAssassinRecordFacing(get().combatPassiveState, id, from, target)) {
            set({ combatPassiveState: get().combatPassiveState });
          }
        }

        // Dançarino — Passo de Dança (11/12/2026): mover no turno marca a
        // flag `moved` — cada ataque feito depois disso recebe +2 AGI
        // (decisão do Jota: o +2 AGI é pra cada ataque após mover). Vale
        // para quem move o token (mestre ou o próprio jogador); inimigos
        // não têm classe e o corpo ignora. Movimento de 0 casas já
        // retornou acima, sem marcar.
        {
          const mover = get().characters[id];
          if (mover?.classId === "dancarino-de-laminas") {
            classDancarinoOnMove(get().combatPassiveState, mover);
            set({ combatPassiveState: get().combatPassiveState });
          }
        }

        // Oráculo — Presságio (12/12/2026): mover o token é a ação
        // "movimento" — resolve previsões pendentes sobre quem moveu
        // (personagem ou inimigo; o mestre mover o inimigo conta como
        // ele se movendo). Empurrão forçado (Investida) não passa por
        // aqui e não resolve. Movimento de 0 casas já retornou acima.
        {
          const cur = get();
          const resolved = resolveOraculoPredictions(
            cur.combatPassiveState, cur.characters, cur.combatEnemies, id, "movimento",
          );
          if (resolved) {
            set({
              combatPassiveState: resolved.passiveState,
              combatLog: [
                ...resolved.logTexts.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text })),
                ...get().combatLog,
              ].slice(0, 80),
            });
          }
        }

        // Lanceiro — Domínio da Lança (11/12/2026): se um INIMIGO cruzar
        // a fronteira do alcance da lança (2 casas, Manhattan — decisão
        // do Jota: o ataque básico é de 2 quadrados), entrando ou
        // saindo, o próximo ataque do Lanceiro causa +50% (consumo nos
        // resolvers, só em acerto). Rastreio a cada movimento, não a
        // cada turno: o motor sabe de onde o inimigo saiu e para onde
        // foi. "Inimigo" = combatEnemies ou o boss — o motor não tem
        // times, então aliado cruzando o alcance NÃO arma (e, pela
        // mesma razão, personagem em duelo PvP também não arma; o
        // consumo vale nos dois resolvers). O movimento do próprio
        // Lanceiro não arma ("se o inimigo entrar ou sair"), nem
        // deslocamento forçado (empurrão da Investida não passa por
        // aqui — mesmo padrão do Passo de Dança).
        if (get().combatEnemies[id] || id === BOSS_PARTICIPANT_ID) {
          const st = get();
          const lanceiroLogs: CombatLogEntry[] = [];
          for (const pid of st.combatParticipants) {
            const lanceiro = st.characters[pid];
            if (!lanceiro || lanceiro.classId !== "lanceiro" || lanceiro.current.hp <= 0) continue;
            // Domínio do Duelo: inimigo dentro do Domínio não arma
            // a lança de quem está fora (nem vice-versa).
            if (!classDuelistaCanInteract(st.combatPassiveState, pid, id)) continue;
            const r = classLanceiroOnEnemyMove(
              st.combatPassiveState,
              lanceiro,
              id,
              st.combatPositions[pid],
              from,
              target,
            );
            if (r.armed && r.note) {
              lanceiroLogs.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: lanceiro.name + ": " + r.note });
            }
          }
          if (lanceiroLogs.length) {
            set({
              combatPassiveState: get().combatPassiveState,
              combatLog: [...lanceiroLogs, ...get().combatLog].slice(0, 80),
            });
          }
        }

        // Armadilheiro — Armadilha Mortal (12/12/2026): pisar na casa
        // de destino dispara a(s) armadilha(s) escondida(s) nela —
        // QUALQUER personagem (aliado, inimigo ou o próprio
        // Armadilheiro; padrão aprovado). A armadilha é destruída e
        // fica PENDENTE: o tipo é escolhido na ativação pelo mestre
        // da mesa (resolveArmadilha, botões só do mestre no painel).
        // Só a casa de DESTINO conta (o movimento é um salto dentro
        // do orçamento de casas, sem caminho casa a casa) e empurrão
        // forçado (Investida) não passa por aqui — mesmo padrão do
        // Passo de Dança/previsão do Oráculo. O ATK fotografado é o
        // da ficha do dono (finalStats) no momento do disparo. As
        // "armadilhas" de mapa (evento aleatório, `trap`) são outro
        // sistema e não têm relação com a classe.
        {
          const cur = get();
          const mover = cur.characters[id] ?? cur.combatEnemies[id];
          if (cur.combatMode === "normal" && mover && mover.current.hp > 0) {
            const trapsHere = classArmadilheiroTraps(cur.combatPassiveState)
              .filter((t) => t.x === target.x && t.y === target.y);
            if (trapsHere.length) {
              const atkByOwner: Record<string, number> = {};
              for (const t of trapsHere) {
                const owner = cur.characters[t.ownerId];
                atkByOwner[t.ownerId] = owner ? finalStats(owner).atk : 0;
              }
              const st = { ...cur.combatPassiveState, entries: cur.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
              const pendings = classArmadilheiroStepOn(st, id, target.x, target.y, atkByOwner);
              if (pendings.length) {
                set({
                  combatPassiveState: st,
                  combatLog: [
                    ...pendings.map((pend) => ({
                      id: uid("lg"),
                      at: Date.now(),
                      kind: "passive" as const,
                      text: `Armadilha Mortal disparou: ${mover.name} pisou numa armadilha de ${cur.characters[pend.ownerId]?.name ?? "Armadilheiro"} — o mestre escolhe o tipo (Explosiva, Imobilizadora ou Serrilha).`,
                    })),
                    ...get().combatLog,
                  ].slice(0, 80),
                });
              }
            }
          }
        }

        // Homunculo: tocado = adjacente (manhattan 1) enquanto stun de Corpo Artificial
        const s = get();
        const logs: CombatLogEntry[] = [];
        for (const hid of s.combatParticipants) {
          const h = s.characters[hid];
          if (!h || h.raceId !== "homunculo") continue;
          const stunned = s.combatStatusEffects.some(
            (e) => e.targetId === hid && e.id === "stun" && e.stacks > 0
          );
          if (!stunned) continue;
          const hp = s.combatPositions[hid];
          const mp = s.combatPositions[id];
          if (!hp || !mp) continue;
          const dist = Math.abs(hp.x - mp.x) + Math.abs(hp.y - mp.y);
          if (dist !== 1) continue;
          const r = raceHomunculusTryReactivate(h, true);
          if (r.ok) {
            get().removeCombatStatusEffect("stun", hid);
            logs.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: h.name+": "+(r.note||"reativado") });
          }
        }
        if (logs.length) set({ combatLog: [...logs, ...get().combatLog].slice(0, 80) });

        // Batedor — Olhos do Predador (12/12/2026): mover pode pôr o
        // Batedor a até 6 casas de um escondido (ou o escondido pode
        // entrar no alcance dele) — re-varre a detecção a cada
        // movimento, mesmo padrão do Domínio da Lança. Empurrão
        // forçado (Investida) não passa por aqui; a revelação então
        // sai na próxima varredura (nextTurn/movimento/esconder).
        get().refreshHiddenDetection();
      },

      setAllowBossEscape: (value) => {
        set({ allowBossEscape: value });
      },

      startWorldBossCombat: (bossId, level) => {
        // Não atropela um combate em andamento (a proximidade já
        // checa; o botão manual do duo também passa por aqui).
        if (get().combatActive) return;
        const boss = WORLD_BOSS_DETAILS.find((item) => item.id === bossId);
        if (!boss) return;

        const bossLevel =
          boss.levels.find((entry) => entry.level === level) ??
          boss.levels[boss.levels.length - 1];

        if (!bossLevel) return;

        const s = get();

        const playerIds = s.slots.filter(
          (id): id is string =>
            Boolean(id && s.characters[id] && s.characters[id].current.hp > 0),
        );

        const bossTurnId = "world-boss";

        const order = [...playerIds, bossTurnId].sort((a, b) => {
          const aStats =
            a === bossTurnId ? bossLevel.stats : finalStats(s.characters[a]);
          const bStats =
            b === bossTurnId ? bossLevel.stats : finalStats(s.characters[b]);

          if (bStats.agi !== aStats.agi) return bStats.agi - aStats.agi;
          if (bStats.int !== aStats.int) return bStats.int - aStats.int;
          return bStats.est - aStats.est;
        });

        const turnIndex = 0;
        const firstId = order[turnIndex] ?? null;

        set({
          combatMode: "world-boss",
          combatActive: true,
          worldBossId: bossId,
          // Arena do boss: jogadores à esquerda, boss à direita — igual
          // ao combate normal. O boss é um participante ("world-boss")
          // para aparecer no grid e poder ser movido pelo mestre.
          combatParticipants: [...playerIds, BOSS_PARTICIPANT_ID],
          combatPositions: {
            ...Object.fromEntries(
              playerIds.map((id, i) => [
                id,
                { x: 1, y: Math.min(11, 2 + i * 2) },
              ]),
            ),
            [BOSS_PARTICIPANT_ID]: { x: 14, y: 5 },
          },
          combatMovement: Object.fromEntries(
            [...playerIds, BOSS_PARTICIPANT_ID].map((id) => [
              id,
              MOVE_PER_TURN,
            ]),
          ),
          // Hræsvelgr começa voando (airborne: true no meta dele).
          combatAirborne:
            bossId === "hraesvelgr"
              ? { [BOSS_PARTICIPANT_ID]: emptyHraesvelgrMeta().airborne }
              : {},
          worldBossCombat: {
            bossId,
            level: bossLevel.level,
            current: {
              hp: bossLevel.stats.hp,
              mp: bossLevel.stats.mp,
              est: bossLevel.stats.est,
              san: bossLevel.stats.san,
            },
            turnOrder: order,
            turnIndex,
            round: 1,
            targetId:
              firstId === bossTurnId
                ? playerIds[0] ?? null
                : bossTurnId,
            effects: initializeWorldBossEffects(bossId),
          wendigoMeta: bossId === "wendigo" ? emptyWendigoMeta() : undefined,
          tsuchigumoMeta: bossId === "tsuchigumo" ? emptyTsuchigumoMeta() : undefined,
          camazotzMeta: bossId === "camazotz" ? emptyCamazotzMeta() : undefined,
          ammitMeta: bossId === "ammit" ? emptyAmmitMeta() : undefined,
          fenrirMeta: bossId === "fenrir" ? emptyFenrirMeta() : undefined,
          raijuMeta: bossId === "raiju" ? emptyRaijuMeta() : undefined,
          jormungandrMeta: bossId === "jormungandr" ? emptyJormungandrMeta() : undefined,
          ratatoskrMeta: bossId === "ratatoskr" ? emptyRatatoskrMeta() : undefined,
          eikthyrnirMeta: bossId === "eikthyrnir" ? emptyEikthyrnirMeta() : undefined,
          hatiSkollMeta:
            bossId === "hati-skoll"
              ? createDuoHatiSkollMeta(bossLevel.stats, bossLevel.stats)
              : bossId === "hati" || bossId === "skoll"
                ? emptyHatiSkollMeta()
                : undefined,
          hraesvelgrMeta: bossId === "hraesvelgr" ? emptyHraesvelgrMeta() : undefined,
            cooldowns: [],
      affinityReactionBlocks: [],
          },
        });
      },

      nextWorldBossTurn: (requestedSkillName, requestedTargetId) => {
        // Vitória/derrota encerram a Boss fight (antes a luta
        // ficava presa em combatActive para sempre).
        if (finishWorldBossIfEnded(get, set)) return;
        const s = get();
        const combat = s.worldBossCombat;
        const executingMasterAction = Boolean(
          combat &&
          combat.turnOrder[combat.turnIndex] === "world-boss" &&
          requestedTargetId !== undefined
        );
        const affinityReactionBlocks = combat
          ? executingMasterAction
            ? combat.affinityReactionBlocks
            : tickAffinityReactionBlocks(combat.affinityReactionBlocks)
          : [];
        const worldBossEffects = combat
          ? executingMasterAction
            ? combat.effects
            : tickWorldBossEffects(combat.effects)
          : [];

        if (!combat || !s.combatActive || s.combatMode !== "world-boss") return;
        if (combat.turnOrder.length === 0) return;

        let nextIndex = combat.turnIndex;
        let nextId: string | null = executingMasterAction ? "world-boss" : null;
        let wrapped = false;

        if (!executingMasterAction) {
          for (let step = 1; step <= combat.turnOrder.length; step += 1) {
          const candidateIndex =
            (combat.turnIndex + step) % combat.turnOrder.length;
          const candidateId = combat.turnOrder[candidateIndex];

          if (candidateId === "world-boss") {
            if (combat.current.hp > 0) {
              nextIndex = candidateIndex;
              nextId = candidateId;
              wrapped = candidateIndex <= combat.turnIndex;
              break;
            }
            continue;
          }

          const character = s.characters[candidateId];

          if (character && character.current.hp > 0) {
            nextIndex = candidateIndex;
            nextId = candidateId;
            wrapped = candidateIndex <= combat.turnIndex;
            break;
          }
        }

          }

        if (!nextId) return;

        const targetId =
          nextId === "world-boss"
            ? (executingMasterAction ? requestedTargetId ?? null : null)
            : "world-boss";

        let poisonCharacters = s.characters;

        if (!executingMasterAction) {
          for (const effect of combat.effects) {
          if (
            effect.id !== "poison" ||
            !effect.targetId ||
            effect.duration === null ||
            effect.duration <= 0
          ) {
            continue;
          }

          const poisonedCharacter = poisonCharacters[effect.targetId];

          if (!poisonedCharacter || poisonedCharacter.current.hp <= 0) {
            continue;
          }

          poisonCharacters = {
            ...poisonCharacters,
            [effect.targetId]: {
              ...poisonedCharacter,
              current: {
                ...poisonedCharacter.current,
                hp: Math.max(
                  0,
                  poisonedCharacter.current.hp - 2,
                ),
              },
            },
          };
          }
        }

        let turnNotes: string[] = [];
        let wendigoMetaTurn = combat.wendigoMeta;
        if (!executingMasterAction && combat.bossId === "tsuchigumo") {
          const adv = tsuchiOnTurnAdvance(
            combat.tsuchigumoMeta || emptyTsuchigumoMeta(),
            combat.level,
          );
          // apply silk DoT + EST regen below after set — store notes
          turnNotes = adv.notes;
          // stash for set
          (combat as { _tsuchiAdv?: typeof adv })._tsuchiAdv = adv;
        }
        if (!executingMasterAction && combat.bossId === "hraesvelgr") {
          const alive = combat.turnOrder
            .filter((id) => id !== "world-boss")
            .map((id) => get().characters[id])
            .filter((c) => c && c.current.hp > 0)
            .map((c) => ({ id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp }));
          const baseStats = {
            hp: 100, mp: 100, est: 100, atk: 22, atkMgc: 24, agi: 18, def: 12, res: 12, int: 14, san: 14,
          };
          const adv = hraesvelgrOnTurnAdvance(
            combat.hraesvelgrMeta || emptyHraesvelgrMeta(),
            baseStats,
            alive,
            rollDie,
          );
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          for (const d of adv.skyfallDamages) {
            const ch = poisonCharacters[d.targetId] ?? get().characters[d.targetId];
            if (ch && ch.current.hp > 0) {
              poisonCharacters = {
                ...poisonCharacters,
                [d.targetId]: {
                  ...ch,
                  current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                },
              };
            }
          }
          (combat as any)._hraeMeta = adv.meta;
        }
        if (!executingMasterAction && (combat.bossId === "hati" || combat.bossId === "skoll")) {
          const adv = hatiSkollOnTurnAdvance(combat.hatiSkollMeta || emptyHatiSkollMeta());
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          (combat as any)._twinMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "eikthyrnir") {
          const adv = eikthyrnirOnTurnAdvance(combat.eikthyrnirMeta || emptyEikthyrnirMeta());
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          (combat as any)._eikMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "ratatoskr") {
          const baseStats = {
            hp: 100, mp: 100, est: 100, atk: 20, atkMgc: 25, agi: 12, def: 12, res: 15, int: 20, san: 20,
          };
          const adv = ratatoskrOnTurnAdvance(
            combat.ratatoskrMeta || emptyRatatoskrMeta(),
            baseStats,
            combat.current.mp,
            combat.current.hp,
          );
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          (combat as any)._rataMeta = adv.meta;
          (combat as any)._rataMp = adv.bossMp;
          (combat as any)._rataHp = adv.bossHp;
        }
        if (!executingMasterAction && combat.bossId === "jormungandr") {
          const adj = combat.turnOrder.filter(
            (id) => id !== "world-boss" && (get().characters[id]?.current.hp ?? 0) > 0,
          );
          const adv = jormungandrOnTurnAdvance(
            combat.jormungandrMeta || emptyJormungandrMeta(),
            (get().worldBossCombat ? { hp: get().worldBossCombat!.current.hp || 1, mp: 100, est: 100, atk: 20, atkMgc: 20, agi: 10, def: 10, res: 10, int: 10, san: 10 } : { hp: 1, mp: 100, est: 100, atk: 20, atkMgc: 20, agi: 10, def: 10, res: 10, int: 10, san: 10 }),
            combat.current.hp,
            combat.current.mp,
            combat.current.est,
            adj,
          );
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          for (const d of [...adv.dragDamages, ...adv.whirlpoolDamages]) {
            const ch = poisonCharacters[d.targetId] ?? get().characters[d.targetId];
            if (ch && ch.current.hp > 0) {
              poisonCharacters = {
                ...poisonCharacters,
                [d.targetId]: {
                  ...ch,
                  current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                },
              };
            }
          }
          (combat as any)._jormMeta = adv.meta;
          (combat as any)._jormMp = adv.bossMp;
          (combat as any)._jormEst = adv.bossEst;
        }
        if (!executingMasterAction && combat.bossId === "raiju") {
          const aliveIds = combat.turnOrder.filter(
            (id) => id !== "world-boss" && (get().characters[id]?.current.hp ?? 0) > 0,
          );
          const adv = raijuOnTurnAdvance(
            combat.raijuMeta || emptyRaijuMeta(),
            aliveIds,
            20,
            rollDie,
          );
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          for (const d of [...adv.dotDamages, ...adv.trailDamages]) {
            const ch = poisonCharacters[d.targetId] ?? get().characters[d.targetId];
            if (ch && ch.current.hp > 0) {
              poisonCharacters = {
                ...poisonCharacters,
                [d.targetId]: {
                  ...ch,
                  current: {
                    ...ch.current,
                    hp: Math.max(0, ch.current.hp - d.damage),
                  },
                },
              };
            }
          }
          (combat as { _raijuMeta?: typeof adv.meta })._raijuMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "fenrir") {
          const adv = fenrirOnTurnAdvance(combat.fenrirMeta || emptyFenrirMeta(), true);
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          (combat as any)._fenrirMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "ammit") {
          const adv = ammitOnTurnAdvance(combat.ammitMeta || emptyAmmitMeta());
          turnNotes = (typeof turnNotes !== "undefined" ? turnNotes : []).concat(adv.notes);
          (combat as any)._ammitMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "camazotz") {
          const adv = camazotzOnTurnAdvance(combat.camazotzMeta || emptyCamazotzMeta());
          turnNotes = turnNotes.concat(adv.notes);
          (combat as any)._camaMeta = adv.meta;
        }
        if (!executingMasterAction && combat.bossId === "wendigo") {
          const adv = wendigoOnTurnAdvance(combat.wendigoMeta || emptyWendigoMeta());
          wendigoMetaTurn = adv.meta;
          turnNotes = adv.notes;
        }

        set({
          characters: poisonCharacters,
          worldBossCombat: {
            ...combat,
            turnIndex: nextIndex,
            round: wrapped ? combat.round + 1 : combat.round,
            targetId,
            cooldowns: combat.cooldowns,
            effects: worldBossEffects,
            affinityReactionBlocks,
            ...(wendigoMetaTurn ? { wendigoMeta: wendigoMetaTurn } : {}),
            ...((combat as any)._hraeMeta ? { hraesvelgrMeta: (combat as any)._hraeMeta } : {}),
            ...((combat as any)._twinMeta ? { hatiSkollMeta: (combat as any)._twinMeta } : {}),
            ...((combat as any)._eikMeta ? { eikthyrnirMeta: (combat as any)._eikMeta } : {}),
            ...((combat as any)._rataMeta ? { ratatoskrMeta: (combat as any)._rataMeta, current: { ...combat.current, mp: (combat as any)._rataMp ?? combat.current.mp, hp: (combat as any)._rataHp ?? combat.current.hp } } : {}),
            ...((combat as any)._jormMeta ? { jormungandrMeta: (combat as any)._jormMeta, current: { ...combat.current, mp: (combat as any)._jormMp ?? combat.current.mp, est: (combat as any)._jormEst ?? combat.current.est } } : {}),
            ...((combat as any)._fenrirMeta
              ? { fenrirMeta: (combat as any)._fenrirMeta }
              : {}),
            ...((combat as any)._ammitMeta
              ? { ammitMeta: (combat as any)._ammitMeta }
              : {}),
            ...((combat as any)._camaMeta
              ? { camazotzMeta: (combat as any)._camaMeta }
              : {}),
            ...((combat as any)._raijuMeta
              ? { raijuMeta: (combat as any)._raijuMeta }
              : {}),
            ...((combat as any)._tsuchiAdv
              ? { tsuchigumoMeta: (combat as any)._tsuchiAdv.meta }
              : {}),
          },
          // O turno de nextId começou: movimento dele volta para 5
          // (igual ao combate normal).
          combatMovement: {
            ...get().combatMovement,
            [nextId]: MOVE_PER_TURN,
          },
          // Hræsvelgr no ar: o token do boss flutua enquanto airborne
          // (volta a voar depois da Queda do Céu, no turno seguinte).
          ...((combat as any)._hraeMeta
            ? {
                combatAirborne: {
                  ...get().combatAirborne,
                  [BOSS_PARTICIPANT_ID]: (combat as any)._hraeMeta.airborne,
                },
              }
            : {}),
          ...(turnNotes.length
            ? {
                combatLog: [
                  ...turnNotes.map((text) => ({
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "system" as const,
                    text,
                  })),
                  ...get().combatLog,
                ].slice(0, 80),
              }
            : {}),
        });

        if (
          nextId === "world-boss" &&
          combat.bossId === "ratatoskr"
        ) {
          const effects = addWorldBossEffect(combat.effects, {
            id: "ratatoskr-arcane-energy",
            name: "Energia Arcana",
            duration: null,
            source: "boss",
            targetId: "world-boss",
            stacks: 1,
          }).map((effect) =>
            effect.id === "ratatoskr-arcane-energy"
              ? { ...effect, stacks: Math.min(5, effect.stacks) }
              : effect,
          );

          set({
            worldBossCombat: {
              ...get().worldBossCombat!,
              effects,
            },
          });
        }

        if (nextId === "world-boss" && !executingMasterAction) return;

        if (nextId === "world-boss" && targetId) {
          const boss = WORLD_BOSS_DETAILS.find(
            (entry) => entry.id === combat.bossId,
          );
          const bossLevel = boss?.levels.find(
            (entry) => entry.level === combat.level,
          );
          const target = s.characters[targetId];

          if (bossLevel && target) {
            const skillExecution =
              typeof requestedSkillName === "string"
                ? executeWorldBossSkill(
                    {
                      ...combat,
                      cooldowns: get().worldBossCombat?.cooldowns ?? [],
                    },
                    requestedSkillName,
                  )
                : null;

            if (typeof requestedSkillName === "string" && !skillExecution) return;

            if (skillExecution) {
              let reactionBlocks =
                get().worldBossCombat?.affinityReactionBlocks ?? [];

              const skillAffinity = skillExecution.skill.affinityId;
              const hasDragonFury = get().combatStatusEffects.some(
                (effect) =>
                  effect.id === "dragon-fury" &&
                  effect.targetId === targetId &&
                  effect.stacks > 0,
              );
              const targetAffinities = [
                ...new Set([
                  target.affinityId,
                  ...(hasDragonFury ? ["fogo"] : []),
                ]),
              ];

              if (skillAffinity) {
                let reaction: ReturnType<typeof resolveAffinityReaction> = null;

                for (const targetAffinity of targetAffinities) {
                  if (!targetAffinity) continue;
                  const candidate = resolveAffinityReaction(
                    skillAffinity,
                    targetAffinity,
                  );
                  if (
                    candidate &&
                    !isAffinityReactionBlocked(
                      reactionBlocks,
                      candidate.reactionId,
                    )
                  ) {
                    reaction = candidate;
                    break;
                  }
                }

                if (reaction) {
                  if (!reaction.activated) {
                    reactionBlocks = blockAffinityReaction(
                      reactionBlocks,
                      reaction.reactionId,
                      reaction.blockTurns,
                    );
                  } else {
                    const reactionEffect = STATUS_EFFECTS[reaction.effectId];

                    if (reactionEffect) {
                      const reactionDurations: Record<string, number | null> = {
                        bleeding: 2,
                        stun: 1,
                        freeze: 1,
                        cold: 2,
                        slow: 2,
                        infect: 1,
                        burn: 3,
                        blind: 1,
                        weakness: 2,
                        poison:
                          reaction.effectId === "poison" &&
                          get().worldBossCombat?.effects.some(
                            (effect) =>
                              effect.id === "silk_thread" &&
                              effect.targetId === targetId,
                          )
                            ? 3
                            : 2,
                        cancel: 1,
                        wet: null,
                        silk_thread: null,
                        explosion: null,
                      };

                      let reactionWorldBossEffects = addWorldBossEffect(
                        get().worldBossCombat?.effects ?? [],
                        {
                          id: reaction.effectId,
                          name: reactionEffect.name,
                          duration:
                            reactionDurations[reaction.effectId] ?? null,
                          source: "system",
                          targetId,
                          stacks: 1,
                        },
                      );

                      if (
                        reaction.effectId === "cold" &&
                        reactionWorldBossEffects.find(
                          (effect) =>
                            effect.id === "cold" &&
                            effect.targetId === targetId,
                        )?.stacks === 3
                      ) {
                        reactionWorldBossEffects = removeWorldBossEffect(
                          reactionWorldBossEffects,
                          "cold",
                          targetId,
                        );

                        reactionWorldBossEffects = addWorldBossEffect(
                          reactionWorldBossEffects,
                          {
                            id: "freeze",
                            name: STATUS_EFFECTS.freeze.name,
                            duration: 1,
                            source: "system",
                            targetId,
                            stacks: 1,
                          },
                        );
                      }

                      if (
                        reaction.effectId === "silk_thread" &&
                        reactionWorldBossEffects.find(
                          (effect) =>
                            effect.id === "silk_thread" &&
                            effect.targetId === targetId,
                        )?.stacks === 3
                      ) {
                        reactionWorldBossEffects = removeWorldBossEffect(
                          reactionWorldBossEffects,
                          "silk_thread",
                          targetId,
                        );

                        reactionWorldBossEffects = addWorldBossEffect(
                          reactionWorldBossEffects,
                          {
                            id: "immobilize",
                            name: STATUS_EFFECTS.immobilize.name,
                            duration: 1,
                            source: "system",
                            targetId,
                            stacks: 1,
                          },
                        );
                      }

                      set({
                        worldBossCombat: {
                          ...get().worldBossCombat!,
                          effects: reactionWorldBossEffects,
                        },
                      });
                    }
                  }
                }
              }

              const skillLog = {
                id: uid("lg"),
                at: Date.now(),
                kind: "system" as const,
                              text: `O World Boss usa ${skillExecution.skill.name}.`,
              };

              set({
                worldBossCombat: {
                  ...get().worldBossCombat!,
                  cooldowns: skillExecution.cooldowns,
                  affinityReactionBlocks: reactionBlocks,
                },
                combatLog: [skillLog, ...get().combatLog].slice(0, 80),
                tab: "combate",
              });
// --- Kit Wendigo ---
              if (combat.bossId === "tsuchigumo" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.tsuchigumoMeta || emptyTsuchigumoMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id,
                  hp: c.current.hp,
                  maxHp: finalStats(c).hp,
                }));
                const resolved = resolveTsuchigumoSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  let effects = wb.effects;
                  for (const s of resolved.silkApplies) {
                    effects = addWorldBossEffect(effects, {
                      id: "silk_thread", name: "Fio de Seda", duration: 3, source: "boss",
                      targetId: s.targetId, stacks: s.stacks,
                    });
                    get().applyCombatStatusEffect("silk_thread", s.targetId, {
                      duration: 3, stacks: s.stacks, sourceId: "world-boss",
                    });
                  }
                  for (const id of resolved.immobilizes) {
                    get().applyCombatStatusEffect("immobilize", id, {
                      duration: 1, sourceId: "world-boss",
                    });
                  }
                  for (const p of resolved.poisons) {
                    get().applyCombatStatusEffect("poison", p.targetId, {
                      duration: p.duration, sourceId: "world-boss",
                    });
                  }
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      effects,
                      tsuchigumoMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "hraesvelgr" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.hraesvelgrMeta || emptyHraesvelgrMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                const resolved = resolveHraesvelgrSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      hraesvelgrMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    // Queda do Céu desce o boss (airborne: false); as
                    // outras skills o mantêm no ar — o token acompanha.
                    combatAirborne: {
                      ...get().combatAirborne,
                      [BOSS_PARTICIPANT_ID]: resolved.meta.airborne,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if ((combat.bossId === "hati" || combat.bossId === "skoll" || combat.bossId === "hati-skoll") && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.hatiSkollMeta || emptyHatiSkollMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                /* twin-duo-resolve */
                let actorId = combat.bossId === "skoll" ? "skoll" : combat.bossId === "hati" ? "hati" : (wb.hatiSkollMeta?.activeActor || "hati");
                if (combat.bossId === "hati-skoll") {
                  const order = twinActionOrder(wb.hatiSkollMeta || emptyHatiSkollMeta());
                  actorId = order[0] || "hati";
                }
                const resolved =
                  actorId === "hati"
                    ? resolveHatiSkill(skillExecution.skill.name, {
                        level: combat.level,
                        baseStats: bossLevel.stats,
                        meta,
                        bossHp: wb.current.hp,
                        bossMp: wb.current.mp,
                        bossEst: wb.current.est,
                        primaryTargetId: targetId,
                        targets,
                        rollDie,
                      })
                    : resolveSkollSkill(skillExecution.skill.name, {
                        level: combat.level,
                        baseStats: bossLevel.stats,
                        meta,
                        bossHp: wb.current.hp,
                        bossMp: wb.current.mp,
                        bossEst: wb.current.est,
                        primaryTargetId: targetId,
                        targets,
                        rollDie,
                      });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  for (const s of resolved.status) {
                    const id =
                      s.kind === "infect"
                        ? "infect"
                        : s.kind === "bleed"
                          ? "bleeding"
                          : s.kind === "stun"
                            ? "stun"
                            : "weakness";
                    try {
                      get().applyCombatStatusEffect(id as any, s.targetId, {
                        duration: s.duration,
                        sourceId: "world-boss",
                      });
                    } catch {}
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      hatiSkollMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "eikthyrnir" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.eikthyrnirMeta || emptyEikthyrnirMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                const resolved = resolveEikthyrnirSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      eikthyrnirMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "ratatoskr" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.ratatoskrMeta || emptyRatatoskrMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                const resolved = resolveRatatoskrSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      ratatoskrMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "jormungandr" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.jormungandrMeta || emptyJormungandrMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                const resolved = resolveJormungandrSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      jormungandrMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "raiju" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.raijuMeta || emptyRaijuMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id,
                  hp: c.current.hp,
                  maxHp: finalStats(c).hp,
                }));
                const resolved = resolveRaijuSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: {
                        ...ch.current,
                        hp: Math.max(0, ch.current.hp - d.damage),
                      },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      raijuMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"),
                        at: Date.now(),
                        kind: "system" as const,
                        text,
                      })),
                      {
                        id: uid("lg"),
                        at: Date.now(),
                        kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "fenrir" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.fenrirMeta || emptyFenrirMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp, adjacent: true,
                }));
                const resolved = resolveFenrirSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp, mp: resolved.bossMp, est: resolved.bossEst,
                      },
                      fenrirMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "system" as const, text })),
                      { id: uid("lg"), at: Date.now(), kind: "system" as const, text: "O World Boss usa " + skillExecution.skill.name + "." },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "ammit" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.ammitMeta || emptyAmmitMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp,
                }));
                const resolved = resolveAmmitSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const id of resolved.immobilizes) {
                    get().applyCombatStatusEffect("immobilize", id, { duration: 1, sourceId: "world-boss" });
                  }
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp, mp: resolved.bossMp, est: resolved.bossEst,
                      },
                      ammitMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "system" as const, text })),
                      { id: uid("lg"), at: Date.now(), kind: "system" as const, text: "O World Boss usa " + skillExecution.skill.name + "." },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "camazotz" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.camazotzMeta || emptyCamazotzMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id,
                  hp: c.current.hp,
                  maxHp: finalStats(c).hp,
                  bleeding: get().combatStatusEffects.some((e) => e.id === "bleeding" && e.targetId === c.id),
                }));
                const resolved = resolveCamazotzSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  for (const b of resolved.bleeds) {
                    get().applyCombatStatusEffect("bleeding", b.targetId, {
                      duration: b.duration,
                      stacks: b.stacks || 1,
                      sourceId: "world-boss",
                    });
                  }
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    get().patchCharacter(d.targetId, {
                      current: { ...ch.current, hp: Math.max(0, ch.current.hp - d.damage) },
                    });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      camazotzMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({
                        id: uid("lg"), at: Date.now(), kind: "system" as const, text,
                      })),
                      {
                        id: uid("lg"), at: Date.now(), kind: "system" as const,
                        text: "O World Boss usa " + skillExecution.skill.name + ".",
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

              if (combat.bossId === "wendigo" && skillExecution) {
                const wb = get().worldBossCombat!;
                const meta = wb.wendigoMeta || emptyWendigoMeta();
                const alive = combat.turnOrder
                  .filter((id) => id !== "world-boss")
                  .map((id) => get().characters[id])
                  .filter((c) => c && c.current.hp > 0);
                const targets = alive.map((c) => ({
                  id: c.id,
                  hp: c.current.hp,
                  maxHp: finalStats(c).hp,
                  coldStacks: (wb.effects.find((e) => e.id === "cold" && e.targetId === c.id)?.stacks) || 0,
                  frozen: wb.effects.some((e) => e.id === "freeze" && e.targetId === c.id && e.stacks > 0),
                }));
                const resolved = resolveWendigoSkill(skillExecution.skill.name, {
                  level: combat.level,
                  baseStats: bossLevel.stats,
                  meta,
                  bossHp: wb.current.hp,
                  bossMp: wb.current.mp,
                  bossEst: wb.current.est,
                  primaryTargetId: targetId,
                  targets,
                  rollDie,
                });
                if (resolved) {
                  let effects = wb.effects;
                  for (const c of resolved.coldApplies) {
                    effects = addWorldBossEffect(effects, {
                      id: "cold", name: "Frio", duration: 2, source: "boss", targetId: c.targetId, stacks: c.stacks || 1,
                    });
                  }
                  for (const fid of resolved.freezes) {
                    effects = addWorldBossEffect(effects, {
                      id: "freeze", name: "Congelamento", duration: 1, source: "boss", targetId: fid, stacks: 1,
                    });
                    get().applyCombatStatusEffect("freeze", fid, { duration: 1, sourceId: "world-boss" });
                  }
                  for (const d of resolved.damages) {
                    const ch = get().characters[d.targetId];
                    if (!ch) continue;
                    const nh = Math.max(0, ch.current.hp - d.damage);
                    get().patchCharacter(d.targetId, { current: { ...ch.current, hp: nh } });
                  }
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      current: {
                        ...get().worldBossCombat!.current,
                        hp: resolved.bossHp,
                        mp: resolved.bossMp,
                        est: resolved.bossEst,
                      },
                      effects,
                      wendigoMeta: resolved.meta,
                      cooldowns: skillExecution.cooldowns,
                    },
                    combatLog: [
                      ...resolved.notes.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "system" as const, text })),
                      { id: uid("lg"), at: Date.now(), kind: "system" as const, text: "O World Boss usa " + skillExecution.skill.name + "." },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                }
              }

            }

            const triggeredExplosion =
              skillExecution &&
              get().worldBossCombat?.effects.some(
                (effect) =>
                  effect.id === "explosion" &&
                  effect.targetId === targetId,
              );

            const targetStats = finalStats(target);
            const targetColdStacks =
              combat.effects.find(
                (effect) =>
                  effect.id === "cold" &&
                  effect.targetId === targetId,
              )?.stacks ?? 0;

            targetStats.agi = Math.max(
              0,
              targetStats.agi - targetColdStacks,
            );

            const arcaneEnergy =
              combat.bossId === "ratatoskr"
                ? get().worldBossCombat?.effects.find(
                    (effect) =>
                      effect.id === "ratatoskr-arcane-energy" &&
                      effect.targetId === "world-boss",
                  )?.stacks ?? 0
                : 0;

            const bossMagicMultiplier =
              1 + arcaneEnergy * 0.08;

            const effectiveMagicAttack = Math.floor(
              bossLevel.stats.atkMgc * bossMagicMultiplier,
            );

            const usesMagicSkill =
              skillExecution?.skill.name === "Sombra Odiosa";

            const attackPower = usesMagicSkill
              ? effectiveMagicAttack
              : bossLevel.stats.atk;

            const defensePower = usesMagicSkill
              ? targetStats.res
              : targetStats.def;

            const attackerRoll = rollDie(20);
            const defenderRoll = rollDie(20);

            // Confronto de acerto (decisão do Jota, 12/12/2026):
            // físico é ATK contra DEF, mágico é ATK MGC contra RES —
            // cada lado soma o atributo ao D20. DEF/RES não reduzem
            // mais o dano aqui (antes subtraía metade da defesa);
            // são a defesa no confronto, como no combate normal.
            const attackerTotal = attackerRoll + attackPower;
            const defenderTotal = defenderRoll + defensePower;

            let hit = attackerTotal > defenderTotal;

            if (attackerTotal === defenderTotal) {
              hit =
                bossLevel.stats.agi > targetStats.agi ||
                (bossLevel.stats.agi === targetStats.agi &&
                  bossLevel.stats.int > targetStats.int);
            }

            // Crítico de habilidade (Jota, 12/12/2026): skill do
            // Boss tem teto 2x e skill com crítico próprio/multi-hit
            // (ex.: Fome que Avança, Garras Rachadoras) não critica.
            // Ataque básico do Boss continua ×2/×3. A skill do Boss
            // não tem `type` nos dados — é ofensiva por definição.
            const bossCrit = attackCrit(
              attackerRoll,
              skillExecution
                ? {
                    type: "ataque",
                    name: skillExecution.skill.name,
                    description: skillExecution.skill.description,
                  }
                : null,
            );
            const critical = bossCrit.mult;
            const criticalText = !hit
              ? ""
              : critical > 1
                ? ` (crítico ×${critical})`
                : bossCrit.block && attackerRoll >= 15
                  ? bossCrit.block === "critico-proprio"
                    ? " (habilidade já tem crítico próprio — não critica)"
                    : " (habilidade causa dano mais de uma vez — não critica)"
                  : "";

            // Dano de skill = máximo do atributo, sem rolagem (Jota,
            // 12/12/2026): skill do Boss causa attackPower cheio;
            // ataque básico do Boss continua rolando o dado. O
            // efeito da skill já foi aplicado acima (skillExecution).
            const damage = hit
              ? (skillExecution
                  ? Math.max(1, attackPower)
                  : Math.max(1, rollDie(Math.max(1, attackPower)))) * critical
              : 0;

            const confrontationText =
              " (D20 " + attackerRoll + " + " +
              (usesMagicSkill ? "ATK MGC " : "ATK ") + attackPower +
              " = " + attackerTotal + " contra D20 " + defenderRoll +
              " + " + (usesMagicSkill ? "RES " : "DEF ") + defensePower +
              " = " + defenderTotal + ")";

            if (triggeredExplosion) {
              const currentEffects =
                get().worldBossCombat?.effects ?? [];
              const explosionEffect = currentEffects.find(
                (effect) =>
                  effect.id === "explosion" &&
                  effect.targetId === targetId,
              );

              if (explosionEffect) {
                const damageValues = [
                  ...(explosionEffect.damageValues ?? []),
                  damage,
                ];

                if (damageValues.length >= 2) {
                  const explosionDamage = Math.floor(
                    (damageValues[0] + damageValues[1]) * 0.2,
                  );

                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      effects: removeWorldBossEffect(
                        currentEffects,
                        "explosion",
                        targetId,
                      ),
                    },
                  });

                  set({
                    characters: {
                      ...get().characters,
                      [targetId]: {
                        ...target,
                        current: {
                          ...target.current,
                          hp: Math.max(
                            0,
                            target.current.hp - explosionDamage,
                          ),
                        },
                      },
                    },
                    combatLog: [
                      {
                        id: uid("lg"),
                        at: Date.now(),
                        kind: "system" as const,
                        text: `Explosão causa ${explosionDamage} de dano em ${target.name}.`,
                      },
                      ...get().combatLog,
                    ].slice(0, 80),
                  });
                } else {
                  set({
                    worldBossCombat: {
                      ...get().worldBossCombat!,
                      effects: currentEffects.map((effect) =>
                        effect.id === "explosion" &&
                        effect.targetId === targetId
                          ? { ...effect, damageValues }
                          : effect,
                      ),
                    },
                  });
                }
              }
            }

            const nextPlayerHp = Math.max(
              0,
              target.current.hp - damage,
            );

            const logEntry = {
              id: uid("lg"),
              at: Date.now(),
              kind: hit ? ("hit" as const) : ("miss" as const),
              text: skillExecution
                ? hit
                  ? `O World Boss usa ${skillExecution.skill.name} em ${target.name} e causa ${damage} de dano${criticalText}.${confrontationText}`
                  : `O World Boss usa ${skillExecution.skill.name}, mas erra ${target.name}.${confrontationText}`
                : hit
                  ? `O World Boss ataca ${target.name} e causa ${damage} de dano${criticalText}.${confrontationText}`
                  : `O World Boss erra o ataque contra ${target.name}.${confrontationText}`,
            };

            set({
              characters: {
                ...s.characters,
                [targetId]: {
                  ...target,
                  current: {
                    ...target.current,
                    hp: nextPlayerHp,
                  },
                },
              },
              combatLog: [logEntry, ...s.combatLog].slice(0, 80),
              tab: "combate",
            });

            const updatedCooldowns = tickWorldBossCooldowns(
              get().worldBossCombat?.cooldowns ?? [],
            );

            set({
              worldBossCombat: {
                ...get().worldBossCombat!,
                cooldowns: updatedCooldowns,
              },
            });

            get().nextWorldBossTurn();
          }
        }
      },

      worldBossMasterAction: (skillName, targetId) => {

        if (finishWorldBossIfEnded(get, set)) return;

        const s = get();

        const combat = s.worldBossCombat;

        if (!combat || !s.combatActive || s.combatMode !== "world-boss" || s.role !== "mestre") return;

        if (combat.turnOrder[combat.turnIndex] !== "world-boss") return;

        const target = s.characters[targetId];

        if (!target || target.current.hp <= 0) return;

        if (skillName !== null) {

          const skill = getWorldBossAvailableSkills(combat.bossId, combat.level).find((entry) => entry.name === skillName);

          if (!skill || !canUseWorldBossSkill(skill, combat.cooldowns)) return;

        }

        get().nextWorldBossTurn(skillName, targetId);

      },


      worldBossAttack: (characterId) => {
        if (finishWorldBossIfEnded(get, set)) return;
        const s = get();
        const combat = s.worldBossCombat;

        if (!combat || !s.combatActive || s.combatMode !== "world-boss") return;
        if (!s.characters[characterId]) return;

        const currentActor = combat.turnOrder[combat.turnIndex];
        if (currentActor !== characterId) return;
        if (combat.targetId !== "world-boss") return;

        const character = s.characters[characterId];
        if (character.current.hp <= 0) return;

        if (
          combat.effects.some(
            (effect) =>
              (effect.id === "freeze" ||
                effect.id === "immobilize") &&
              effect.targetId === characterId,
          )
        ) {
          get().nextWorldBossTurn();
          return;
        }

        const boss = WORLD_BOSS_DETAILS.find(
          (entry) => entry.id === combat.bossId,
        );
        const bossLevel = boss?.levels.find(
          (entry) => entry.level === combat.level,
        );

        if (!boss || !bossLevel) return;

        const stats = finalStats(character);
        const attackerRoll = rollDie(20);
        const defenderRoll = rollDie(20);

        // Confronto de acerto (decisão do Jota, 12/12/2026): o
        // ataque básico contra o Boss é físico — D20 + ATK do
        // personagem contra D20 + DEF do Boss, como no combate
        // normal. (Este caminho não tem ataque mágico; se um dia
        // tiver, o par é ATK MGC contra RES.)
        const attackerTotal = attackerRoll + stats.atk;
        const defenderTotal = defenderRoll + bossLevel.stats.def;

        let hit = attackerTotal > defenderTotal;

        if (attackerTotal === defenderTotal) {
          if (stats.agi !== bossLevel.stats.agi) {
            hit = stats.agi > bossLevel.stats.agi;
          } else {
            hit = stats.int > bossLevel.stats.int;
          }
        }

        const critical =
          attackerRoll === 20 ? 3 : attackerRoll >= 15 ? 2 : 1;

        const damage = hit
          ? rollDie(Math.max(1, stats.atk)) * critical
          : 0;

        let nextHp = Math.max(0, combat.current.hp - damage);
        let wendigoMeta = combat.wendigoMeta;
        let shieldNote = "";
        if (hit && damage > 0 && combat.bossId === "ammit") {
          let meta = ammitRegisterHitTaken(combat.ammitMeta || emptyAmmitMeta());
          const mult = ammitIncomingDamageMult(meta);
          const reduced = Math.max(0, Math.floor(damage * mult));
          // weight on attacker for dealing damage
          meta = ammitAddWeight(meta, characterId, 1);
          nextHp = Math.max(0, combat.current.hp - reduced);
          wendigoMeta = undefined as never;
          (combat as any)._ammitAfterHit = meta;
          shieldNote = mult < 1 ? " (Corpo de Rocha)" : "";
        } else if (hit && damage > 0 && combat.bossId === "wendigo") {
          const meta = combat.wendigoMeta || emptyWendigoMeta();
          const absorbed = wendigoAbsorbShield(meta, damage);
          wendigoMeta = absorbed.meta;
          nextHp = Math.max(0, combat.current.hp - absorbed.remaining);
          const blocked = damage - absorbed.remaining;
          if (blocked > 0) shieldNote = " (Carne Extra absorveu " + blocked + ")";
        }

        const logEntry = {
          id: uid("lg"),
          at: Date.now(),
          kind: hit ? ("hit" as const) : ("miss" as const),
          text: hit
            ? character.name + " acerta o World Boss por " + damage + " de dano" + shieldNote + ". (D20 " + attackerRoll + " + ATK " + stats.atk + " = " + attackerTotal + " contra D20 " + defenderRoll + " + DEF " + bossLevel.stats.def + " = " + defenderTotal + ")"
            : character.name + " erra o ataque contra o World Boss. (D20 " + attackerRoll + " + ATK " + stats.atk + " = " + attackerTotal + " contra D20 " + defenderRoll + " + DEF " + bossLevel.stats.def + " = " + defenderTotal + ")",
        };

        set({
          worldBossCombat: {
            ...combat,
            current: {
              ...combat.current,
              hp: nextHp,
            },
            ...(wendigoMeta ? { wendigoMeta } : {}),
          },
          combatLog: [logEntry, ...s.combatLog].slice(0, 80),
          tab: "combate",
        });

        if (nextHp > 0) {
          get().nextWorldBossTurn();
        } else {
          // Boss caiu: vitória encerra a Boss fight (antes só não
          // avançava o turno e o combate ficava preso).
          finishWorldBossIfEnded(get, set);
        }
      },

      startCombat: () => {
        let s = get();
        if (s.role !== "mestre") return;
        // Necromante/Invocador/Artífice: temporário de batalha anterior
        // nunca entra na nova (rede de segurança além da limpeza no
        // fim do combate).
        const sweptServos = sweepTemporaries(s);
        if (sweptServos.removedIds.length > 0) {
          set({
            characters: sweptServos.characters,
            npcs: sweptServos.npcs,
            combatNpcIds: sweptServos.combatNpcIds,
            combatParticipants: s.combatParticipants.filter(
              (id) => !sweptServos.removedIds.includes(id),
            ),
            slots: s.slots.map((id) =>
              id && sweptServos.removedIds.includes(id) ? null : id,
            ),
          });
          s = get();
        }

        const allParticipants = [...new Set([
          ...s.combatParticipants,
          ...s.slots.filter((id): id is string => Boolean(id)),
          ...Object.keys(s.combatEnemies),
        ])];

        const order = allParticipants
          .filter((id) => {
            const character = s.characters[id];
            const enemy = s.combatEnemies[id];
            return Boolean(
              (character && character.current.hp > 0) ||
              (enemy && enemy.current.hp > 0)
            );
          })
          .sort((a, b) => {
            const aStats = s.characters[a]
              ? finalStats(s.characters[a])
              : s.combatEnemies[a].stats;

            const bStats = s.characters[b]
              ? finalStats(s.characters[b])
              : s.combatEnemies[b].stats;

            if (bStats.agi !== aStats.agi) {
              return bStats.agi - aStats.agi;
            }

            if (bStats.int !== aStats.int) {
              return bStats.int - aStats.int;
            }

            if (bStats.est !== aStats.est) {
              return bStats.est - aStats.est;
            }

            const aName = (s.characters[a] ?? s.combatEnemies[a]).name;
            const bName = (s.characters[b] ?? s.combatEnemies[b]).name;

            return aName.localeCompare(bName, "pt-BR", {
              sensitivity: "base",
            });
          });

        if (order.length < 2) return;

        const firstId = order[0];

        const combatPositions: Record<string, { x: number; y: number }> = {};

        let playerIndex = 0;
        let enemyIndex = 0;

        for (const id of order) {
          if (s.characters[id]) {
            combatPositions[id] = {
              x: 1,
              y: Math.min(11, 2 + playerIndex * 2),
            };
            playerIndex += 1;
          } else if (s.combatEnemies[id]) {
            combatPositions[id] = {
              x: 14,
              y: Math.min(11, 2 + enemyIndex * 2),
            };
            enemyIndex += 1;
          }
        }

        const passiveState = emptyPassiveState();
        const startNotes: string[] = [];
        const partyChars = order.map((id) => s.characters[id]).filter(Boolean) as import("@/data/types").Character[];
        for (const id of order) {
          const ch = s.characters[id];
          if (!ch) continue;
          const raceNote = raceCombatStart(passiveState, ch);
          {
            const kit = getCharacterKit(ch);
            if (kit?.onCombatStart) {
              const allyIds = order.filter((id) => Boolean(s.characters[id]));
              kit.onCombatStart({
                self: ch,
                allyIds,
                passiveState,
                applyStatus: (effectId, targetId, options) => {
                  // deferred via get after set — use direct push for start
                  get().applyCombatStatusEffect(effectId, targetId, { ...options, sourceId: ch.id });
                },
                log: (text) => startNotes.push(text),
              });
            }
          }
          if (raceNote) startNotes.push(`${ch.name}: ${raceNote}`);
          const bufaoNote = classBufaoCombatStart(passiveState, ch);
          {
            const o = classOraculoCombatStart(passiveState, ch);
            if (o) startNotes.push(ch.name+": "+o);
            const c = classCavaleiroCelesteCombatStart(passiveState, ch);
            if (c) startNotes.push(ch.name+": "+c);
            const e = classEspadachimCombatStart(passiveState, ch);
            if (e) startNotes.push(ch.name+": "+e);
            const m = classMarioneteCombatStart(passiveState, ch, finalStats(ch).hp);
            if (m) startNotes.push(ch.name+": "+m);
            // Xamã: a escolha do espírito é no início da batalha, no
            // painel de combate — avisa no log para não passar batido
            // (sem escolha, nenhum ramo do Pacto fica ativo).
            if (ch.classId === "xama") {
              startNotes.push(`${ch.name}: Pacto dos Espíritos — escolha o espírito no painel de combate (vale até o fim desta batalha, sem troca durante ela)`);
            }
          }
          if (bufaoNote) startNotes.push(`${ch.name}: ${bufaoNote}`);
          if (ch.raceId === "orc") {
            for (const n of raceOrcCombatStart(passiveState, ch, partyChars)) {
              startNotes.push(n);
            }
          }
        }

        set({
          combatActive: true,
          combatParticipants: [...order],
          combatXpParticipants: [...order],
          combatOrder: order,
          combatPositions,
          // Todo mundo começa o combate com o movimento cheio (5 casas).
          combatMovement: Object.fromEntries(
            order.map((id) => [id, MOVE_PER_TURN]),
          ),
          // Ninguém começa voando (o voo é marcado depois, ex.: boss).
          combatAirborne: {},
          combatTurnIndex: 0,
          combatRound: 1,
          combatStatusEffects: [],
          combatPassiveState: passiveState,
          // Nova batalha: a Rita ainda não foi invocada nela.
          ritaBattle: null,
          // Cronomante: retrato inicial (início do 1º turno; sem anterior).
          combatTurnSnapshots: Object.fromEntries(
            order
              .filter((id) => s.characters[id])
              .map((id) => {
                const ch = s.characters[id]!;
                return [id, [{ hp: ch.current.hp, mp: ch.current.mp, est: ch.current.est }]];
              }),
          ),
          attackerId: firstId,
          defenderId: order.length > 1 ? order[1] : null,
          pendingCounter: null,
          combatLog: [
            {
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `Combate iniciado. ${(s.characters[firstId] ?? s.combatEnemies[firstId]).name} começa pela iniciativa.`,
            },
            ...startNotes.map((text) => ({
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text,
            })),
          ],
        });
      },

      setCombatArena: (arenaId) => set({ combatArena: arenaId }),

      setCombatAirborne: (id, airborne) =>
        set({
          combatAirborne: { ...get().combatAirborne, [id]: airborne },
        }),

      setArenaIdentityName: (name) =>
        set({ arenaIdentityName: name ? name.trim() : null }),

      setWarriorStance: (characterId, stance) => {
        const s = get();
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "guerreiro") return;
        const st = {
          ...s.combatPassiveState,
          entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
        };
        classGuerreiroSetStance(st, ch, stance);
        set({
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"),
            at: Date.now(),
            kind: "system" as const,
            text: `${ch.name}: Postura ${stance}`,
          }, ...s.combatLog].slice(0, 80),
        });
      },


      armCavaleiroInvestida: (characterId) => {
        const s = get();
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "cavaleiro" || !s.combatActive) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        classCavaleiroArmInvestida(st, ch);
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": Investida armada (+50% próximo ataque)" }, ...s.combatLog].slice(0, 80),
        });
      },

      // Monge — Meditação (decisão do Jota, 11/12/2026): adiar o turno. Na
      // vez dele o Monge abre mão de atacar para meditar; o ataque acontece
      // no fim da rodada, ainda na mesma rodada, com +20% do ATK (a flag é
      // consumida pelo ataque adiado em nextTurn). Só vale no combate
      // normal, na vez do Monge, vivo e sem efeito incapacitante.
      meditateMonge: (characterId) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "monge" || ch.current.hp <= 0) return;
        if (s.attackerId !== characterId) return;
        const blocked = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === characterId && effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id),
        );
        if (blocked) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        classMongeArmMeditacao(st, ch, s.defenderId);
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} medita — turno adiado: ataca no fim da rodada (+20% do ATK).` }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
      },

      // Oráculo — Presságio (padrão aprovado pelo Jota, 12/12/2026):
      // prever é a AÇÃO DO TURNO. Na vez dele, o Oráculo escolhe 1
      // inimigo (o defensor selecionado no painel — personagem em
      // duelo PvP ou inimigo do PvE; o motor não tem times, então
      // qualquer outro participante vivo pode ser o previsto) e o
      // tipo da próxima ação dele: ataque, movimento ou skill.
      // Prever gasta o turno (nextTurn, mesmo padrão do Meditar) —
      // se o próximo da ordem for o inimigo previsto, a ação dele
      // (o ataque automático do PvE) já resolve a previsão. Só vale
      // no combate normal, na vez do Oráculo, vivo e sem efeito
      // incapacitante. Prever de novo substitui a previsão pendente.
      predictOraculo: (characterId, targetId, kind) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "oraculo" || ch.current.hp <= 0) return;
        if (s.attackerId !== characterId) return;
        if (s.combatOrder.length > 0 && s.combatOrder[s.combatTurnIndex] !== characterId) return;
        if (!s.combatParticipants.includes(targetId) || targetId === characterId) return;
        const target = s.characters[targetId] ?? s.combatEnemies[targetId];
        if (!target || target.current.hp <= 0) return;
        const blocked = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === characterId && effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id),
        );
        if (blocked) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classOraculoPredict(st, ch, targetId, kind);
        if (!r.armed) return;
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} prevê a próxima ação de ${target.name}: ${r.note}. Prever gastou a ação do turno.` }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
      },

      // Armadilheiro — Armadilha Mortal (padrão aprovado pelo Jota,
      // 12/12/2026): preparar é a AÇÃO DO TURNO. Na vez dele, o
      // Armadilheiro escolhe uma casa do grid (clique no grid do
      // painel, sem tela nova) e a armadilha fica escondida nela —
      // jogadores não veem a casa (nem o log diz onde foi; só a
      // contagem), o mestre vê as casas no painel. Máx. 3 ativas;
      // preparar na casa de uma armadilha própria ou com 3 ativas
      // não gasta o turno. Só combate normal, vivo e sem efeito
      // incapacitante (mesmo padrão do prever do Oráculo).
      prepareArmadilha: (characterId, x, y) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "armadilheiro" || ch.current.hp <= 0) return;
        if (s.attackerId !== characterId) return;
        if (s.combatOrder.length > 0 && s.combatOrder[s.combatTurnIndex] !== characterId) return;
        const blocked = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === characterId && effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id),
        );
        if (blocked) return;
        const pos = clampArenaPos(x, y);
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classArmadilheiroPrepare(st, ch, pos.x, pos.y);
        if (!r.ok) {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} não preparou a armadilha: ${r.note ?? "não foi possível"}.` }, ...s.combatLog].slice(0, 80),
          });
          return;
        }
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} prepara uma armadilha escondida (${r.count}/3). Preparar gastou a ação do turno.` }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
      },

      // Armadilheiro: o tipo é escolhido NA ATIVAÇÃO, pelo MESTRE DA
      // MESA (padrão aprovado) — a armadilha disparada fica pendente
      // e só role === "mestre" resolve (mesma trava da Rita e do
      // rank de fera/marionete; os botões também só aparecem para o
      // mestre). Explosiva: 25% do ATK fotografado no disparo, dano
      // direto (personagem via applyDamage, inimigo direto no HP —
      // padrão da colisão do Cavaleiro). Imobilizadora: −4 AGI por
      // 2 turnos via Lentidão com 2 stacks (−2 AGI/stack na conta de
      // atributos; a Dança da Morte do Dançarino bloqueia, como
      // qualquer efeito que reduz AGI). Serrilha: Sangramento por
      // 2 turnos (efeito padrão). Vítima já caída: consome sem efeito.
      resolveArmadilha: (pendingId, tipo) => {
        const s = get();
        if (s.role !== "mestre") return;
        if (!s.combatActive || s.combatMode !== "normal") return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classArmadilheiroResolve(st, pendingId, tipo);
        if (!r.ok || !r.victimId || !r.tipo) return;
        const ownerName = s.characters[r.ownerId ?? ""]?.name ?? "Armadilheiro";
        const victim = s.characters[r.victimId] ?? s.combatEnemies[r.victimId];
        set({ combatPassiveState: st });
        if (!victim || victim.current.hp <= 0) {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `Armadilha Mortal de ${ownerName}: ${r.label} — a vítima já caiu, sem efeito.` }, ...get().combatLog].slice(0, 80),
          });
          return;
        }
        let detail = "";
        if (r.tipo === "explosiva") {
          const amt = r.damage ?? 0;
          const victimCh = get().characters[r.victimId];
          if (victimCh) {
            const applied = applyDamage(victimCh, amt, { paradoxo: ritaParadoxoOpts(get()) });
            get().patchCharacter(r.victimId, { current: applied.ch.current });
          } else {
            const victimEn = get().combatEnemies[r.victimId];
            if (victimEn) {
              set({
                combatEnemies: {
                  ...get().combatEnemies,
                  [r.victimId]: { ...victimEn, current: { ...victimEn.current, hp: Math.max(0, victimEn.current.hp - amt) } },
                },
              });
            }
          }
          detail = `${victim.name} sofre ${amt} de dano (25% do ATK de ${ownerName})`;
        } else if (r.tipo === "imobilizadora") {
          const applied = get().applyCombatStatusEffect("slow", r.victimId, { stacks: 2, duration: 2, sourceId: r.ownerId });
          detail = applied
            ? `${victim.name} fica com −4 AGI por 2 turnos`
            : `${victim.name} resistiu ao −4 AGI`;
        } else {
          const applied = get().applyCombatStatusEffect("bleeding", r.victimId, { duration: 2, sourceId: r.ownerId });
          detail = applied
            ? `${victim.name} fica com Sangramento por 2 turnos`
            : `${victim.name} resistiu ao Sangramento`;
        }
        set({
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `Armadilha Mortal de ${ownerName} (${r.label}): ${detail}.` }, ...get().combatLog].slice(0, 80),
        });
      },

      // Necromante — Servos da Morte (padrão aprovado pelo Jota,
      // 12/12/2026): reviver é a AÇÃO DO TURNO do Necromante (mesmo
      // padrão do prever do Oráculo e do preparar do Armadilheiro).
      // Com 3 Almas (consome 3) ele revive 1 inimigo derrotado como
      // Servo com 50% dos atributos dele, máx. 3 Servos ativos. O
      // Servo é um personagem NPC novo (o original continua derrotado
      // e o cadáver é consumido — não revive de novo), entra na arena
      // ao lado do Necromante e na ordem logo depois dele: o próximo
      // turno é o do Servo, controlado por quem controla o
      // Necromante na mesa (ataque básico e movimento pelo painel,
      // como a Rita; sem skills do original). Quem clica é quem
      // controla o Necromante — jogador ou mestre operando o painel —
      // e NÃO é concessão do mestre (diferente da fera/marionete e da
      // Rita): nasce da passiva do jogador e custa as Almas dele.
      // Alvo: cadáver registrado no golpe final — inimigo do PvE
      // (combatEnemies) ou personagem caído (rival no PvP; o motor
      // não tem times, então quem clica decide se o personagem caído
      // era inimigo, aqui, ou aliado, no reviveNecromanteAlly).
      // Servo derrotado de novo some e libera a vaga (bloco de abate
      // do rollCombat); fim do combate limpa os Servos.
      reviveNecromanteServo: (characterId, targetId) => {
        const s = get();
        const ch = necromanteTurnGuard(s, characterId);
        if (!ch || targetId === characterId) return false;
        if (s.combatParticipants.includes(targetId)) return false;
        const fail = (text: string) => {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
          });
          return false;
        };
        const corpse = classNecromanteCorpses(s.combatPassiveState).find((c) => c.id === targetId);
        const sourceEnemy = s.combatEnemies[targetId];
        const sourceChar = s.characters[targetId];
        const source = sourceEnemy ?? sourceChar;
        if (!corpse || !source || source.current.hp > 0) {
          return fail(`${ch.name} não reviveu o Servo: esse cadáver não está disponível.`);
        }
        if (sourceChar?.classId === SERVO_CLASS_ID) {
          return fail(`${ch.name} não reviveu o Servo: um Servo caído se desfaz, não volta.`);
        }
        const myServos = classNecromanteServos(s.combatPassiveState, characterId);
        if (myServos.length >= NECROMANTE_MAX_SERVOS) {
          return fail(`${ch.name} já tem ${NECROMANTE_MAX_SERVOS} Servos — um precisa cair para reviver outro.`);
        }
        const almas = classNecromanteAlmas(s.combatPassiveState, characterId);
        if (almas < NECROMANTE_SERVO_ALMA_COST) {
          return fail(`${ch.name} precisa de ${NECROMANTE_SERVO_ALMA_COST} Almas para reviver um Servo (tem ${almas}).`);
        }
        const sourceStats = sourceEnemy ? sourceEnemy.stats : finalStats(sourceChar!);
        const servoStats = classNecromanteServoStats(sourceStats);
        const base = createCharacter({
          name: `Servo de ${source.name}`,
          gender: sourceChar?.gender ?? "masculino",
          raceId: SERVO_CLASS_ID,
          classId: SERVO_CLASS_ID,
          affinityId: sourceChar?.affinityId ?? "trevas",
          image: source.image,
        });
        const servo: Character = {
          ...base,
          level: source.level,
          allocated: { ...servoStats },
          current: { hp: servoStats.hp, mp: servoStats.mp, est: servoStats.est, san: servoStats.san },
          skills: [],
          personalPassive: {
            name: "Servo da Morte",
            description: `Servo de ${ch.name}: ${source.name} revivido com 50% dos atributos. Age logo depois do Necromante, controlado por ele. Some ao ser derrotado ou no fim do combate.`,
            stacks: 0,
          },
        };
        const st = clonePassiveState(s);
        const spend = classNecromanteSpendAlmas(st, ch, NECROMANTE_SERVO_ALMA_COST);
        if (!spend.ok) return fail(`${ch.name} não reviveu o Servo: ${spend.note ?? "Almas insuficientes"}.`);
        classNecromanteConsumeCorpse(st, targetId);
        classNecromanteRegisterServo(st, ch, servo.id, targetId, source.name);
        const combatOrder = orderAfterNecromante(
          s.combatOrder, characterId, servo.id, myServos.map((sv) => sv.servoId),
        );
        set({
          characters: { ...s.characters, [servo.id]: servo },
          npcs: { ...s.npcs, [servo.id]: servo },
          combatNpcIds: [...new Set([...s.combatNpcIds, servo.id])],
          combatParticipants: [...s.combatParticipants, servo.id],
          combatOrder,
          combatTurnIndex: combatOrder.indexOf(characterId),
          combatPositions: { ...s.combatPositions, [servo.id]: freeCellNear(s.combatPositions, characterId) },
          combatMovement: { ...s.combatMovement, [servo.id]: MOVE_PER_TURN },
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"), at: Date.now(), kind: "passive" as const,
            text: `${ch.name} consome ${NECROMANTE_SERVO_ALMA_COST} Almas (${spend.almas}/15) e revive ${source.name} como Servo com 50% dos atributos (${myServos.length + 1}/${NECROMANTE_MAX_SERVOS} Servos) — ele age logo depois do Necromante. Reviver gastou a ação do turno.`,
          }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
        return true;
      },

      // Necromante: com 15 Almas (consome as 15 — leitura documentada:
      // "ao alcançar 15 Almas" + custo do Servo de 3 por uso; sem
      // consumir, reviveria aliado todo turno) revive 1 aliado
      // derrotado com 10 HP. Também é a ação do turno; o aliado volta
      // na ordem logo depois do Necromante (MP/EST/SAN como estavam
      // ao cair) e o cadáver é consumido.
      reviveNecromanteAlly: (characterId, targetId) => {
        const s = get();
        const ch = necromanteTurnGuard(s, characterId);
        if (!ch || targetId === characterId) return false;
        if (s.combatParticipants.includes(targetId)) return false;
        const fail = (text: string) => {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
          });
          return false;
        };
        const corpse = classNecromanteCorpses(s.combatPassiveState).find((c) => c.id === targetId);
        const ally = s.characters[targetId];
        if (!corpse || corpse.kind !== "character" || !ally || ally.current.hp > 0) {
          return fail(`${ch.name} não reviveu o aliado: esse cadáver não está disponível.`);
        }
        if (ally.classId === SERVO_CLASS_ID) {
          return fail(`${ch.name} não reviveu o aliado: Servo caído se desfaz, não volta como aliado.`);
        }
        const almas = classNecromanteAlmas(s.combatPassiveState, characterId);
        if (almas < NECROMANTE_ALLY_ALMA_COST) {
          return fail(`${ch.name} precisa de ${NECROMANTE_ALLY_ALMA_COST} Almas para reviver um aliado (tem ${almas}).`);
        }
        const st = clonePassiveState(s);
        const spend = classNecromanteSpendAlmas(st, ch, NECROMANTE_ALLY_ALMA_COST);
        if (!spend.ok) return fail(`${ch.name} não reviveu o aliado: ${spend.note ?? "Almas insuficientes"}.`);
        classNecromanteConsumeCorpse(st, targetId);
        const hp = Math.min(NECROMANTE_ALLY_REVIVE_HP, finalStats(ally).hp);
        const revived: Character = { ...ally, current: { ...ally.current, hp } };
        const myServos = classNecromanteServos(st, characterId);
        const combatOrder = orderAfterNecromante(
          s.combatOrder, characterId, targetId, myServos.map((sv) => sv.servoId),
        );
        set({
          characters: { ...s.characters, [targetId]: revived },
          combatParticipants: [...s.combatParticipants, targetId],
          combatOrder,
          combatTurnIndex: combatOrder.indexOf(characterId),
          combatPositions: { ...s.combatPositions, [targetId]: freeCellNear(s.combatPositions, characterId) },
          combatMovement: { ...s.combatMovement, [targetId]: MOVE_PER_TURN },
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"), at: Date.now(), kind: "passive" as const,
            text: `${ch.name} consome ${NECROMANTE_ALLY_ALMA_COST} Almas (${spend.almas}/15) e revive ${ally.name} com ${hp} HP — ele age logo depois do Necromante. Reviver gastou a ação do turno.`,
          }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
        return true;
      },

      // Invocador — Vínculo de Invocação + ALEISTER (padrão aprovado
      // pelo Jota, 12/12/2026; custo/lista/limite decididos na
      // implementação e documentados em invocador.md): invocar é a
      // AÇÃO DO TURNO do Invocador e custa 10 MP (inclusive o
      // ALEISTER). A criatura entra na arena como personagem aliado
      // (padrão do Servo do Necromante: NPC temporário, atributos no
      // `allocated`, sem skills/passiva própria, ataque básico e
      // movimento pelo painel), na ordem logo depois do Invocador —
      // o próximo turno é o dela, controlada por quem controla o
      // Invocador. Máx. 1 invocação ativa por Invocador: invocar
      // outra substitui a atual (ela se desfaz, sem reembolso), o
      // que permite alternar criaturas para juntar stacks. Criatura
      // diferente da anterior = +1 stack (a primeira conta); repetir
      // a mesma não dá stack. Com 5 stacks e nível 20, creatureId
      // "aleister" invoca o ALEISTER com o dobro dos atributos
      // básicos atuais do Invocador (HP/MP/EST/SAN a 100%),
      // consumindo os 5 stacks. Quem clica é quem controla o
      // Invocador — jogador ou mestre operando o painel — e NÃO é
      // concessão do mestre (diferente da fera/marionete e da Rita):
      // nasce da passiva do jogador e custa o MP dele. Falha (MP
      // insuficiente, criatura inválida, ALEISTER travado) não gasta
      // turno, MP nem stacks. Invocação derrotada some (bloco de
      // abate do rollCombat); fim do combate limpa as invocações.
      summonInvocadorCreature: (characterId, creatureId) => {
        const s = get();
        const ch = classTurnGuard(s, characterId, "invocador");
        if (!ch) return false;
        const fail = (text: string) => {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
          });
          return false;
        };
        const isAleister = creatureId === INVOCADOR_ALEISTER_ID;
        const creature = isAleister ? null : classInvocadorCreature(creatureId);
        if (!isAleister && !creature) {
          return fail(`${ch.name} não invocou: criatura desconhecida.`);
        }
        if (isAleister && !classInvocadorCanAleister(s.combatPassiveState, ch)) {
          const stacks = classInvocadorStacks(s.combatPassiveState, characterId);
          return fail(stacks < INVOCADOR_MAX_STACKS
            ? `${ch.name} não invocou o ALEISTER: exige ${INVOCADOR_MAX_STACKS} stacks (tem ${stacks}).`
            : `${ch.name} não invocou o ALEISTER: exige nível ${INVOCADOR_ALEISTER_LEVEL} (está no nível ${ch.level}, com ${stacks} stacks).`);
        }
        if (ch.current.mp < INVOCADOR_SUMMON_MP_COST) {
          return fail(`${ch.name} precisa de ${INVOCADOR_SUMMON_MP_COST} MP para invocar (tem ${ch.current.mp}).`);
        }
        const ownerStats = finalStats(ch);
        const summonStats = isAleister
          ? classInvocadorAleisterStats(ownerStats)
          : classInvocadorCreatureStats(ownerStats, creatureId)!;
        const creatureName = isAleister ? "ALEISTER" : creature!.name;
        const base = createCharacter({
          name: creatureName,
          gender: ch.gender,
          raceId: SUMMON_CLASS_ID,
          classId: SUMMON_CLASS_ID,
          affinityId: ch.affinityId,
        });
        const summon: Character = {
          ...base,
          level: ch.level,
          allocated: { ...summonStats },
          current: { hp: summonStats.hp, mp: summonStats.mp, est: summonStats.est, san: summonStats.san },
          skills: [],
          personalPassive: {
            name: isAleister ? "ALEISTER, AQUELE QUE INVOKA" : "Vínculo de Invocação",
            description: isAleister
              ? `Invocação especial de ${ch.name}: dobro dos atributos básicos atuais dele. Age logo depois do Invocador, controlado por ele. Some ao ser derrotado, substituído ou no fim do combate.`
              : `${creatureName} invocado por ${ch.name} (${creature!.detail}; atributos derivados dos do Invocador). Age logo depois do Invocador, controlado por ele. Some ao ser derrotado, substituído ou no fim do combate.`,
            stacks: 0,
          },
        };
        const st = clonePassiveState(s);
        // Stacks: criatura comum diferente da anterior = +1; ALEISTER
        // consome os 5 (a "anterior" passa a ser ele).
        const stackNote = isAleister
          ? classInvocadorConsumeAleister(st, ch).note
          : classInvocadorOnSummon(st, ch, creatureId).note;
        // Limite de 1 ativa: a invocação anterior deste Invocador se
        // desfaz (sai de personagens/NPCs/participantes/ordem/grid).
        const replaced = classInvocadorSummons(st, characterId);
        const replacedIds = replaced.map((r) => r.summonId);
        for (const r of replaced) classInvocadorRemoveSummon(st, r.summonId);
        classInvocadorRegisterSummon(st, ch, summon.id, creatureId, creatureName);
        const characters = { ...s.characters };
        const npcs = { ...s.npcs };
        for (const id of replacedIds) {
          delete characters[id];
          delete npcs[id];
        }
        characters[characterId] = {
          ...ch,
          current: { ...ch.current, mp: ch.current.mp - INVOCADOR_SUMMON_MP_COST },
        };
        characters[summon.id] = summon;
        npcs[summon.id] = summon;
        const combatPositions = { ...s.combatPositions };
        const combatMovement = { ...s.combatMovement };
        for (const id of replacedIds) {
          delete combatPositions[id];
          delete combatMovement[id];
        }
        combatPositions[summon.id] = freeCellNear(combatPositions, characterId);
        combatMovement[summon.id] = MOVE_PER_TURN;
        const combatOrder = orderAfterNecromante(
          s.combatOrder.filter((id) => !replacedIds.includes(id)),
          characterId, summon.id, [],
        );
        set({
          characters,
          npcs,
          combatNpcIds: [...new Set([
            ...s.combatNpcIds.filter((id) => !replacedIds.includes(id)),
            summon.id,
          ])],
          combatParticipants: [
            ...s.combatParticipants.filter((id) => !replacedIds.includes(id)),
            summon.id,
          ],
          combatXpParticipants: s.combatXpParticipants.filter((id) => !replacedIds.includes(id)),
          combatOrder,
          combatTurnIndex: combatOrder.indexOf(characterId),
          combatPositions,
          combatMovement,
          combatStatusEffects: s.combatStatusEffects.filter(
            (effect) => !replacedIds.includes(effect.targetId),
          ),
          defenderId: s.defenderId && replacedIds.includes(s.defenderId) ? null : s.defenderId,
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"), at: Date.now(), kind: "passive" as const,
            text: isAleister
              ? `${ch.name} gasta ${INVOCADOR_SUMMON_MP_COST} MP e invoca ALEISTER, AQUELE QUE INVOKA — dobro dos atributos básicos dele (${stackNote})${replaced.length ? `; ${replaced[0].creatureName} se desfez (substituído)` : ""}. Ele age logo depois do Invocador. Invocar gastou a ação do turno.`
              : `${ch.name} gasta ${INVOCADOR_SUMMON_MP_COST} MP e invoca ${creatureName} (${creature!.detail}) — ${stackNote}${replaced.length ? `; ${replaced[0].creatureName} se desfez (substituído)` : ""}. A criatura age logo depois do Invocador. Invocar gastou a ação do turno.`,
          }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
        return true;
      },

      // Cavaleiro Celeste — Descida Celestial (decisão do Jota,
      // 11/12/2026): a Descida NÃO conta como ação. 1x por turno,
      // enquanto aéreo, na vez dele: ataque físico com +30% de dano
      // contra o defensor selecionado e pousa no chão logo depois
      // (perde o +2 AGI aéreo e o −30% corpo a corpo), sem gastar a
      // ação do turno — o ponteiro de turno não anda e ele ainda age
      // normalmente depois. Acerto consome nos resolvers; erro também
      // pousa e gasta a Descida do turno (ele mergulhou). A flag de
      // 1x por turno reseta no início do turno dele (nextTurn). Sem
      // re-ascensão prevista: pousou, fica no chão.
      descidaCelestial: (characterId) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "cavaleiro-celeste" || ch.current.hp <= 0) return;
        if (s.attackerId !== characterId) return;
        if (s.combatOrder.length > 0 && s.combatOrder[s.combatTurnIndex] !== characterId) return;
        const def = s.defenderId
          ? (s.characters[s.defenderId] ?? s.combatEnemies[s.defenderId] ?? null)
          : null;
        if (!def || def.id === characterId || def.current.hp <= 0) return;
        const blocked = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === characterId && effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id),
        );
        if (blocked) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        if (!classCavaleiroCelesteArmDescida(st, ch)) {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} não pode usar a Descida Celestial agora (precisa estar no ar e ainda não ter descido neste turno).` }, ...s.combatLog].slice(0, 80),
          });
          return;
        }
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name} usa a Descida Celestial contra ${def.name} (+30% de dano, ação livre — não gasta a ação do turno).` }, ...s.combatLog].slice(0, 80),
        });
        get().rollCombat("physical");
        const after = get();
        if (!after.combatActive) return;
        // Erro (ou alvo que evitou): a flag continua armada — pousa e
        // gasta a Descida do turno mesmo assim.
        const st2 = { ...after.combatPassiveState, entries: after.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const landedOnMiss = classCavaleiroCelesteLandDescida(st2, ch);
        set({
          combatPassiveState: landedOnMiss ? st2 : after.combatPassiveState,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: landedOnMiss
            ? `${ch.name} pousa no chão após a Descida (perde o +2 AGI aéreo e o −30% corpo a corpo).`
            : `${ch.name} está no chão após a Descida (perde o +2 AGI aéreo e o −30% corpo a corpo).` }, ...after.combatLog].slice(0, 80),
        });
      },

      chooseXamaSpirit: (characterId, spirit) => {
        const s = get();
        const ch = s.characters[characterId];
        // Só no combate normal, com o Xamã participando da batalha.
        // A escolha vive no estado de combate (não na ficha): nasce
        // vazia a cada startCombat e some no fim do combate
        // (endCombat/vitória/derrota), então a próxima batalha pede
        // escolha nova. Já escolhido nesta batalha = travado, sem
        // troca no meio da luta (o corpo recusa a segunda escolha).
        if (!ch || ch.classId !== "xama") return false;
        if (!s.combatActive || s.combatMode !== "normal") return false;
        if (!s.combatParticipants.includes(characterId)) return false;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classXamaChooseSpirit(st, ch, spirit);
        if (!r.ok) return false;
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${ch.name}: ${r.note}` }, ...s.combatLog].slice(0, 80),
        });
        return true;
      },

      setGladiadorAdversary: (characterId, targetId) => {
        const s = get();
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "gladiador" || !s.combatActive) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        classGladiadorSetAdversary(st, ch, targetId);
        const tname = (s.characters[targetId]||s.combatEnemies[targetId])?.name || targetId;
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": Adversário = "+tname }, ...s.combatLog].slice(0, 80),
        });
      },

      // Escondido de combate + detecção (Caçador 11/12/2026, Batedor
      // 12/12/2026). Quem marca é o mestre (ainda não há skill/estado
      // de furtividade que esconda ninguém — fica para depois).
      // Esconder NÃO vai para o log compartilhado: revelaria aos
      // aliados o que o Rastro mostra só ao Caçador. A revelação do
      // Batedor VAI para o log (é para os aliados verem). O mestre vê
      // o selo ESCONDIDO no token; o Caçador vê com selo RASTRO a
      // ≤50% de HP (só ele); revelado pelo Batedor aparece para todos
      // os jogadores com selo REVELADO por 2 turnos.
      setCombatHidden: (targetId, hidden) => {
        const s = get();
        if (!s.combatActive) return;
        if (!s.characters[targetId] && !s.combatEnemies[targetId]) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        combatSetHidden(st, targetId, hidden);
        const scanned = scanHiddenDetection(st, s.characters, s.combatEnemies, s.combatParticipants, s.combatPositions);
        set({
          combatPassiveState: scanned?.passiveState ?? st,
          ...(scanned && scanned.reveals.length
            ? {
                combatLog: [
                  ...scanned.reveals.map((r) => ({
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "passive" as const,
                    text: `👁️ Olhos do Predador: ${r.batedorName} detectou ${r.targetName} escondido — posição revelada aos aliados por 2 turnos (+20% de dano contra ele)`,
                  })),
                  ...s.combatLog,
                ].slice(0, 80),
              }
            : {}),
        });
      },

      refreshHiddenDetection: () => {
        const s = get();
        if (!s.combatActive) return;
        const scanned = scanHiddenDetection(s.combatPassiveState, s.characters, s.combatEnemies, s.combatParticipants, s.combatPositions);
        if (!scanned) return;
        set({
          combatPassiveState: scanned.passiveState,
          ...(scanned.reveals.length
            ? {
                combatLog: [
                  ...scanned.reveals.map((r) => ({
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "passive" as const,
                    text: `👁️ Olhos do Predador: ${r.batedorName} detectou ${r.targetName} escondido — posição revelada aos aliados por 2 turnos (+20% de dano contra ele)`,
                  })),
                  ...get().combatLog,
                ].slice(0, 80),
              }
            : {}),
        });
      },

      refreshCacadorRastro: () => {
        get().refreshHiddenDetection();
      },

      // Artífice — Mestre das Criações (padrão aprovado pelo Jota,
      // 12/12/2026; custo/coexistência/ordem decididos na
      // implementação e documentados em artifice.md): criar projeto
      // é a AÇÃO DO TURNO do Artífice e custa 10 MP (inclusive a
      // Engenhoca Viva, mesmo custo do Invocador). Cada projeto
      // entra na arena como entidade própria (padrão do Servo/
      // invocação: NPC temporário, atributos no `allocated`, sem
      // skills/passiva própria, ataque básico e movimento pelo
      // painel), na ordem logo depois do Artífice e dos projetos
      // dele já colados ali — o próximo turno é o do projeto,
      // controlado por quem controla o Artífice. Frações dos
      // atributos atuais dele: Projeto 1 = 1/3 (básicos, HP e MP),
      // Projeto 2 = 2/3, Projeto 3 = 100% básicos e 90% HP/MP;
      // completando os 3, a Engenhoca Viva (tier 4) = 175% básicos
      // e 100% HP/MP. Os bônus fixos antigos ao próprio Artífice
      // saíram. Os projetos COEXISTEM (máx. 1 de cada tier; a
      // Engenhoca SOMA como 4ª entidade, não substitui), a ordem
      // 1→2→3→Engenhoca é obrigatória e "completado" não se perde
      // ao destruir — projeto destruído some e pode ser refeito
      // (nova ação + 10 MP). Quem clica é quem controla o Artífice
      // — jogador ou mestre operando o painel — e NÃO é concessão
      // do mestre: nasce da passiva do jogador e custa o MP dele.
      // Falha (tier inválido, fora de ordem, já em campo, MP
      // insuficiente) não gasta turno nem MP. Projeto destruído
      // some (bloco de abate do rollCombat); fim do combate limpa
      // os projetos.
      createArtificeProject: (characterId, tier) => {
        const s = get();
        const ch = classTurnGuard(s, characterId, "artifice");
        if (!ch) return false;
        const fail = (text: string) => {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
          });
          return false;
        };
        const project = classArtificeProject(tier);
        if (!project) {
          return fail(`${ch.name} não criou projeto: projeto desconhecido.`);
        }
        const can = classArtificeCanCreate(s.combatPassiveState, ch, tier);
        if (!can.ok) {
          return fail(`${ch.name} não criou o ${project.name}: ${can.reason}.`);
        }
        if (ch.current.mp < ARTIFICE_PROJECT_MP_COST) {
          return fail(`${ch.name} precisa de ${ARTIFICE_PROJECT_MP_COST} MP para criar o ${project.name} (tem ${ch.current.mp}).`);
        }
        const ownerStats = finalStats(ch);
        const projectStats = classArtificeProjectStats(ownerStats, tier)!;
        const projectName = tier === 4 ? "Engenhoca Viva" : `Projeto ${tier} de ${ch.name}`;
        const base = createCharacter({
          name: projectName,
          gender: ch.gender,
          raceId: PROJECT_CLASS_ID,
          classId: PROJECT_CLASS_ID,
          affinityId: ch.affinityId,
        });
        const entity: Character = {
          ...base,
          level: ch.level,
          allocated: { ...projectStats },
          current: { hp: projectStats.hp, mp: projectStats.mp, est: projectStats.est, san: projectStats.san },
          skills: [],
          personalPassive: {
            name: "Mestre das Criações",
            description: `${project.name} de ${ch.name} (${project.detail} dele). Age logo depois do Artífice, controlado por ele. Some ao ser destruído ou no fim do combate; destruído, pode ser refeito.`,
            stacks: 0,
          },
        };
        const st = clonePassiveState(s);
        const myProjects = classArtificeProjects(st, characterId);
        classArtificeRegisterProject(st, ch, entity.id, tier, projectName);
        const marked = classArtificeMarkCompleted(st, ch, tier);
        const characters = { ...s.characters };
        characters[characterId] = {
          ...ch,
          current: { ...ch.current, mp: ch.current.mp - ARTIFICE_PROJECT_MP_COST },
        };
        characters[entity.id] = entity;
        const combatOrder = orderAfterNecromante(
          s.combatOrder, characterId, entity.id,
          myProjects.map((pr) => pr.projectId),
        );
        set({
          characters,
          npcs: { ...s.npcs, [entity.id]: entity },
          combatNpcIds: [...new Set([...s.combatNpcIds, entity.id])],
          combatParticipants: [...s.combatParticipants, entity.id],
          combatOrder,
          combatTurnIndex: combatOrder.indexOf(characterId),
          combatPositions: {
            ...s.combatPositions,
            [entity.id]: freeCellNear(s.combatPositions, characterId),
          },
          combatMovement: { ...s.combatMovement, [entity.id]: MOVE_PER_TURN },
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"), at: Date.now(), kind: "passive" as const,
            text: `${ch.name} gasta ${ARTIFICE_PROJECT_MP_COST} MP e cria o ${projectName} (${project.detail})${marked.note ? ` — ${marked.note}` : ""}. Ele age logo depois do Artífice. Criar gastou a ação do turno.`,
          }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
        return true;
      },

      // Duelista — Domínio do Duelo, Clone (padrão aprovado pelo
      // Jota, 12/12/2026; custo/limites decididos na implementação e
      // documentados em duelista.md): criar o Clone é a AÇÃO DO
      // TURNO e custa 10 EST (a classe usa EST nas habilidades).
      // Entidade padrão Servo/invocação/projeto: NPC temporário com
      // 50% de todos os atributos atuais do Duelista (para baixo,
      // HP mín. 1; ATK MGC 0, como o Original), sem skills/passiva
      // própria (ataque básico + movimento pelo painel, sem o +25%
      // do Domínio), na ordem logo depois dele — o próximo turno é
      // o do Clone, controlado por quem controla o Duelista. Quem
      // clica é quem controla o Duelista — jogador ou mestre
      // operando o painel — e NÃO é concessão do mestre: nasce da
      // passiva e custa o EST dele. Máx. 1 Clone em campo; dentro
      // do Domínio ele entra no Domínio (lado do Duelista) e vale
      // 1 Clone por ativação — criado antes de abrir, entra junto
      // e conta como o daquela ativação; se cair dentro, não cria
      // outro até o Domínio fechar (fora, Clone caído pode ser
      // refeito). Se Original ou Clone cair, o sobrevivente vira o
      // Original (bloco de abate do rollCombat). Falha (Clone já em
      // campo, já usado nesta ativação, EST insuficiente) não gasta
      // turno nem EST. Fim do combate limpa o Clone.
      createDuelistaClone: (characterId) => {
        const s = get();
        const ch = classTurnGuard(s, characterId, "duelista");
        if (!ch) return false;
        const fail = (text: string) => {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
          });
          return false;
        };
        const can = classDuelistaCanCreateClone(s.combatPassiveState, ch);
        if (!can.ok) {
          return fail(`${ch.name} não criou o Clone: ${can.reason}.`);
        }
        if (ch.current.est < DUELISTA_CLONE_EST_COST) {
          return fail(`${ch.name} precisa de ${DUELISTA_CLONE_EST_COST} EST para criar o Clone (tem ${ch.current.est}).`);
        }
        const cloneStats = classDuelistaCloneStats(finalStats(ch));
        const cloneName = `Clone de ${ch.name}`;
        const base = createCharacter({
          name: cloneName,
          gender: ch.gender,
          raceId: CLONE_CLASS_ID,
          classId: CLONE_CLASS_ID,
          affinityId: ch.affinityId,
        });
        const entity: Character = {
          ...base,
          level: ch.level,
          allocated: { ...cloneStats },
          current: { hp: cloneStats.hp, mp: cloneStats.mp, est: cloneStats.est, san: cloneStats.san },
          skills: [],
          personalPassive: {
            name: "Domínio do Duelo",
            description: `Clone de ${ch.name} com 50% dos atributos dele. Age logo depois do Duelista, controlado por ele. Se Original ou Clone cair, o sobrevivente vira o Original com atributos normais. Some ao cair ou no fim do combate.`,
            stacks: 0,
          },
        };
        const st = clonePassiveState(s);
        classDuelistaRegisterClone(st, ch, entity.id);
        const domain = classDuelistaDomain(st, characterId);
        const characters = { ...s.characters };
        characters[characterId] = {
          ...ch,
          current: { ...ch.current, est: ch.current.est - DUELISTA_CLONE_EST_COST },
        };
        characters[entity.id] = entity;
        const combatOrder = orderAfterNecromante(s.combatOrder, characterId, entity.id, []);
        set({
          characters,
          npcs: { ...s.npcs, [entity.id]: entity },
          combatNpcIds: [...new Set([...s.combatNpcIds, entity.id])],
          combatParticipants: [...s.combatParticipants, entity.id],
          combatOrder,
          combatTurnIndex: combatOrder.indexOf(characterId),
          combatPositions: {
            ...s.combatPositions,
            [entity.id]: freeCellNear(s.combatPositions, characterId),
          },
          combatMovement: { ...s.combatMovement, [entity.id]: MOVE_PER_TURN },
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"), at: Date.now(), kind: "passive" as const,
            text: `${ch.name} gasta ${DUELISTA_CLONE_EST_COST} EST e cria o ${cloneName} (50% dos atributos)${domain ? " dentro do Domínio do Duelo" : ""}. Ele age logo depois do Duelista. Criar gastou a ação do turno.`,
          }, ...s.combatLog].slice(0, 80),
        });
        get().nextTurn();
        return true;
      },

      tryCronomanteRewind: (characterId, targetId) => {
        const s = get();
        const ch = s.characters[characterId];
        const target = s.characters[targetId];
        if (!ch || ch.classId !== "cronomante" || !target || !s.combatActive) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const maxHp = finalStats(target).hp;
        const ratio = maxHp > 0 ? target.current.hp / maxHp : 1;
        const r = classCronomanteTryRewind(st, ch, ratio);
        if (!r.ok) {
          set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": Retrocesso indisponível" }, ...s.combatLog].slice(0, 80) });
          return;
        }
        // Retrocesso: restaura HP/MP/EST do início do turno anterior, quando
        // houver retrato; no 1º turno (sem retrato anterior), mantém a cura
        // de 40% do HP máximo.
        const snapshots = s.combatTurnSnapshots[targetId] ?? [];
        const portrait = snapshots.length >= 2 ? snapshots[0] : null;
        if (portrait) {
          const maxMp = finalStats(target).mp;
          const maxEst = finalStats(target).est;
          get().patchCharacter(targetId, {
            current: {
              ...target.current,
              hp: Math.min(maxHp, portrait.hp),
              mp: Math.min(maxMp, portrait.mp),
              est: Math.min(maxEst, portrait.est),
            },
          });
          set({
            combatPassiveState: st,
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: ch.name+": "+(r.note||"Retrocesso")+" em "+target.name+" (HP/MP/EST do início do turno anterior)" }, ...s.combatLog].slice(0, 80),
          });
          return;
        }
        const heal = Math.floor(maxHp * 0.4);
        get().patchCharacter(targetId, { current: { ...target.current, hp: Math.min(maxHp, target.current.hp + heal) } });
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: ch.name+": "+(r.note||"Retrocesso")+" em "+target.name+" (+"+heal+" HP)" }, ...s.combatLog].slice(0, 80),
        });
      },

      summonRita: () => {
        const s = get();
        // Botão liberado direto (Jota, 12/12/2026): mestre e players
        // invocam; os limites (1x/batalha, 3/dia, 3 turnos) continuam.
        if (!s.combatActive || s.combatMode !== "normal") return false;
        // 1x por batalha.
        if (s.ritaBattle?.summonedThisBattle) {
          set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: "Rita já foi invocada nesta batalha (Chamado Temporal: 1x por batalha)." }, ...get().combatLog].slice(0, 80) });
          return false;
        }
        // Máx. 3 participações por dia.
        if (!canSummonToday(s.ritaSummonDay)) {
          set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: "Chamado Temporal esgotado hoje — Rita já participou de 3 batalhas." }, ...get().combatLog].slice(0, 80) });
          return false;
        }
        // Acha a Rita (NPC com esse nome) ou cria uma nova. Personagens
        // de players chamados "Rita" não são usados aqui — o Chamado
        // invoca a personagem especial, não um player.
        const existingId = findRitaId([
          ...Object.values(s.npcs),
          ...Object.values(s.characters).filter((c) => s.combatNpcIds.includes(c.id)),
        ]);
        if (existingId && s.combatParticipants.includes(existingId)) {
          set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: "Rita já está no combate." }, ...get().combatLog].slice(0, 80) });
          return false;
        }
        // A Rita sempre chega com os vitais cheios (ela "volta" a cada
        // Chamado); se um NPC Rita criado na mão não tiver atributos,
        // usa os da invocação (Chronums/Atemporal não estão no catálogo,
        // então finalStats daria 0 sem o `allocated` abaixo).
        const ensureRitaStats = (ch: Character): Character => {
          // Identidade dela sempre: mulher, Chronums/Atemporal/Luz e
          // retrato próprio — NPC Rita antigo/genérico não fica com
          // imagem de humano homem.
          let next: Character = {
            ...ch,
            gender: "feminino",
            image: RITA_PORTRAIT,
            raceId: "chronums",
            classId: "atemporal",
            affinityId: "luz",
          };
          if (finalStats(next).hp <= 0) {
            next = { ...next, level: RITA_LEVEL, allocated: { ...RITA_ALLOCATED_STATS } };
          }
          const stats = finalStats(next);
          return {
            ...next,
            current: { hp: stats.hp, mp: stats.mp, est: stats.est, san: stats.san },
          };
        };
        let rita: Character;
        let npcs = s.npcs;
        if (existingId) {
          const found = (s.npcs[existingId] ?? s.characters[existingId]) as Character;
          rita = ensureRitaStats(found);
          npcs = { ...s.npcs, [existingId]: rita };
        } else {
          const base = createCharacter({
            name: "Rita",
            gender: "feminino",
            raceId: "chronums",
            classId: "atemporal",
            affinityId: "luz",
          });
          const stats = finalStats({ ...base, allocated: RITA_ALLOCATED_STATS, brasaoXp: 0 });
          rita = {
            ...base,
            image: RITA_PORTRAIT,
            level: RITA_LEVEL,
            allocated: { ...RITA_ALLOCATED_STATS },
            current: { hp: stats.hp, mp: stats.mp, est: stats.est, san: stats.san },
            // As skills dela vêm do kit (o painel lista getCharacterKit);
            // não há skills comuns para não duplicar custo nem botões vazios.
            skills: [],
            personalPassive: {
              name: "Crônica Temporal",
              description:
                "Quando um aliado usa uma habilidade, Rita ganha 1 pilha de Crônica (máx. 6). No fim do turno, cada pilha vira 1 de Ascensão Cronal.",
              stacks: 0,
            },
          };
          npcs = { ...s.npcs, [rita.id]: rita };
        }
        const ritaId = rita.id;
        const characters = { ...s.characters, [ritaId]: rita };
        const combatNpcIds = [...new Set([...s.combatNpcIds, ritaId])];
        const combatParticipants = [...s.combatParticipants, ritaId];
        const combatOrder = [...s.combatOrder, ritaId];
        const combatPositions = {
          ...s.combatPositions,
          [ritaId]: { x: 1, y: Math.min(11, 2 + combatParticipants.length * 2) },
        };
        const combatMovement = { ...s.combatMovement, [ritaId]: MOVE_PER_TURN };
        const combatXpParticipants = [...new Set([...s.combatXpParticipants, ritaId])];
        // Arma as passivas dela na entrada (Crônica + Paradoxo).
        const passiveState = {
          ...s.combatPassiveState,
          entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
        };
        const startNotes: string[] = [];
        const allyIds = combatParticipants.filter((id) => Boolean(characters[id]));
        ritaKit.onCombatStart?.({
          self: rita,
          allyIds,
          passiveState,
          applyStatus: (effectId, targetId, options) => {
            get().applyCombatStatusEffect(effectId, targetId, { ...options, sourceId: ritaId });
          },
          log: (text) => startNotes.push(text),
        });
        const { day } = recordParticipation(s.ritaSummonDay);
        set({
          npcs,
          characters,
          combatNpcIds,
          combatParticipants,
          combatOrder,
          combatPositions,
          combatMovement,
          combatXpParticipants,
          combatPassiveState: passiveState,
          ritaSummonDay: day,
          ritaBattle: startParticipation(emptyBattleState()),
          combatLog: [
            { id: uid("lg"), at: Date.now(), kind: "system" as const, text: `Rita atendeu ao Chamado Temporal — fica por 3 turnos (participação ${day.participations}/3 hoje).` },
            ...startNotes.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "system" as const, text })),
            ...s.combatLog,
          ].slice(0, 80),
        });
        return true;
      },

      tryRitaParadoxo: (targetId) => {
        const s = get();
        if (s.role !== "mestre") return;
        if (!s.combatActive || s.combatMode !== "normal") return;
        const target = s.characters[targetId];
        if (!target || target.current.hp <= 0) return;
        const ritaId = findRitaId(
          s.combatParticipants.map((id) => s.characters[id]),
        );
        // A própria Rita não é salva pelo próprio Paradoxo.
        if (!ritaId || targetId === ritaId) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const entry = st.entries.find(
          (e) => e.characterId === ritaId && e.id === RITA_ENTRY_PARADOXO,
        );
        if (!entry?.active || !entry.meta?.armed || entry.meta?.used) {
          set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: "Rita: Paradoxo Temporal indisponível (já usado ou não armado)." }, ...s.combatLog].slice(0, 80) });
          return;
        }
        const maxHp = finalStats(target).hp;
        const hp = Math.max(1, Math.floor((maxHp * RITA_PARADOX_REVIVE_HP_PCT) / 100));
        entry.meta = { ...entry.meta, armed: false, used: true };
        get().patchCharacter(targetId, { current: { ...target.current, hp } });
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `Rita: Paradoxo Temporal — ${target.name} voltou no tempo com ${hp} HP (25%).` }, ...s.combatLog].slice(0, 80),
        });
      },

      setPaladinoOath: (characterId, allyId) => {
        const s = get();
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "paladino" || !s.combatActive) return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const note = classPaladinoCombatStart(st, ch, allyId);
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": "+(note||"Juramento") }, ...s.combatLog].slice(0, 80),
        });
      },

      // Domador — Laço Bestial por rank (12/12/2026): só o mestre da
      // mesa concede a fera e escolhe o rank (HP base = % do HP máximo
      // do Domador, ceil; sem escolha, padrão D). A fera tem HP
      // próprio: os 20% compartilhados saem dele e o +2 AGI vale
      // enquanto ela vive. Vincular outra só depois que a atual cai
      // (volta cheia; descarta uma Fúria ainda ativa).
      setDomadorBond: (characterId, rank) => {
        const s = get();
        if (s.role !== "mestre") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "domador") return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classDomadorSetBond(st, ch, finalStats(ch).hp, rank);
        if (!r.ok) return;
        set({ combatPassiveState: st, combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": Laço Bestial — fera rank "+r.rank+" vinculada (HP "+r.beastMaxHp+")" }, ...s.combatLog].slice(0, 80) });
      },

      // Mestre de Marionetes — Nova Marionete por rank (12/12/2026): a
      // Marionete tem HP próprio por rank (% do HP máximo do Mestre,
      // ceil; semeada padrão D no início do combate) e já começa ativa.
      // Com ela cheia, o botão define/troca o rank (é assim que o
      // mestre entrega o rank da primeira); danificada, não recria;
      // depois que cai, cria outra cheia com o rank escolhido —
      // apenas 1 ativa por vez. Criar outra descarta uma Sombraneco
      // ainda pronta.
      recreateMarionete: (characterId, rank) => {
        const s = get();
        if (s.role !== "mestre") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "mestre-de-marionetes") return;
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        const r = classMarioneteRecreate(st, ch, finalStats(ch).hp, rank);
        if (!r.ok) return;
        set({ combatPassiveState: st, combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: ch.name+": Nova Marionete criada (rank "+r.rank+" · HP "+r.puppetMaxHp+")" }, ...s.combatLog].slice(0, 80) });
      },

      // Mestre de Marionetes — Marionete Sombraneco (11/12/2026): após
      // perder a Marionete (HP dela zerado), o Mestre escolhe
      // um inimigo e o imobiliza por 1 turno. Ação livre na vez dele
      // (mesmo padrão da Descida Celestial — não gasta o ataque nem
      // avança o turno), 1 uso por marionete perdida. Se a Imobilização
      // não entrar (ex.: imunidade a debuff), a Sombraneco NÃO é gasta
      // e pode ser tentada em outro alvo.
      useSombraneco: (characterId, targetId) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return;
        const ch = s.characters[characterId];
        if (!ch || ch.classId !== "mestre-de-marionetes" || ch.current.hp <= 0) return;
        if (s.attackerId !== characterId) return;
        if (!classMarioneteSombranecoReady(s.combatPassiveState, characterId)) return;
        const target = s.characters[targetId] ?? s.combatEnemies[targetId] ?? null;
        if (!target || target.id === characterId || target.current.hp <= 0) return;
        if (!s.combatParticipants.includes(targetId)) return;
        const blocked = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === characterId && effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id),
        );
        if (blocked) return;
        const applied = get().applyCombatStatusEffect("immobilize", targetId, { duration: 1, sourceId: characterId });
        if (!applied) {
          set({
            combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name}: Marionete Sombraneco não entrou em ${target.name} (alvo protegido) — a Sombraneco segue pronta.` }, ...s.combatLog].slice(0, 80),
          });
          return;
        }
        const st = { ...s.combatPassiveState, entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })) };
        classMarioneteConsumeSombraneco(st, characterId, targetId);
        set({
          combatPassiveState: st,
          combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: `${ch.name}: Marionete Sombraneco — ${target.name} imobilizado por 1 turno.` }, ...s.combatLog].slice(0, 80),
        });
      },

      assimilateTarget: (doppelId, targetId) => {
        const s = get();
        const doppel = s.characters[doppelId];
        const target = s.characters[targetId] ?? null;
        const enemy = s.combatEnemies[targetId];
        if (!doppel || !s.combatActive) return;
        // monstro: sintetiza Character mínimo
        let targetCh = target;
        if (!targetCh && enemy) {
          targetCh = {
            ...doppel,
            id: enemy.id,
            name: enemy.name,
            raceId: "humano",
            classId: "guerreiro",
            level: enemy.level,
            allocated: {},
            current: { ...enemy.current },
            skills: [],
          } as typeof doppel;
        }
        if (!targetCh) return;
        const st = {
          ...s.combatPassiveState,
          entries: s.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
        };
        const result = raceDoppelAssimilate(st, doppel, targetCh);
        if ("error" in result) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `Assimilação falhou: ${result.error}`,
            }, ...s.combatLog].slice(0, 80),
          });
          return;
        }
        get().patchCharacter(doppelId, {
          raceId: result.next.raceId,
          classId: result.next.classId,
          affinityId: result.next.affinityId,
          allocated: result.next.allocated,
          current: result.next.current,
          skills: result.next.skills,
        });
        set({
          combatPassiveState: st,
          combatLog: [{
            id: uid("lg"),
            at: Date.now(),
            kind: "passive" as const,
            text: result.note,
          }, ...get().combatLog].slice(0, 80),
        });
      },

      nextTurn: () => {
        // Detecção de escondidos (Rastro do Caçador + Olhos do
        // Predador do Batedor): o HP/posições mudaram no turno que
        // acabou (rollCombat chama nextTurn); re-varre antes de avançar.
        get().refreshHiddenDetection();
        let initial = get();
        if (!initial.combatActive) return;

        // Rita — personagem especial: o turno dela acabou. Conta 1 dos 3
        // turnos da participação; no fim do 3º ela some do combate.
        // Vale qualquer turno que passa (mesmo bloqueado por stun/freeze/
        // immobilize — a participação dura 3 turnos, agindo ou não).
        {
          const ritaId = findRitaId(
            initial.combatParticipants.map((id) => initial.characters[id]),
          );
          const battle = initial.ritaBattle;
          if (
            ritaId &&
            battle?.summonedThisBattle &&
            initial.attackerId === ritaId
          ) {
            const { next, leaves } = advanceRitaTurn(battle);
            if (leaves) {
              const positions = { ...initial.combatPositions };
              delete positions[ritaId];
              const movement = { ...initial.combatMovement };
              delete movement[ritaId];
              // Some sem deixar personagem para trás: sai também de
              // characters/npcs (não é party, não fica em lista
              // nenhuma). A próxima invocação cria uma nova.
              const characters = { ...initial.characters };
              delete characters[ritaId];
              const npcs = { ...initial.npcs };
              delete npcs[ritaId];
              set({
                ritaBattle: next,
                characters,
                npcs,
                combatNpcIds: initial.combatNpcIds.filter(
                  (id) => id !== ritaId,
                ),
                defenderId:
                  initial.defenderId === ritaId ? null : initial.defenderId,
                combatParticipants: initial.combatParticipants.filter(
                  (id) => id !== ritaId,
                ),
                combatOrder: initial.combatOrder.filter((id) => id !== ritaId),
                combatPositions: positions,
                combatMovement: movement,
                combatLog: [
                  {
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "system" as const,
                    text: "Rita desaparece — o Chamado Temporal terminou (3 turnos).",
                  },
                  ...initial.combatLog,
                ].slice(0, 80),
              });
            } else {
              set({ ritaBattle: next });
            }
            // Re-lê o estado: a Rita pode ter saído do combate acima.
            initial = get();
          }
        }

        let aliveParticipants = initial.combatParticipants.filter((id) => {
          const character = initial.characters[id];
          const enemy = initial.combatEnemies[id];
          return Boolean(
            (character && character.current.hp > 0) ||
            (enemy && enemy.current.hp > 0)
          );
        });

        let turnOrder = (initial.combatOrder.length > 0
          ? initial.combatOrder
          : aliveParticipants
        ).filter((id) => aliveParticipants.includes(id));

        if (turnOrder.length === 0) return;

        // Monge — Meditação: executa os ataques adiados no fim da rodada.
        // Retorna false se o combate terminou no meio (o nextTurn aborta).
        // O ponteiro de turno (attackerId/combatTurnIndex) é restaurado ao
        // final: o rollCombat o move para o Monge, e o loop do nextTurn
        // precisa avançar a partir do ator cuja vez acabou — sem isso o
        // tick de durações do turno anterior miraria o Monge e a ordem
        // andaria errado.
        const runDelayedMongeAttacks = (): boolean => {
          const s0 = get();
          if (!s0.combatActive) return false;
          const armed = s0.combatPassiveState.entries.filter(
            (e) => e.id === "class:monge:meditacao" && e.active,
          );
          if (armed.length === 0) return true;
          const prevAttackerId = s0.attackerId;
          const prevTurnIndex = s0.combatTurnIndex;
          const prevDefenderId = s0.defenderId;
          const order = s0.combatOrder.length > 0 ? s0.combatOrder : s0.combatParticipants;
          const sorted = [...armed].sort(
            (a, b) => order.indexOf(a.characterId) - order.indexOf(b.characterId),
          );
          const noteLog = (text: string) => {
            set({
              combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text }, ...get().combatLog].slice(0, 80),
            });
          };
          const clearFlag = (characterId: string) => {
            const cur = get();
            const st = {
              ...cur.combatPassiveState,
              entries: cur.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
            };
            const flag = st.entries.find(
              (e) => e.characterId === characterId && e.id === "class:monge:meditacao",
            );
            if (flag) {
              flag.active = false;
              set({ combatPassiveState: st });
            }
          };
          for (const entry of sorted) {
            const cur = get();
            if (!cur.combatActive) return false;
            const monk = cur.characters[entry.characterId];
            if (!monk || monk.current.hp <= 0) {
              clearFlag(entry.characterId);
              continue;
            }
            const blocked = cur.combatStatusEffects.some(
              (effect) =>
                effect.targetId === monk.id && effect.stacks > 0 &&
                ["stun", "freeze", "immobilize"].includes(effect.id),
            );
            if (blocked) {
              clearFlag(entry.characterId);
              noteLog(`${monk.name} está incapacitado: a Meditação se perde.`);
              continue;
            }
            // Alvo: o escolhido ao meditar (se vivo) → o defensor
            // selecionado agora (se vivo e não for o próprio Monge) → o
            // primeiro inimigo vivo (só existe em combate normal contra
            // inimigos; no PvP o alvo é sempre explícito — nunca escolhe
            // um aliado sozinho).
            const alive = (id: string | null) => {
              if (!id) return null;
              const ch = cur.characters[id];
              if (ch && ch.current.hp > 0) return ch;
              const en = cur.combatEnemies[id];
              if (en && en.current.hp > 0) return en;
              return null;
            };
            let target = alive(
              typeof entry.meta?.targetId === "string" ? entry.meta.targetId : null,
            );
            if (!target && cur.defenderId && cur.defenderId !== monk.id) {
              target = alive(cur.defenderId);
            }
            if (!target) {
              const foeId = cur.combatParticipants.find(
                (id) => id !== monk.id && (cur.combatEnemies[id]?.current.hp ?? 0) > 0,
              );
              if (foeId) target = alive(foeId);
            }
            if (!target) {
              clearFlag(entry.characterId);
              noteLog(`${monk.name} meditou, mas não há alvo para o ataque adiado.`);
              continue;
            }
            noteLog(`${monk.name} ataca no fim da rodada (Meditação, +20% do ATK).`);
            set({
              attackerId: monk.id,
              defenderId: target.id,
              combatTurnIndex: Math.max(0, cur.combatOrder.indexOf(monk.id)),
            });
            get().rollCombat("physical");
            if (!get().combatActive) return false;
          }
          const after = get();
          const prevAlive =
            prevAttackerId &&
            ((after.characters[prevAttackerId]?.current.hp ?? 0) > 0 ||
              (after.combatEnemies[prevAttackerId]?.current.hp ?? 0) > 0) &&
            after.combatOrder.includes(prevAttackerId);
          if (prevAlive) {
            set({
              attackerId: prevAttackerId,
              combatTurnIndex: prevTurnIndex,
              defenderId: prevDefenderId,
            });
          }
          return true;
        };

        // Monge — Meditação (caso comum): o ator atual é o último da
        // ordem, então o próximo avanço vira a rodada — executa os ataques
        // adiados antes de começar a nova rodada.
        let delayedMongeDone = false;
        if (
          initial.attackerId &&
          turnOrder.indexOf(initial.attackerId) === turnOrder.length - 1
        ) {
          delayedMongeDone = true;
          if (!runDelayedMongeAttacks()) return;
          initial = get();
          aliveParticipants = initial.combatParticipants.filter((id) => {
            const character = initial.characters[id];
            const enemy = initial.combatEnemies[id];
            return Boolean(
              (character && character.current.hp > 0) ||
              (enemy && enemy.current.hp > 0)
            );
          });
          turnOrder = (initial.combatOrder.length > 0
            ? initial.combatOrder
            : aliveParticipants
          ).filter((id) => aliveParticipants.includes(id));
          if (turnOrder.length === 0) return;
        }

        let currentState = initial;
        let currentIndex = currentState.attackerId
          ? turnOrder.indexOf(currentState.attackerId)
          : -1;
        if (currentIndex < 0) {
          currentIndex = Math.max(-1, currentState.combatTurnIndex);
        }

        // Avança iterativamente para evitar recursão entre inimigos incapacitados.
        for (let attempts = 0; attempts < turnOrder.length; attempts++) {
          let nextIndex = (currentIndex + 1) % turnOrder.length;
          let nextId = turnOrder[nextIndex];
          if (!nextId) return;

          const wrapped = nextIndex <= currentIndex;

          // Monge — Meditação (caso raro): a virada da rodada acontece por
          // pular atores bloqueados/mortos — o pré-cheque antes do loop só
          // cobre o caso comum. Executa os ataques adiados aqui, uma única
          // vez por chamada de nextTurn.
          if (wrapped && !delayedMongeDone) {
            delayedMongeDone = true;
            if (!runDelayedMongeAttacks()) return;
            currentState = get();
            // Re-lê a ordem: o ataque adiado pode ter derrotado participantes.
            turnOrder = currentState.combatOrder.filter((id) => {
              const ch = currentState.characters[id];
              const en = currentState.combatEnemies[id];
              return Boolean((ch && ch.current.hp > 0) || (en && en.current.hp > 0));
            });
            const freshIdx = turnOrder.indexOf(nextId);
            if (freshIdx >= 0) {
              nextIndex = freshIdx;
            }
            // Se nextId morreu no ataque adiado, o `!nextActor` abaixo
            // remove e continua o loop.
          }
          const isEnemyTurn = Boolean(currentState.combatEnemies[nextId]);
          const effectsAtTurnStart = currentState.combatStatusEffects.filter(
            (effect) => effect.targetId === nextId
          );

          const blockingEffect = effectsAtTurnStart.find(
            (effect) =>
              effect.stacks > 0 &&
              ["stun", "freeze", "immobilize"].includes(effect.id)
          );

          let nextCharacters = currentState.characters;
          let nextEnemies = currentState.combatEnemies;

          // Kitsune: 1 stack por turno em que atacou
          {
            const prevId = currentState.attackerId;
            if (prevId && currentState.characters[prevId]) {
              const passives = {
                ...currentState.combatPassiveState,
                entries: currentState.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
              };
              const flag = passives.entries.find(
                (e) => e.characterId === prevId && e.id === "race:kitsune:turn-flag" && e.meta?.attacked,
              );
              if (flag) {
                raceKitsuneOnAttackTurn(passives, currentState.characters[prevId]);
                flag.meta = { ...flag.meta, attacked: false };
                flag.active = false;
                currentState = { ...currentState, combatPassiveState: passives };
              }
            }
          }

          {
            const passivesPre = {
              ...currentState.combatPassiveState,
              entries: currentState.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
            };
            if (currentState.attackerId) raceDoppelMirrorTurnReset(passivesPre, currentState.attackerId);
            currentState = { ...currentState, combatPassiveState: passivesPre };
          }
          // Passivas de turno (duração, Bufão stacks, Dríade)
          {
            const passives = {
              ...currentState.combatPassiveState,
              entries: currentState.combatPassiveState.entries.map((e) => ({ ...e, meta: { ...e.meta } })),
            };
            tickPassiveDurations(passives, nextId);
            const actorCh = nextCharacters[nextId];
            if (actorCh) {
              const kit = getCharacterKit(actorCh);
              if (kit?.onPassiveTurn) {
                const kitTurnLogs: string[] = [];
                kit.onPassiveTurn({
                  self: actorCh,
                  allyIds: currentState.combatParticipants.filter(
                    (pid) => Boolean(nextCharacters[pid]),
                  ),
                  turnInCombat: currentState.combatRound,
                  passiveState: passives,
                  applyStatus: (effectId, targetId, options) =>
                    get().applyCombatStatusEffect(effectId, targetId, {
                      ...options,
                      sourceId: actorCh.id,
                    }),
                  log: (text) => kitTurnLogs.push(text),
                });
                if (kitTurnLogs.length) {
                  currentState = {
                    ...currentState,
                    combatLog: [
                      ...kitTurnLogs.map((text) => ({
                        id: uid("lg"),
                        at: Date.now(),
                        kind: "system" as const,
                        text,
                      })),
                      ...currentState.combatLog,
                    ].slice(0, 80),
                  };
                }
              }
              classBufaoOnTurn(passives, actorCh);
              // Guerreiro: a postura expira no início do próximo turno dele.
              if (actorCh.classId === "guerreiro") {
                const stance = passives.entries.find(
                  (e) => e.characterId === actorCh.id && e.id === "class:guerreiro:postura",
                );
                if (stance) stance.active = false;
              }
              // Dançarino: a Dança exige 3 alvos diferentes no mesmo turno.
              if (actorCh.classId === "dancarino-de-laminas") {
                const danca = passives.entries.find(
                  (e) => e.characterId === actorCh.id && e.id === "class:danca:hit",
                );
                if (danca) danca.meta = { ...danca.meta, targets: "" };
                // Passo de Dança: o +2 AGI por ataque após mover vale só
                // no turno em que ele se moveu — limpa `moved`/`chained`.
                classDancarinoResetTurn(passives, actorCh);
              }
              // Cavaleiro Celeste: a Descida Celestial é 1x por turno —
              // a flag `used` reseta no início do turno dele.
              if (actorCh.classId === "cavaleiro-celeste") {
                classCavaleiroCelesteResetTurn(passives, actorCh);
              }
              // B10 Pugilista: se não atacou no turno anterior, zera a sequência.
              if (actorCh.classId === "pugilista") {
                const flag = passives.entries.find(
                  (e) => e.characterId === actorCh.id && e.id === "class:pugilista:turn-flag",
                );
                if (!flag?.meta?.attacked) classPugilistaReset(passives, actorCh);
                if (flag) flag.meta = { ...flag.meta, attacked: false };
              }
              const dop = raceDoppelOnTurn(passives, actorCh);
              {
                const rn = classRoninOnTurnStart(passives, actorCh, false);
                if (rn) { /* postura */ }
                const es = classEspadachimOnTurn(passives, actorCh);
                if (es.note) { /* stack turno */ }
              }
              if (actorCh.raceId === "kitsune") {
                const allies = currentState.combatParticipants
                  .map((pid) => currentState.characters[pid])
                  .filter(Boolean)
                  .map((c) => ({ id: c.id, hp: c.current.hp, maxHp: finalStats(c).hp }));
                const kn = raceKitsuneCheckDesperation(passives, actorCh, allies);
                if (kn) {
                  // log deferred via state
                }
              }

              if (dop) { /* log via combat state */ }
              const maxHp = finalStats(actorCh).hp;
              const terrain = isNaturalTerrain(currentState.combatArena);
              const heal = raceTurnStartHeal(actorCh, maxHp, terrain);
              if (heal.amount > 0) {
                nextCharacters = {
                  ...nextCharacters,
                  [nextId]: {
                    ...actorCh,
                    current: {
                      ...actorCh.current,
                      hp: Math.min(maxHp, actorCh.current.hp + heal.amount),
                    },
                  },
                };
              }
              // Paladino: com o Estado Sagrado ativo, cura 5% do HP máximo.
              if (actorCh.classId === "paladino") {
                const oath = passives.entries.find(
                  (e) => e.characterId === actorCh.id && e.id === "class:paladino:juramento",
                );
                if (oath?.active && oath.meta?.sagrado) {
                  const cur = nextCharacters[nextId] ?? actorCh;
                  const sacredHeal = Math.floor(maxHp * 0.05);
                  if (sacredHeal > 0 && cur.current.hp > 0) {
                    nextCharacters = {
                      ...nextCharacters,
                      [nextId]: {
                        ...cur,
                        current: {
                          ...cur.current,
                          hp: Math.min(maxHp, cur.current.hp + sacredHeal),
                        },
                      },
                    };
                  }
                }
              }
            }
            currentState = { ...currentState, combatPassiveState: passives };
          }

          for (const bleedingEffect of effectsAtTurnStart.filter((effect) => effect.id === "bleeding")) {
            const character = nextCharacters[nextId];
            const enemy = nextEnemies[nextId];
            const actor = character ?? enemy;
            if (!actor || actor.current.hp <= 0) continue;

            const maxHp = character ? finalStats(character).hp : enemy.stats.hp;
            const damage = bleedingEffect.power == null
              ? 2
              : Math.max(1, Math.ceil(maxHp * Math.min(100, Math.max(1, bleedingEffect.power)) / 100));

            if (character) {
              nextCharacters = {
                ...nextCharacters,
                [nextId]: {
                  ...character,
                  current: {
                    ...character.current,
                    hp: Math.max(0, character.current.hp - damage),
                  },
                },
              };
            } else if (enemy) {
              nextEnemies = {
                ...nextEnemies,
                [nextId]: {
                  ...enemy,
                  current: {
                    ...enemy.current,
                    hp: Math.max(0, enemy.current.hp - damage),
                  },
                },
              };
            }
          }

          for (const poisonEffect of effectsAtTurnStart.filter((effect) => effect.id === "poison")) {
            const character = nextCharacters[nextId];
            const enemy = nextEnemies[nextId];
            const actor = character ?? enemy;
            if (!actor || actor.current.hp <= 0) continue;

            const maxHp = character ? finalStats(character).hp : enemy.stats.hp;
            const damage = poisonEffect.power == null
              ? 2
              : Math.max(1, Math.ceil(maxHp * normalizeSkillPercent(poisonEffect.power) / 100));

            if (character) {
              nextCharacters = {
                ...nextCharacters,
                [nextId]: {
                  ...character,
                  current: {
                    ...character.current,
                    hp: Math.max(0, character.current.hp - damage),
                  },
                },
              };
            } else if (enemy) {
              nextEnemies = {
                ...nextEnemies,
                [nextId]: {
                  ...enemy,
                  current: {
                    ...enemy.current,
                    hp: Math.max(0, enemy.current.hp - damage),
                  },
                },
              };
            }
          }

          // Alquimista Sombrio — Corrosão Profana: alvo corroído perde
          // 4 HP no início do turno dele (fixo, sem stack — maxStacks
          // 1; reaplicar só renova a duração de 2 turnos). Mesmo ponto
          // do tick de veneno/sangramento; vale p/ personagem e inimigo.
          for (const corrosaoEffect of effectsAtTurnStart.filter((effect) => effect.id === "corrosao")) {
            void corrosaoEffect;
            const character = nextCharacters[nextId];
            const enemy = nextEnemies[nextId];
            const actor = character ?? enemy;
            if (!actor || actor.current.hp <= 0) continue;
            if (character) {
              nextCharacters = {
                ...nextCharacters,
                [nextId]: {
                  ...character,
                  current: { ...character.current, hp: Math.max(0, character.current.hp - 4) },
                },
              };
            } else if (enemy) {
              nextEnemies = {
                ...nextEnemies,
                [nextId]: {
                  ...enemy,
                  current: { ...enemy.current, hp: Math.max(0, enemy.current.hp - 4) },
                },
              };
            }
            currentState = {
              ...currentState,
              combatLog: [{
                id: uid("log"),
                at: Date.now(),
                kind: "system" as const,
                text: `${actor.name} perde 4 HP pela Corrosão.`,
              }, ...currentState.combatLog].slice(0, 80),
            };
          }

          /* SKILL_GRADUAL_RECOVERY_TICK */
          for (const effect of effectsAtTurnStart) {
            if (effect.id !== "recovery" && effect.id !== "regeneration") continue;

            const character = nextCharacters[nextId];
            const enemy = nextEnemies[nextId];
            const actor = character ?? enemy;
            if (!actor || actor.current.hp <= 0) continue;

            const maxHp = character
              ? finalStats(character).hp
              : enemy.stats.hp;
            const totalPercent = Math.max(1, Math.min(100, effect.power ?? 10));
            const healAmount = Math.max(1, Math.ceil(maxHp * totalPercent / 200));
            const nextHp = Math.min(maxHp, actor.current.hp + healAmount);

            if (character) {
              nextCharacters = {
                ...nextCharacters,
                [nextId]: {
                  ...character,
                  current: { ...character.current, hp: nextHp },
                },
              };
            } else if (enemy) {
              nextEnemies = {
                ...nextEnemies,
                [nextId]: {
                  ...enemy,
                  current: { ...enemy.current, hp: nextHp },
                },
              };
            }
          }

          // NORMAL_EXPLOSION_DURATION_TICK
          if (currentState.combatMode === "normal") {
            for (const effect of currentState.combatStatusEffects) {
              if (
                effect.id !== "explosion" ||
                effect.targetId !== currentState.attackerId ||
                effect.duration === null ||
                effect.duration > 1
              ) continue;

              const damage = Math.max(0, (effect.initialDuration ?? effect.duration ?? 1) * 2);
              const character = nextCharacters[effect.targetId];
              const enemy = nextEnemies[effect.targetId];

              if (damage > 0 && character) {
                nextCharacters = {
                  ...nextCharacters,
                  [effect.targetId]: {
                    ...character,
                    current: {
                      ...character.current,
                      hp: Math.max(0, character.current.hp - damage),
                    },
                  },
                };
              } else if (damage > 0 && enemy) {
                nextEnemies = {
                  ...nextEnemies,
                  [effect.targetId]: {
                    ...enemy,
                    current: {
                      ...enemy.current,
                      hp: Math.max(0, enemy.current.hp - damage),
                    },
                  },
                };
              }

              if (damage > 0 && (character || enemy)) {
                currentState = {
                  ...currentState,
                  combatLog: [{
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "system" as const,
                    text: `Explosão causa ${damage} de dano em ${(character ?? enemy)!.name}.`,
                  }, ...currentState.combatLog].slice(0, 80),
                };
              }
            }
          }

          const previousId = currentState.attackerId;
          let nextStatusEffects = currentState.combatStatusEffects
            .map((effect) => {
              if (effect.targetId !== previousId || effect.duration === null) {
                return effect;
              }
              return {
                ...effect,
                duration: Math.max(0, effect.duration - 1),
              };
            })
            .filter(
              (effect) => effect.duration === null || effect.duration > 0
            );

          // Cryomante — Coração Glacial: ao fim do Congelamento causado por
          // um Cryomante, o alvo entra em Resfriado (−2 AGI, 2 turnos). Só
          // vale para freeze cuja fonte é um Cryomante (a regra geral Frio
          // 3→Congelamento não gera Resfriado) e só se o alvo ainda não tem
          // Resfriado. O freeze expira neste tick quando a duração era 1.
          if (previousId) {
            for (const effect of currentState.combatStatusEffects) {
              if (effect.id !== "freeze" || effect.targetId !== previousId || effect.duration !== 1) continue;
              const src = effect.sourceId ? (currentState.characters[effect.sourceId] ?? nextCharacters[effect.sourceId]) : undefined;
              if (!src || src.classId !== "cryomante") continue;
              if (nextStatusEffects.some((e) => e.id === "resfriado" && e.targetId === previousId && e.stacks > 0)) continue;
              nextStatusEffects = addStatusEffect(nextStatusEffects, "resfriado", previousId, { sourceId: effect.sourceId, stacks: 1, duration: 2 });
              const targetName = (nextCharacters[previousId] ?? nextEnemies[previousId])?.name ?? previousId;
              currentState = {
                ...currentState,
                combatLog: [{ id: uid("log"), at: Date.now(), kind: "system" as const, text: `${targetName} entra em Resfriado (−2 AGI, 2 turnos).` }, ...currentState.combatLog].slice(0, 80),
              };
            }
          }

          const nextActor = nextCharacters[nextId] ?? nextEnemies[nextId];
          if (!nextActor || nextActor.current.hp <= 0) {
            const updatedOrder = turnOrder.filter((id) => {
              const character = nextCharacters[id];
              const enemy = nextEnemies[id];
              return Boolean(
                (character && character.current.hp > 0) ||
                (enemy && enemy.current.hp > 0)
              );
            });

            set({
              characters: nextCharacters,
              combatEnemies: nextEnemies,
              combatStatusEffects: nextStatusEffects,
              combatOrder: updatedOrder,
              combatTurnIndex: updatedOrder.length
                ? updatedOrder.indexOf(nextId)
                : 0,
              combatLog: currentState.combatLog,
              // As mutações de passivas do turno (tick de durações,
              // onPassiveTurn dos kits) precisam persistir — sem isso
              // elas são calculadas e descartadas (ex.: a Crônica da
              // Rita nunca viraria Ascensão e o marcador de "1 skill
              // por turno" nunca seria desativado).
              combatPassiveState: currentState.combatPassiveState,
              pendingCounter: null,
            });

            if (updatedOrder.length === 0) return;
            currentState = get();
            const survivingIndex = updatedOrder.indexOf(nextId);
            currentIndex = survivingIndex >= 0
              ? survivingIndex
              : Math.min(nextIndex, updatedOrder.length - 1);
            continue;
          }

          const survivingCharacters = Object.values(nextCharacters).filter(
            (character) =>
              turnOrder.includes(character.id) && character.current.hp > 0
          );
          // Duelista — Domínio do Duelo: o alvo automático do
          // inimigo respeita o isolamento — inimigo puxado só
          // ataca o lado do Duelista (Original/Clone); inimigo de
          // fora não ataca quem está dentro de um Domínio. Sem
          // alvo alcançável, ele passa a vez (log abaixo).
          const targetId = isEnemyTurn
            ? survivingCharacters.find((character) =>
                classDuelistaCanInteract(
                  currentState.combatPassiveState, nextId, character.id,
                ))?.id ?? null
            : null;
          const enemyNoTarget = isEnemyTurn && !targetId &&
            classDuelistaDomains(currentState.combatPassiveState).length > 0;

          const logEntries = blockingEffect
            ? [{
                id: uid("log"),
                at: Date.now(),
                kind: "system" as const,
                text: `${(nextCharacters[nextId] ?? nextEnemies[nextId]).name} não pode agir: ${({
                  stun: "Atordoamento",
                  freeze: "Congelamento",
                  immobilize: "Imobilização",
                } as Record<string, string>)[blockingEffect.id] ?? blockingEffect.id}.`,
              }, ...currentState.combatLog].slice(0, 80)
            : enemyNoTarget
              ? [{
                  id: uid("log"),
                  at: Date.now(),
                  kind: "system" as const,
                  text: `${(nextCharacters[nextId] ?? nextEnemies[nextId]).name} não tem alvo alcançável — Domínio do Duelo isola os participantes. Passa a vez.`,
                }, ...currentState.combatLog].slice(0, 80)
              : currentState.combatLog;

          // Cronomante: o turno de nextId começou — desloca os retratos
          // (o atual vira "anterior") e guarda o retrato deste início de turno.
          const nextSnapshots: Record<string, { hp: number; mp: number; est: number }[]> = {};
          for (const pid of currentState.combatParticipants) {
            const ch = nextCharacters[pid];
            if (!ch) continue;
            const portrait = { hp: ch.current.hp, mp: ch.current.mp, est: ch.current.est };
            const old = currentState.combatTurnSnapshots[pid] ?? [];
            nextSnapshots[pid] = [...old.slice(-1), portrait].slice(-2);
          }

          set({
            characters: nextCharacters,
            combatEnemies: nextEnemies,
            combatStatusEffects: nextStatusEffects,
            combatTurnSnapshots: nextSnapshots,
            combatOrder: turnOrder,
            combatTurnIndex: nextIndex,
            combatRound: wrapped
              ? currentState.combatRound + 1
              : currentState.combatRound,
            attackerId: nextId,
            defenderId: targetId,
            pendingCounter: null,
            combatLog: logEntries,
            // As mutações de passivas do turno (tick de durações,
            // onPassiveTurn dos kits) precisam persistir — sem isso
            // elas são calculadas e descartadas (ex.: a Crônica da
            // Rita nunca viraria Ascensão e o marcador de "1 skill
            // por turno" nunca seria desativado).
            combatPassiveState: currentState.combatPassiveState,
            // O turno de nextId começou: movimento dele volta para 5.
            combatMovement: {
              ...currentState.combatMovement,
              [nextId]: MOVE_PER_TURN,
            },
          });

          currentState = get();
          currentIndex = nextIndex;

          // Se o próximo combatente estiver incapacitado, avança sem chamar
          // rollCombat recursivamente. O efeito continua ativo até seu turno acabar.
          // Inimigo sem alvo alcançável pelo isolamento do Domínio
          // também passa a vez do mesmo jeito.
          if (blockingEffect || enemyNoTarget) continue;

          if (isEnemyTurn && targetId) {
            get().rollCombat("physical");
          }
          return;
        }
      },

      clearCombatLog: () => set({ combatLog: [] }),

      endCombat: () => {
        const s = get();
        if (s.role !== "mestre") return;
        if (s.combatMode === "world-boss") {
          // Boss fight: o mestre pode encerrar manualmente (antes
          // era bloqueado aqui e a luta não tinha saída nenhuma —
          // nem vitória nem derrota encerravam o combate).
          set(
            worldBossEndPatch(
              s,
              `O mestre encerrou a Boss fight contra ${worldBossName(s)}.`,
            ),
          );
          return;
        }

        // Temporários são varridos — somem no fim do combate e não
        // voltam para lista nenhuma (inclusive a Rita: suporte do
        // Chamado Temporal, não personagem da party).
        const swept = sweepTemporaries(s);
        const characters = { ...swept.characters };
        const npcs = { ...swept.npcs };
        for (const id of swept.combatNpcIds) {
          const fighter = characters[id];
          const originalNpc = npcs[id];
          if (fighter && originalNpc && !originalNpc.npcSourceCharacterId) {
            npcs[id] = { ...originalNpc, current: fighter.current };
            delete characters[id];
          }
        }

        set({
          characters,
          npcs,
          combatNpcIds: [],
          combatActive: false,
          combatParticipants: [],
          combatXpParticipants: [],
          combatOrder: [],
          combatTurnIndex: 0,
          combatRound: 0,
          attackerId: null,
          combatEnemies: {},
          combatMovement: {},
          combatAirborne: {},
          combatStatusEffects: [],
          combatPassiveState: emptyPassiveState(),
          ritaBattle: null,
          combatTurnSnapshots: {},
          combatArena: get().combatArena,
          defenderId: null,
          pendingCounter: null,
        });
      },

      applyCombatStatusEffect: (effectId, targetId, options = {}) => {
        const s = get();
        if (!s.combatActive || s.combatMode !== "normal") return false;
        if (!s.combatParticipants.includes(targetId)) return false;
        // Duelista — Domínio do Duelo: efeito com fonte de fora não
        // entra no Domínio (nem o de dentro sai). Sem fonte
        // (aplicação manual do mestre) continua valendo — o mestre
        // é o árbitro da mesa. Efeito já aplicado antes da abertura
        // continua tickando normalmente.
        if (options.sourceId &&
            !classDuelistaCanInteract(s.combatPassiveState, options.sourceId, targetId)) {
          return false;
        }
        const target = s.characters[targetId] ?? s.combatEnemies[targetId];
        const definition = STATUS_EFFECTS[effectId];
        if (!target || target.current.hp <= 0 || !definition) return false;

        // Gladiador — Arena Sangrenta, restrição de bônus (decisão do
        // Jota, 11/12/2026: "seria como se roubasse o efeito positivo de
        // um inimigo"). Enquanto luta contra o Adversário, um efeito
        // positivo (buff/recovery) que cairia em OUTRO inimigo é
        // roubado pelo Gladiador: não entra no inimigo e é aplicado no
        // Gladiador com os mesmos stacks/duração/power (recursão — o
        // alvo vira personagem, então não rouba de novo). Só inimigo de
        // verdade (combatEnemies): o motor não tem times, então
        // personagem (aliado ou duelo PvP) nunca é alvo de roubo —
        // mesmo padrão do Lanceiro/Cavaleiro. O Adversário precisa
        // estar vivo em combate; se caiu e o Gladiador ainda não
        // escolheu outro, não há roubo. Com vários Gladiadores, rouba
        // o primeiro (ordem dos participantes) cujo Adversário não é o
        // alvo. Efeito que o inimigo já tinha antes não é roubado
        // retroativamente — só o que seria aplicado agora.
        if (s.combatEnemies[targetId]) {
          const thief = s.combatParticipants
            .map((pid) => s.characters[pid])
            .find((ch) => {
              if (!ch || ch.current.hp <= 0) return false;
              if (!classGladiadorCanSteal(s.combatPassiveState, ch, targetId, definition.category)) return false;
              const adv = s.combatPassiveState.entries.find(
                (e) => e.characterId === ch.id && e.id === "class:gladiador:adv",
              );
              const advId = String(adv?.meta?.targetId ?? "");
              const advFighter = s.characters[advId] ?? s.combatEnemies[advId];
              return s.combatParticipants.includes(advId) && (advFighter?.current.hp ?? 0) > 0;
            });
          if (thief) {
            const applied = get().applyCombatStatusEffect(effectId, thief.id, {
              ...options,
              sourceId: options.sourceId ?? targetId,
            });
            if (applied) {
              set({
                combatLog: [{
                  id: uid("lg"),
                  at: Date.now(),
                  kind: "passive" as const,
                  text: `${thief.name}: Arena Sangrenta — rouba ${definition.name} de ${target.name} (efeito positivo de outro inimigo)`,
                }, ...get().combatLog].slice(0, 80),
              });
            }
            return applied;
          }
        }

        // CLEAN_IMMUNITY_NORMAL_COMBAT
        const hasCleanImmunity = s.combatStatusEffects.some(
          (effect) =>
            effect.targetId === targetId &&
            effect.id === "clean" &&
            (effect.duration === null || (effect.duration ?? 0) > 0)
        );
        if (hasCleanImmunity && definition.category === "debuff") {
          set({
            combatLog: [...s.combatLog, {
              id: uid("log"),
              at: Date.now(),
              kind: "system" as const,
              text: `${target.name} está protegido contra debuffs por Limpeza.`,
            }],
          });
          return false;
        }

        // Dançarino — Dança da Morte: enquanto a Dança está ativa, efeitos
        // que reduzem AGI não se aplicam nele (Lentidão, Frio, Resfriado —
        // os 3 que a conta de atributos desconta em applyCombatStatusStats).
        // Fora da Dança, os efeitos aplicam normalmente. Só vale no
        // combate normal (esta função já retorna false fora dele).
        const targetChar = s.characters[targetId];
        if (
          targetChar?.classId === "dancarino-de-laminas" &&
          classDancarinoBlocksAgiEffect(s.combatPassiveState, targetChar, effectId)
        ) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: `${targetChar.name}: Dança da Morte — imune a ${definition.name} (não reduz AGI).`,
            }, ...s.combatLog].slice(0, 80),
          });
          return false;
        }

        if (targetChar && definition.category === "debuff") {
          const faeRoll = raceFaeOnNegativeStatus(targetChar);
          if (faeRoll === "convert_to_buff") {
            set({
              combatLog: [{
                id: uid("lg"),
                at: Date.now(),
                kind: "passive" as const,
                text: `${targetChar.name}: Sorte Feérica — debuff anulado/convertido`,
              }, ...s.combatLog].slice(0, 80),
            });
            return false;
          }
          const reaction = raceOnNegativeStatus(targetChar);
          if (reaction === "ignore") {
            set({
              combatLog: [{
                id: uid("lg"),
                at: Date.now(),
                kind: "passive" as const,
                text: `${targetChar.name}: Injustiça Benigna — efeito ignorado`,
              }, ...s.combatLog].slice(0, 80),
            });
            return false;
          }
          if (reaction === "reflect" && options.sourceId) {
            // aplica no source em vez do alvo
            return get().applyCombatStatusEffect(effectId, options.sourceId, {
              ...options,
              sourceId: targetId,
            });
          }
        }

        const existing = s.combatStatusEffects.find(
          (effect) => effect.id === effectId && effect.targetId === targetId
        );
        const requestedStacks = Math.max(1, Math.floor(options.stacks ?? 1));
        const stacks = Math.min(
          definition.maxStacks ?? Number.MAX_SAFE_INTEGER,
          (existing?.stacks ?? 0) + requestedStacks
        );
        let duration = options.duration === undefined
          ? (existing?.duration ?? 1)
          : options.duration;
        if (targetChar && definition.category === "debuff") {
          const adapted = raceAdaptStatusDuration(
            s.combatPassiveState,
            targetChar,
            effectId,
            duration,
          );
          duration = adapted.duration;
          if (adapted.note) {
            set({
              combatPassiveState: s.combatPassiveState,
              combatLog: [{
                id: uid("lg"),
                at: Date.now(),
                kind: "passive" as const,
                text: `${targetChar.name}: ${adapted.note}`,
              }, ...get().combatLog].slice(0, 80),
            });
          }
        }

        const nextEffects = existing
          ? s.combatStatusEffects.map((effect) =>
              effect.id === effectId && effect.targetId === targetId
                ? {
                    ...effect,
                    stacks,
                    duration,
                    power: options.power ?? effect.power,
                    sourceId: options.sourceId ?? effect.sourceId,
                    ...(effectId === "explosion"
                      ? {
                          initialDuration: options.duration === undefined
                            ? (effect.initialDuration ?? effect.duration ?? duration ?? 1)
                            : (duration ?? 1),
                          damageValues: effect.damageValues ?? [],
                        }
                      : {}),
                  }
                : effect
            )
          : [...s.combatStatusEffects, {
              id: effectId,
              targetId,
              sourceId: options.sourceId,
              stacks,
              duration,
              power: options.power,
              ...(effectId === "explosion" ? { initialDuration: duration ?? 1 } : {}),
            }];

        // B4/B5: em combate normal, 3 stacks convertem — mesma regra de
        // addColdEffect (remover 3 e aplicar 1 turno do efeito final), feita
        // sobre o caminho genérico para preservar stacks/duração da aplicação.
        let convertedEffects = nextEffects;
        const convertedLogs: CombatLogEntry[] = [];
        if (effectId === "cold") {
          const coldNow = convertedEffects.find(
            (effect) => effect.id === "cold" && effect.targetId === targetId,
          );
          if (coldNow && coldNow.stacks >= 3) {
            convertedEffects = removeStatusEffect(convertedEffects, "cold", targetId, 3);
            convertedEffects = addStatusEffect(convertedEffects, "freeze", targetId, {
              sourceId: options.sourceId,
              stacks: 1,
              duration: 1,
            });
            convertedLogs.push({
              id: uid("log"),
              at: Date.now(),
              kind: "system",
              text: `${STATUS_EFFECTS.freeze.name} aplicado em ${target.name}.`,
            });
          }
        }
        if (effectId === "silk_thread") {
          const silkNow = convertedEffects.find(
            (effect) => effect.id === "silk_thread" && effect.targetId === targetId,
          );
          if (silkNow && silkNow.stacks >= 3) {
            convertedEffects = removeStatusEffect(convertedEffects, "silk_thread", targetId, 3);
            convertedEffects = addStatusEffect(convertedEffects, "immobilize", targetId, {
              sourceId: options.sourceId,
              stacks: 1,
              duration: 1,
            });
            convertedLogs.push({
              id: uid("log"),
              at: Date.now(),
              kind: "system",
              text: `${STATUS_EFFECTS.immobilize.name} aplicado em ${target.name}.`,
            });
          }
        }

        set({
          combatStatusEffects: convertedEffects,
          combatLog: [...s.combatLog, {
            id: uid("log"),
            at: Date.now(),
            kind: "system" as const,
            text: `${definition.name} aplicado em ${target.name}.`,
          }, ...convertedLogs],
        });
        return true;
      },

      removeCombatStatusEffect: (effectId, targetId) => {
        set({
          combatStatusEffects: get().combatStatusEffects.filter(
            (effect) => effect.id !== effectId || effect.targetId !== targetId
          ),
        });
      },

      clearCombatStatusEffects: () => set({ combatStatusEffects: [] }),
      combatPassiveState: emptyPassiveState(),

      setWorldBoss: (id) => set({ worldBossId: id }),

      addCombatEnemy: (enemy) => {
        // addCombatEnemy joins participants
        const id = uid("enemy");
        const s = get();
        const full = { ...enemy, id };
        const combatEnemies = { ...s.combatEnemies, [id]: full };
        let combatParticipants = s.combatParticipants;
        let combatOrder = s.combatOrder;
        let combatPositions = { ...s.combatPositions };
        if (s.combatActive && !combatParticipants.includes(id)) {
          combatParticipants = [...combatParticipants, id];
          combatOrder = [...combatOrder, id];
          combatPositions[id] = { x: 14, y: Math.min(11, 2 + Object.keys(combatEnemies).length * 2) };
        }
        set({
          combatEnemies,
          combatParticipants,
          combatOrder,
          combatPositions,
          combatLog: [{
            id: uid("lg"),
            at: Date.now(),
            kind: "system" as const,
            text: full.name + " (inimigo) adicionado ao combate.",
          }, ...s.combatLog].slice(0, 80),
        });
      },
      removeCombatEnemy: (id) => {
        const enemies = { ...get().combatEnemies };
        delete enemies[id];
        set({ combatEnemies: enemies });
      },

      updateCombatEnemySkill: (enemyId, skillId, patch) => {
        const enemy = get().combatEnemies[enemyId];
        if (!enemy) return;

        set({
          combatEnemies: {
            ...get().combatEnemies,
            [enemyId]: {
              ...enemy,
              skills: enemy.skills.map((skill) =>
                skill.id === skillId ? { ...skill, ...patch } : skill,
              ),
            },
          },
        });
      },

      removeCombatEnemySkill: (enemyId, skillId) => {
        const enemy = get().combatEnemies[enemyId];
        if (!enemy) return;

        set({
          combatEnemies: {
            ...get().combatEnemies,
            [enemyId]: {
              ...enemy,
              skills: enemy.skills.filter((skill) => skill.id !== skillId),
            },
          },
        });
      },

      selectFighter: (which, id) => {
        const state = get();
        const fighter = id ? (state.characters[id] ?? state.combatEnemies[id] ?? null) : null;
        // 0 HP não participa do combate (Jota, 12/12/2026): selecionar
        // um caído só marca atacante/defensor no painel (ex.: mirar
        // cura/revive nele) — ele NÃO entra nos participantes, sem
        // casa nem movimento, e o rollCombat barra agir/ser atacado.
        // Sem isso, selecionar o caído o recolocava na batalha e
        // ainda bloqueava o revive do Necromante (que exige o
        // cadáver fora dos participantes).
        const fighterAlive = Boolean(fighter && fighter.current.hp > 0);
        const combatParticipants = id && fighterAlive
          ? [...new Set([...state.combatParticipants, id])]
          : state.combatParticipants;
        const combatPositions = { ...state.combatPositions };
        const combatMovement = { ...state.combatMovement };

        if (id && fighterAlive && !(id in combatPositions)) {
          const isEnemy = Boolean(state.combatEnemies[id]);
          const sameSideCount = combatParticipants.filter((participantId) =>
            isEnemy
              ? Boolean(state.combatEnemies[participantId])
              : Boolean(state.characters[participantId])
          ).length - 1;

          combatPositions[id] = {
            // Inimigo entra no lado direito do grid 16x12 (x=14, como no
            // início do combate — antes era 18, fora do grid).
            x: isEnemy ? 14 : 1,
            y: Math.min(11, 2 + Math.max(0, sameSideCount) * 2),
          };
          // Quem entra no meio do combate começa com o movimento cheio.
          combatMovement[id] = MOVE_PER_TURN;
        }

        set({
          ...(which === "attacker" ? { attackerId: id } : { defenderId: id }),
          combatParticipants,
          combatPositions,
          combatMovement,
          combatActive: true,
        });
      },

      rollCombat: (kind, skillId) => {
        const s = get();
        const atk = s.attackerId ? (s.characters[s.attackerId] ?? s.combatEnemies[s.attackerId] ?? null) : null;
        const def = s.defenderId ? (s.characters[s.defenderId] ?? s.combatEnemies[s.defenderId] ?? null) : null;
        if (!atk || !def) return;

        // 0 HP não participa do combate (decisão do Jota,
        // 12/12/2026): caído não age — sem ataque, sem skill, sem
        // gastar turno nem recurso. Vale personagem e inimigo, PvP
        // e PvE (o turno dele já é pulado no nextTurn/startCombat;
        // isto cobre a seleção manual no painel, por isso vem antes
        // da checagem de turno: o log explica a barra). Quem encerra
        // o combate entre personagens é o mestre (ver fim da
        // rolagem).
        if (atk.current.hp <= 0) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `${atk.name} está caído (0 HP) e não participa do combate.`,
            }, ...get().combatLog].slice(0, 80),
            pendingCounter: null,
          });
          return;
        }

        if (
          s.combatActive &&
          s.combatOrder.length > 0 &&
          s.combatOrder[s.combatTurnIndex] !== atk.id
        ) {
          return;
        }

        // Duelista — Domínio do Duelo: isolamento. Quem está num
        // Domínio (Duelista, Clone ou puxado) só interage com quem
        // está no MESMO Domínio; quem está fora não atinge quem
        // está dentro (e vice-versa). Vale ataque básico e skill
        // (o alvo da rolagem é o defensor selecionado; skill em si
        // mesmo continua valendo, com o próprio selecionado).
        // Personagem não gasta o turno — escolhe um alvo válido.
        // Inimigo automático sem alvo válido passa a vez (a escolha
        // de alvo do nextTurn já respeita o Domínio; isto é a rede
        // de segurança para alvo selecionado na mão).
        if (!classDuelistaCanInteract(s.combatPassiveState, atk.id, def.id)) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `${atk.name} não alcança ${def.name}: Domínio do Duelo — combate separado, só os participantes interagem entre si.`,
            }, ...get().combatLog].slice(0, 80),
            pendingCounter: null,
          });
          if (get().combatEnemies[atk.id]) get().nextTurn();
          return;
        }

        const blockingEffect = get().combatStatusEffects.find(
          (effect) =>
            effect.targetId === atk.id &&
            effect.stacks > 0 &&
            ["stun", "freeze", "immobilize"].includes(effect.id)
        );
        if (blockingEffect) {
          const effectNames: Record<string, string> = {
            stun: "Atordoamento",
            freeze: "Congelamento",
            immobilize: "Imobilização",
          };
          set({
            combatLog: [{
              id: uid("log"),
              at: Date.now(),
              kind: "system" as const,
              text: `${atk.name} não pode agir: ${effectNames[blockingEffect.id] ?? blockingEffect.id}.`,
            }, ...get().combatLog].slice(0, 80),
            pendingCounter: null,
          });
          if (!get().combatEnemies[atk.id]) get().nextTurn();
          return;
        }

        const skill = "raceId" in atk ? (skillId ? atk.skills.find((k) => k.id === skillId) : undefined) : undefined;
        const parsedSkillCommands = skill?.commandText
          ? parseSkillCommands(skill.commandText)
          : [];
        // 0 HP não participa do combate (Jota, 12/12/2026): caído
        // não pode ser alvo de ataque — a ação é barrada sem gastar
        // turno nem recurso. Cura/buff em aliado caído continua
        // possível: skill de suporte (comum ou de kit) mira o caído
        // e o dano de ataque da rolagem é suprimido logo após o
        // resolver (suporte não é ataque; sem isso a cura do kit,
        // que roda antes do dano, seria desfeita pela rolagem).
        const defenderFallen = def.current.hp <= 0;
        const kitSkillForGuard = "raceId" in atk && skillId
          ? getKitSkill(
              atk,
              String(skillId).startsWith("kit:")
                ? String(skillId).slice(4)
                : (skill?.name ?? skillId),
            )?.skill
          : undefined;
        const supportAction =
          skill?.type === "heal" || skill?.type === "buff" ||
          kitSkillForGuard?.type === "heal" || kitSkillForGuard?.type === "buff";
        if (defenderFallen && !supportAction) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "system" as const,
              text: `${def.name} já está caído (0 HP) e não participa do combate — não pode ser alvo de ataque.`,
            }, ...get().combatLog].slice(0, 80),
            pendingCounter: null,
          });
          return;
        }
        if (skill && skill.status !== "approved") return;
        if (skill && "raceId" in atk) {
          // Duelista: habilidades utilizam EST (custo de MP vira
          // EST), exceto ataque combinado mágico ("ataque-magico"
          // mantém MP). Sem ATK MGC (finalStats zera), o dano mágico
          // dele é mínimo — a classe é física/de EST.
          const skillCost = classDuelistaSkillCost(atk.classId, skill.type, skill.cost);
          const cur = { ...atk.current };
          cur.hp -= skillCost.hp;
          cur.mp -= skillCost.mp;
          cur.est -= skillCost.est;
          if (cur.hp < 0 || cur.mp < 0 || cur.est < 0) return;
          get().patchCharacter(atk.id, { current: cur });
        }
        const allyIds = s.combatParticipants.filter((id) => Boolean(s.characters[id]));
        const allyNearby =
          "raceId" in atk
            ? isAllyNearby(atk.id, s.combatPositions, allyIds)
            : false;
        // Bardo: a Harmonia vive no Bardo aliado vivo (resolveAttack lê o id
        // para o +20% de dano e a resistência dos aliados).
        const harmonyBardoId = s.combatParticipants.find((pid) => {
          const c = s.characters[pid];
          // Domínio do Duelo: Harmonia de fora não entra no Domínio
          // (nem a de dentro sai) — o Bardo precisa poder interagir
          // com o atacante.
          return Boolean(c && c.classId === "bardo" && c.current.hp > 0 &&
            classDuelistaCanInteract(s.combatPassiveState, pid, atk.id));
        }) ?? null;
        // Assassino — Ponto Fraco (11/12/2026): posições atuais dos dois
        // lados (a checagem de "pelas costas" lê a direção gravada do
        // defensor no passiveState) e a Furtividade do atacante (hoje
        // nenhum caminho concede o estado — o caminho fica ligado).
        const assassinAtkPos = s.combatPositions[atk.id] ?? null;
        const assassinDefPos = s.combatPositions[def.id] ?? null;
        const assassinFromStealth =
          "raceId" in atk && atk.classId === "assassino"
            ? classAssassinIsStealth(s.combatPassiveState, atk.id)
            : false;
        // Dano de skill = máximo do atributo, sem rolagem (Jota,
        // 12/12/2026): o resolver precisa saber que é skill — comum
        // aprovada ou de kit. Antes o PvE nem recebia a skill (rolava
        // o dado como básico) e a skill de kit também rolava.
        const resolverSkill =
          skill && skill.status === "approved" ? skill : (kitSkillForGuard ?? null);
        const res = "raceId" in atk && "raceId" in def
          ? resolveAttack({
              attacker: atk,
              defender: def,
              kind,
              bardoId: harmonyBardoId,
              statusEffects: s.combatStatusEffects,
              skill: resolverSkill,
              allyNearby,
              passiveState: s.combatPassiveState,
              fromStealth: assassinFromStealth,
              attackerPos: assassinAtkPos,
              defenderPos: assassinDefPos,
            })
          : resolveEnemyAttack({
              attacker: atk,
              defender: def,
              kind,
              skill: resolverSkill,
              statusEffects: s.combatStatusEffects,
              fromStealth: assassinFromStealth,
              attackerPos: assassinAtkPos,
              defenderPos: assassinDefPos,
              // Cryomante: as pilhas de Congelamento vivem no passiveState —
              // sem passar o estado da loja, o resolver criaria um vazio e
              // as pilhas seriam descartadas a cada ataque.
              passiveState: s.combatPassiveState,
              // Bardo: a Harmonia vive no Bardo aliado vivo (mesmo id do
              // PvP — sem ele, a Harmonia não valia no PvE).
              bardoId: harmonyBardoId,
            });
        if (defenderFallen && supportAction) {
          // Suporte em caído não é ataque (Jota, 12/12/2026): sem
          // dano e sem contra-ataque sobre quem já caiu. O acerto
          // fica forçado para os efeitos de cura/buff aplicarem
          // (caído não esquiva de cura; efeito de cura com alvo
          // explícito exigiria acerto no loop de efeitos). O dano
          // é zerado de novo antes da aplicação, para comando de
          // dano/Descontrole não furarem a supressão.
          res.hit = true;
          res.damage = 0;
          res.counterAvailable = false;
        }
        if (res.passiveState) {
          set({ combatPassiveState: res.passiveState });
        }

        // Assassino — Ponto Fraco: atacar grava a direção do ATACANTE
        // virado para o alvo (acerto ou erro — ele olhou para lá). É
        // essa direção que define as costas dele quando for defendido.
        // Vale para personagem e inimigo; sem posição dos dois lados,
        // nada é gravado. O contra-ataque grava a direção no
        // resolveCounter, pelo mesmo caminho.
        if (
          assassinAtkPos &&
          assassinDefPos &&
          (assassinAtkPos.x !== assassinDefPos.x || assassinAtkPos.y !== assassinDefPos.y) &&
          classAssassinRecordFacing(get().combatPassiveState, atk.id, assassinAtkPos, assassinDefPos)
        ) {
          set({ combatPassiveState: get().combatPassiveState });
        }


        // Kit de personagem (ex.: Hilak) — só se o nome casar
        if ("raceId" in atk) {
          const kitSkillId = skillId && String(skillId).startsWith("kit:")
            ? String(skillId).slice(4)
            : (skill?.name ? skill.name : skillId);
          const found = kitSkillId ? getKitSkill(atk, kitSkillId) : null;
          if (found) {
            const { kit, skill: kSkill } = found;
            // Rita — Ascensão Cronal: cada pilha vale 1 MP do custo da
            // skill. O desconto é calculado antes e só consumido se a
            // skill puder ser paga (o kit sozinho não devolve MP).
            // Duelista com kit: mesma conversão MP→EST das skills
            // comuns (exceto ataque combinado mágico).
            const kitCost = classDuelistaSkillCost(atk.classId, kSkill.type, kSkill.cost);
            let mpCost = kitCost.mp;
            let ascensaoDiscount = 0;
            if (kit.matchName === RITA_NAME) {
              ascensaoDiscount = Math.min(
                ritaAscensao(get().combatPassiveState, atk.id),
                kSkill.cost.mp,
              );
              mpCost = kSkill.cost.mp - ascensaoDiscount;
            }
            // custos do kit
            const cur = { ...atk.current };
            cur.hp -= kitCost.hp;
            cur.mp -= mpCost;
            cur.est -= kitCost.est;
            if (cur.hp < 0 || cur.mp < 0 || cur.est < 0) {
              set({ combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: "Recursos insuficientes para "+kSkill.name }, ...get().combatLog].slice(0,80) });
              return;
            }
            if (ascensaoDiscount > 0) {
              ritaAscensaoDiscount(get().combatPassiveState, atk.id, kSkill.cost.mp);
            }
            get().patchCharacter(atk.id, { current: cur });
            // Domínio do Duelo: kit em área só enxerga quem pode
            // interagir com o atacante (dentro/fora do Domínio).
            const allyIds = get().combatParticipants.filter((id) => Boolean(get().characters[id]) &&
              classDuelistaCanInteract(get().combatPassiveState, atk.id, id));
            const enemyIds = get().combatParticipants.filter((id) => Boolean(get().combatEnemies[id]) &&
              classDuelistaCanInteract(get().combatPassiveState, atk.id, id));
            const logs: string[] = [];
            if (ascensaoDiscount > 0) {
              logs.push(`${atk.name}: Ascensão Cronal absorveu ${ascensaoDiscount} MP do custo de ${kSkill.name}`);
            }
            kit.resolveSkill(kSkill.id, {
              attacker: get().characters[atk.id],
              allyIds,
              enemyIds,
              defenderId: get().defenderId,
              passiveState: get().combatPassiveState,
              applyStatus: (effectId, targetId, options) => {
                const applied = get().applyCombatStatusEffect(effectId, targetId, { ...options, sourceId: atk.id });
                // Alquimista Sombrio — Corrosão Profana: envenenar com
                // qualquer skill dele arma os próximos 2 acertos.
                if (applied && effectId === "poison" && "raceId" in atk && atk.classId === "alquimista-sombrio") {
                  const arm = classAlquimistaSombrioOnPoison(get().combatPassiveState, atk, targetId);
                  if (arm.armed && arm.note) logs.push(`${atk.name}: ${arm.note}`);
                }
              },
              damageEnemy: (enemyId, amount) => {
                const en = get().combatEnemies[enemyId];
                if (!en) return;
                const nh = Math.max(0, en.current.hp - amount);
                set({
                  combatEnemies: {
                    ...get().combatEnemies,
                    [enemyId]: { ...en, current: { ...en.current, hp: nh } },
                  },
                });
              },
              healAlly: (allyId, amount) => {
                const al = get().characters[allyId];
                if (!al) return;
                const maxHp = finalStats(al).hp;
                const heal = amount < 0 ? Math.floor(maxHp * 0.5) : amount;
                get().patchCharacter(allyId, {
                  current: { ...al.current, hp: Math.min(maxHp, al.current.hp + heal) },
                });
                // Cura que levanta o caído o coloca de volta na
                // batalha (0 HP não participa — Jota, 12/12/2026).
                rejoinCombatAfterHeal(get, set, allyId);
              },
              log: (text) => logs.push(text),
              rollDie: (sides) => rollDie(sides),
            });
            if (logs.length) {
              set({
                combatLog: [
                  ...logs.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "system" as const, text })),
                  ...get().combatLog,
                ].slice(0, 80),
                combatPassiveState: get().combatPassiveState,
              });
            }
          }
        }

        // B18 Buffer-Healer: mult do retorno sobre o valor da cura/buff —
        // o valor é calculado depois, no loop de efeitos da skill.
        let bufferHealerMult = 1;

        // Skill used: stacks de classe (Feiticeiro / Mago)
        if (skill && "raceId" in atk) {
          const st = get().combatPassiveState;
          if (atk.classId === "feiticeiro") {
            const r = classFeiticeiroOnSkill(st, atk);
            if (r.note) {
              set({
                combatPassiveState: st,
                combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: r.note }, ...get().combatLog].slice(0, 80),
              });
            }
            if (r.detonate) {
              const mpLeft = Math.max(0, atk.current.mp);
              // Descontrole: dano em área = MP restante. O defensor recebe
              // pelo caminho normal (res.damage); os demais inimigos, direto.
              res.damage = Math.max(res.damage, mpLeft);
              const otherEnemies = get().combatParticipants.filter(
                (pid) => pid !== def.id && Boolean(get().combatEnemies[pid]) && (get().combatEnemies[pid]?.current.hp ?? 0) > 0 &&
                  // Domínio do Duelo: Descontrole de fora não entra.
                  classDuelistaCanInteract(get().combatPassiveState, atk.id, pid),
              );
              for (const pid of otherEnemies) {
                const en = get().combatEnemies[pid];
                if (!en) continue;
                const nh = Math.max(0, en.current.hp - mpLeft);
                set({
                  combatEnemies: {
                    ...get().combatEnemies,
                    [pid]: { ...en, current: { ...en.current, hp: nh } },
                  },
                });
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Descontrole atinge ${en.name} por ${mpLeft}` });
                if (nh <= 0) {
                  const nextPositions = { ...get().combatPositions };
                  delete nextPositions[pid];
                  set({
                    combatParticipants: get().combatParticipants.filter((id) => id !== pid),
                    combatOrder: get().combatOrder.filter((id) => id !== pid),
                    combatPositions: nextPositions,
                  });
                }
              }
              get().patchCharacter(atk.id, { current: { ...atk.current, mp: 0 } });
            }
          }
          // Mago — Octagrama Arcano: a afinidade é a DA SKILL
          // (skill.affinity), não a do personagem — a descrição diz
          // "habilidade de afinidade diferente da anterior". Antes, a
          // loja passava atk.affinityId (constante por personagem) e os
          // stacks travavam em 1: o Octagrama nunca armava em combate
          // real. Mesmo conserto feito no Runomante (skill.affinity).
          if (atk.classId === "mago") {
            const r = classMagoOnSkill(st, atk, skill.affinity);
            if (r.note) {
              set({
                combatPassiveState: st,
                combatLog: [{ id: uid("lg"), at: Date.now(), kind: "system" as const, text: r.note }, ...get().combatLog].slice(0, 80),
              });
            }
          }

          if (atk.classId === "bruxo") {
            const r = classBruxoOnSkill(st, atk, skill.type==="ataque"||skill.type==="ataque-magico");
            if (r.hpCost) get().patchCharacter(atk.id,{current:{...get().characters[atk.id].current,hp:Math.max(1,get().characters[atk.id].current.hp-r.hpCost)}});
            if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
            if (r.mult!==1) res.damage=Math.round(res.damage*r.mult);
            // Bruxo: Pacto Completo (5 marcas) → +3 ATK MGC/+3 RES por 3 turnos (§2).
            if ((r as { pactoCompleto?: boolean }).pactoCompleto) {
              get().applyCombatStatusEffect("atk_mgc", atk.id, { sourceId: atk.id, stacks: 1, duration: 3, power: 3 });
              get().applyCombatStatusEffect("res", atk.id, { sourceId: atk.id, stacks: 1, duration: 3, power: 3 });
            }
          }
          if (atk.classId === "alquimista-sombrio") {
            const r = classAlquimistaSombrioOnSkill(st, atk, true, finalStats(atk).hp);
            if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
            if (r.mult!==1) res.damage=Math.round(res.damage*r.mult);
            // Sacrifício: 5% do HP máximo (o custo era calculado mas
            // nunca descontado — sem o desconto o sacrifício nunca
            // derrubava o HP para a faixa da Alquimia Profana). Piso de
            // 1 HP, mesmo padrão do Bruxo. Se o sacrifício deixar o
            // Alquimista com ≤20% de HP, a Alquimia Profana (+3 ATK
            // MGC/+3 INT) passa a valer do próximo cálculo de
            // atributos em diante (o resolver desta skill já rodou).
            if (r.hpCost) {
              const maxHp = finalStats(atk).hp;
              const cur = get().characters[atk.id];
              if (cur) {
                const hpAfter = Math.max(1, cur.current.hp - r.hpCost);
                get().patchCharacter(atk.id, { current: { ...cur.current, hp: hpAfter } });
                if (hpAfter * 5 <= maxHp) {
                  set({combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:`${atk.name}: Alquimia Profana ativa — +3 ATK MGC · +3 INT enquanto HP ≤ 20% (${hpAfter}/${maxHp})`},...get().combatLog].slice(0,80)});
                }
              }
            }
          }
          // Elementalista — Convergência Elemental + efeitos simultâneos:
          // a afinidade é a DA SKILL (skill.affinity), não a do personagem
          // — antes a loja passava atk.affinityId (constante) e a sequência
          // travava na primeira afinidade: o +10%/Convergência nunca
          // avançavam em combate real (mesmo bug corrigido no Mago e no
          // Runomante). Os efeitos são os mesmos do Mago (decisão do Jota,
          // 11/12/2026): só visuais, sem duração e sem debuff — o da
          // afinidade atual e o da anterior aparecem juntos no log visível.
          // Este ramo roda para defensor personagem (PvP) e inimigo (PvE).
          if (atk.classId === "elementalista") {
            const r = classElementalistaOnSkill(st, atk, skill.affinity);
            if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
            if (r.visualEffects?.length) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:`${atk.name}: efeitos simultâneos — ${r.visualEffects.join(" + ")}`},...get().combatLog].slice(0,80)});
            if (r.mult!==1) res.damage=Math.round(res.damage*r.mult);
          }
          // Runomante — Runa Primordial: cada skill de afinidade diferente
          // da anterior concede +1 runa (+2% de dano por runa, máx. +16%).
          // A afinidade é a DA SKILL (skill.affinity), não a do personagem.
          // Ao completar as 8, o próximo ataque/habilidade ganha o Efeito
          // da Morte (consumido no cálculo de dano, em combat.ts).
          if (atk.classId === "runomante") {
            const r = classRunomanteOnSkill(st, atk, skill.affinity);
            if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
            if (r.mult!==1) res.damage=Math.round(res.damage*r.mult);
          }
          // Xamã — Fúria Elemental: espírito Elemental (escolhido no
          // início desta batalha) dá +20% de dano mágico em habilidade
          // de afinidade (ataque-magico com afinidade não-física; ver
          // classXamaElementalOnSkill). Mesmo padrão do
          // Runomante/Elementalista: mult sobre o res.damage. Vale PvP
          // e PvE (este bloco roda para os dois defensores). Sem
          // escolha feita na batalha, nenhum bônus.
          if (atk.classId === "xama") {
            const r = classXamaElementalOnSkill(st, atk, skill.affinity, skill.type);
            if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
            if (r.mult!==1) res.damage=Math.round(res.damage*r.mult);
          }
          if (skill.type === "heal" || skill.type === "buff") {
            if (atk.classId==="clerigo") {
              const r=classClerigoOnSupport(st,atk);
              // Clérigo — Proteção Divina: quem recebe a cura/suporte fica
              // marcado como abençoado por 2 turnos (é ele quem a proteção
              // cobre quando um ataque o deixaria com ≤20% de HP).
              classClerigoMarkBlessed(st, atk.id, def.id);
              if(r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
              // B18: os stacks ficam no Clérigo (+1 DEF/+1 RES por stack, §2).
              const defStacks = (r as { def?: number }).def ?? 0;
              const resStacks = (r as { res?: number }).res ?? 0;
              if (defStacks > 0) get().applyCombatStatusEffect("def", atk.id, { sourceId: atk.id, stacks: defStacks, duration: 2, power: 1 });
              if (resStacks > 0) get().applyCombatStatusEffect("res", atk.id, { sourceId: atk.id, stacks: resStacks, duration: 2, power: 1 });
              // Aos 3 stacks, cura o alvo da habilidade (fração do corpo).
              if ((r.heal ?? 0) > 0) {
                const targetCh = get().characters[def.id];
                if (targetCh) {
                  const targetMaxHp = finalStats(targetCh).hp;
                  const healAmt = Math.floor(targetMaxHp * r.heal);
                  if (healAmt > 0) {
                    get().patchCharacter(def.id, { current: { ...targetCh.current, hp: Math.min(targetMaxHp, targetCh.current.hp + healAmt) } });
                    rejoinCombatAfterHeal(get, set, def.id);
                  }
                }
              }
            }
            if (atk.classId==="bardo") {
              const r=classBardoOnSupport(st,atk);
              if(r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
              // Bardo — Sinfonia: a área de influência é TODOS os aliados
              // (decisão do Jota, 11/12/2026). Quando o Bardo usa uma
              // habilidade de suporte, o stack (+1 em todos os atributos
              // por stack, efeitos com power: 1, duração 2 turnos, §2)
              // vai para todos os personagens aliados em combate — o
              // próprio Bardo incluído — não importa se a skill foi de
              // alvo único ou em área. Inimigos (combatEnemies) ficam fora.
              const bardoAllyIds = get().combatParticipants.filter((id) => Boolean(get().characters[id]));
              const attrs = r as { atk?: number; atkMgc?: number; def?: number; res?: number; agi?: number; int?: number };
              const bardoAttrs: [string, number | undefined][] = [
                ["atk", attrs.atk],
                ["atk_mgc", attrs.atkMgc],
                ["def", attrs.def],
                ["res", attrs.res],
                ["agi", attrs.agi],
                ["int", attrs.int],
              ];
              for (const allyId of bardoAllyIds) {
                for (const [effectId, value] of bardoAttrs) {
                  if ((value ?? 0) > 0) {
                    get().applyCombatStatusEffect(effectId, allyId, { sourceId: atk.id, stacks: value, duration: 2, power: 1 });
                  }
                }
              }
            }
            if (atk.classId==="buffer-healer") {
              const r=classBufferHealerOnSupport(st,atk);
              if(r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:r.note},...get().combatLog].slice(0,80)});
              // B18: o mult do retorno vale sobre a cura/buff (ver loop de efeitos).
              bufferHealerMult = r.mult ?? 1;
              // Ressonância Máxima (3 stacks, 2 turnos).
              if ((r as { maxima?: boolean }).maxima) {
                if (skill.type === "heal") {
                  const targetCh = get().characters[def.id];
                  if (targetCh) {
                    const targetMaxMp = finalStats(targetCh).mp;
                    const mpAmt = Math.floor(targetMaxMp * 0.05);
                    if (mpAmt > 0) {
                      get().patchCharacter(def.id, { current: { ...targetCh.current, mp: Math.min(targetMaxMp, targetCh.current.mp + mpAmt) } });
                    }
                  }
                } else if (skill.type === "buff") {
                  get().applyCombatStatusEffect("def", def.id, { sourceId: atk.id, stacks: 1, duration: 2, power: 1 });
                  get().applyCombatStatusEffect("res", def.id, { sourceId: atk.id, stacks: 1, duration: 2, power: 1 });
                }
              }
            }
          }

          if (atk.raceId === "vampiro") {
            const r = raceVampireOnSkill(st, atk);
            if (r.note) {
              set({
                combatPassiveState: st,
                combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: r.note }, ...get().combatLog].slice(0, 80),
              });
            }
          }
        }

        // Rita — Crônica Temporal: um aliado usou uma habilidade → +1
        // Crônica (máx. 6). Vale para skill comum ou de kit (id "kit:");
        // ataque básico não conta. A própria Rita não gera Crônica.
        if (
          "raceId" in atk &&
          (skill || (skillId && String(skillId).startsWith("kit:")))
        ) {
          const st = get();
          const ritaId = findRitaId(
            st.combatParticipants.map((id) => st.characters[id]),
          );
          if (ritaId && ritaId !== atk.id) {
            ritaOnAllySkillUsed(st.combatPassiveState, ritaId);
          }
        }

        const burnEffects = get().combatStatusEffects
          .filter((effect) => effect.targetId === def.id && effect.id === "burn");
        const burnMultiplier = burnEffects.reduce(
          (total, effect) =>
            total + effect.stacks * ((effect.power ?? 10) / 100),
          0,
        );
        if (res.hit && res.damage > 0 && burnMultiplier > 0) {
          res.damage = Math.max(1, Math.floor(res.damage * (1 + burnMultiplier)));
        }

        if (res.hit && parsedSkillCommands.some((command) => command.damage !== null)) {
          const commandDamage = parsedSkillCommands.reduce(
            (total, command) =>
              total + ([
                "heal", "recovery", "regeneration", "lifesteal",
                "clean", "strengthening", "defender", "agile",
                "atk", "atk_mgc", "def", "res", "int", "agi",
              ].includes(command.command)
                ? 0
                : command.damage ?? 0),
            0,
          );
          res.damage += commandDamage;
        }

        const lazuliBaseDamage = res.damage;
        let lazuliDeathDamage = 0;

        if (
          res.hit &&
          lazuliBaseDamage > 0 &&
          "raceId" in atk &&
          atk.raceId === "dragonoide"
        ) {
          const effects = get().combatStatusEffects;
          const mark = effects.find(
            (effect) =>
              effect.id === "draconic-mark" &&
              effect.targetId === def.id &&
              effect.sourceId === atk.id,
          );
          const furyAlreadyActive = effects.some(
            (effect) => effect.id === "dragon-fury" && effect.targetId === atk.id,
          );
          const existing = mark
            ? {
                sourceId: atk.id,
                targetId: def.id,
                stacks: mark.stacks,
                damageValues: [...(mark.damageValues ?? [])],
              }
            : null;
          const lazuli = registerLazuliHit({
            existing,
            sourceId: atk.id,
            targetId: def.id,
            finalDamage: lazuliBaseDamage,
            furyAlreadyActive,
          });
          lazuliDeathDamage = lazuli.deathDamage;

          let nextEffects = effects.filter(
            (effect) =>
              !(
                effect.id === "draconic-mark" &&
                effect.targetId === def.id &&
                effect.sourceId === atk.id
              ),
          );
          if (lazuli.mark) {
            nextEffects = [
              ...nextEffects,
              {
                id: "draconic-mark",
                targetId: def.id,
                sourceId: atk.id,
                stacks: lazuli.mark.stacks,
                duration: null,
                damageValues: lazuli.mark.damageValues,
              },
            ];
          }
          if (lazuli.triggerFury) {
            nextEffects = [
              ...nextEffects,
              {
                id: "dragon-fury",
                targetId: atk.id,
                sourceId: atk.id,
                stacks: 1,
                duration: null,
                // afinidade Fogo temporária (preserva original do personagem)
                power: 1,
              },
            ];
          }
          set({ combatStatusEffects: nextEffects });
          if (lazuli.note) {
            res.log.push({
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: lazuli.note.includes("Efeito da Morte")
                ? `${lazuli.note} contra ${def.name}.`
                : `Lazuli: ${def.name} recebe a Marca Dracônica (${lazuli.mark?.stacks ?? 0}/5).`,
            });
          }
          if (lazuli.triggerFury) {
            res.log.push({
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: `Lazuli — Fúria do Dragão: ${atk.name} recebe +2 em todos os atributos e afinidade Fogo temporária até o fim da batalha.`,
            });
          }
        }

        // O Efeito da Morte soma dano extra sem contar esse extra como uma nova marca.
        res.damage = lazuliBaseDamage + lazuliDeathDamage;

        if (defenderFallen && supportAction) {
          // Suporte em caído: nenhum dano entra, nem de comando da
          // skill ou Descontrole (ver guarda no início da rolagem).
          res.damage = 0;
        }

        if (res.hit && res.damage > 0) {
          if ("raceId" in def) {
            // Tank Muralha: 50% antes de applyDamage (qualquer fonte de dano no aliado)
            const positions = get().combatPositions;
            const defPos = positions[def.id] ?? null;
            const tankCandidates = Object.values(get().characters)
              // Domínio do Duelo: Tank de fora não assume dano de
              // quem está dentro (nem o de dentro assume o de fora).
              .filter((c) => c.classId === "tank" &&
                classDuelistaCanInteract(get().combatPassiveState, c.id, def.id))
              .map((c) => {
                const p = positions[c.id];
                return {
                  id: c.id,
                  hp: c.current.hp,
                  x: p?.x ?? 99,
                  y: p?.y ?? 99,
                };
              });
            const share = computeTankShare({
              damage: res.damage,
              defenderId: def.id,
              tanks: tankCandidates,
              defenderPos: defPos,
            });
            let damageToDef = share.damageToDef;
            let tankShare = share.tankShare;
            let tankIdShare: string | null = share.tankId;

            const hpBefore = def.current.hp;
            const applied = applyDamage(def, damageToDef, { paradoxo: ritaParadoxoOpts(get()) });
            {
              const dealt = Math.max(0, hpBefore - applied.ch.current.hp);
              const maxHp = "raceId" in def ? finalStats(def).hp : ((def as { stats?: { hp: number } }).stats?.hp ?? hpBefore);
              res.log.push({
                id: uid("lg"),
                at: Date.now(),
                kind: dealt > 0 ? "hit" : "miss",
                text: dealt > 0
                  ? def.name + " sofreu " + dealt + " de dano · HP " + hpBefore + " → " + applied.ch.current.hp + "/" + maxHp
                  : def.name + " nao perdeu HP (dano 0/bloqueado)",
              });
            }
            if (applied.survivedAt1 || applied.note) {
              res.log.push({
                id: uid("lg"),
                at: Date.now(),
                kind: "passive" as const,
                text: applied.note ?? `${def.name} permanece com 1 HP (Criação Indesejada).`,
              });
            }
            if ((applied as { stunnedNotDead?: boolean }).stunnedNotDead) {
              get().applyCombatStatusEffect("stun", def.id, { duration: 2, sourceId: atk.id });
            }
            {
              const maxHp = finalStats(def).hp;
              const note = raceAfterDamageTaken(
                get().combatPassiveState,
                def,
                maxHp,
                hpBefore,
                applied.ch.current.hp,
              );
              if (note) {
                res.log.push({
                  id: uid("lg"),
                  at: Date.now(),
                  kind: "passive" as const,
                  text: `${def.name}: ${note}`,
                });
                set({ combatPassiveState: get().combatPassiveState });
              }
              if ("raceId" in def && def.raceId === "umbral") {
                const umbralNote = raceUmbralCheckForm(
                  get().combatPassiveState,
                  applied.ch,
                  maxHp,
                  hpBefore,
                  applied.ch.current.hp,
                );
                if (umbralNote) {
                  res.log.push({
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "passive" as const,
                    text: `${def.name}: ${umbralNote}`,
                  });
                  set({ combatPassiveState: get().combatPassiveState });
                }
              }
            }
            
            
            {
              const mirNote = (res.notes || []).find((n) => String(n).startsWith("MIRROR_REFLECT:"));
              if (mirNote && atk && "raceId" in atk) {
                const amt = Math.max(1, parseInt(String(mirNote).split(":")[1], 10) || 1);
                const appliedM = applyDamage(atk, amt, { paradoxo: ritaParadoxoOpts(get()) });
                get().patchCharacter(atk.id, { current: appliedM.ch.current });
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: def.name+": Espelho devolve "+amt+" em "+atk.name });
              }
            }
            if ("raceId" in def && def.raceId === "kitsune") {
              const kt = raceKitsuneOnDamageTaken(get().combatPassiveState, applied.ch, Math.max(0, hpBefore - applied.ch.current.hp));
              for (const n of kt.notes) res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: def.name+": "+n });
              if (kt.releaseDamage > 0) {
                const enemies = get().combatParticipants.filter((pid) => {
                  if (pid === def.id) return false;
                  const en = get().combatEnemies[pid];
                  const ch = get().characters[pid];
                  // inimigos de combate OU personagens do "outro lado" simplificado: todos com hp>0 que não sejam a kitsune
                  if (en && en.current.hp > 0) return true;
                  if (ch && ch.current.hp > 0 && ch.id !== def.id) {
                    // se for combate PvE, combatEnemies cobre; em PvP hit nos outros participantes exceto aliados próximos é difícil — usa enemies map
                    return false;
                  }
                  return false;
                });
                const list = enemies.length ? enemies : Object.keys(get().combatEnemies).filter((pid) => (get().combatEnemies[pid]?.current.hp ?? 0) > 0);
                if (list.length) {
                  const each = Math.max(1, Math.floor(kt.releaseDamage / list.length));
                  for (const pid of list) {
                    const en = get().combatEnemies[pid];
                    if (en) {
                      const nh = Math.max(0, en.current.hp - each);
                      /* remoção não necessária: o HP é atualizado abaixo */;
                      set({
                        combatEnemies: {
                          ...get().combatEnemies,
                          [pid]: { ...en, current: { ...en.current, hp: nh } },
                        },
                      });
                      res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: def.name+": Cauda → "+en.name+" -"+each });
                    }
                  }
                } else {
                  res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: def.name+": Caudas liberam "+kt.releaseDamage+" (sem alvos)" });
                }
              }
              set({ combatPassiveState: get().combatPassiveState });
            }
            if ("raceId" in def && def.raceId === "doppelganger") {
              const dnote = raceDoppelCheckDesperation(get().combatPassiveState, applied.ch, finalStats(applied.ch).hp);
              if (dnote) res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: def.name+": "+dnote });
            }

            get().patchCharacter(def.id, { current: applied.ch.current });
            // Paladino / Domador / Marionete share
            {
              const st = get().combatPassiveState;
              const dealt = Math.max(0, (typeof hpBefore==="number"?hpBefore:0) - applied.ch.current.hp);
              for (const pid of get().combatParticipants) {
                const pc = get().characters[pid];
                if (!pc || pc.current.hp<=0) continue;
                // Domínio do Duelo: Juramento de fora não assume
                // dano de quem está dentro (nem vice-versa).
                if (pc.classId==="paladino" && classDuelistaCanInteract(st, pid, def.id)) {
                  const sh = classPaladinoShareDamage(st, pid, def.id, dealt);
                  if (sh.share>0) {
                    const p2 = applyDamage(pc, sh.share, { paradoxo: ritaParadoxoOpts(get()) });
                    get().patchCharacter(pid,{current:p2.ch.current});
                    // B7: o dano é transferido — devolve a parcela ao aliado,
                    // limitada ao HP que ele tinha antes do golpe.
                    const allyNow = get().characters[def.id];
                    if (allyNow) {
                      const healedHp = Math.min(hpBefore, allyNow.current.hp + sh.share);
                      if (healedHp > allyNow.current.hp) {
                        get().patchCharacter(def.id, { current: { ...allyNow.current, hp: healedHp } });
                      }
                    } else {
                      const enemyNow = get().combatEnemies[def.id];
                      if (enemyNow) {
                        const healedHp = Math.min(hpBefore, enemyNow.current.hp + sh.share);
                        if (healedHp > enemyNow.current.hp) {
                          set({
                            combatEnemies: {
                              ...get().combatEnemies,
                              [def.id]: { ...enemyNow, current: { ...enemyNow.current, hp: healedHp } },
                            },
                          });
                        }
                      }
                    }
                    res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+" assume "+sh.share+" (Juramento)"});
                    if (sh.note) res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": "+sh.note});
                    // Paladino Estado Sagrado: +3 DEF/+3 RES por 4 turnos (§2).
                    if (sh.note && sh.note.includes("Estado Sagrado")) {
                      get().applyCombatStatusEffect("def", pid, { sourceId: pid, stacks: 1, duration: 4, power: 3 });
                      get().applyCombatStatusEffect("res", pid, { sourceId: pid, stacks: 1, duration: 4, power: 3 });
                      res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": Estado Sagrado — +3 DEF/+3 RES (4 turnos)"});
                    }
                  }
                }
                if (pc.classId==="domador" && pid===def.id) {
                  // Laço Bestial por rank (12/12/2026): a fera tem HP
                  // próprio (rank escolhido pelo mestre) e assume 20%
                  // do dano que o Domador sofreu — a parcela sai do HP
                  // dela e é devolvida ao Domador, limitada ao HP de
                  // antes do golpe (ele fica com os outros 80%; padrão
                  // Paladino/Marionete). Se a parcela zerar o HP da
                  // fera, a Fúria de Domador ativa (3 turnos) aqui mesmo.
                  const sh = classDomadorShareDamage(st, pid, dealt);
                  if (sh.share>0) {
                    const domNow = get().characters[pid];
                    if (domNow && domNow.current.hp>0) {
                      const healedHp = Math.min(hpBefore, domNow.current.hp + sh.share);
                      if (healedHp > domNow.current.hp) {
                        get().patchCharacter(pid, { current: { ...domNow.current, hp: healedHp } });
                      }
                    }
                    set({ combatPassiveState: st });
                    res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": Laço Bestial — fera rank "+sh.rank+" assume "+sh.share+" de dano (20% do dano recebido) · HP da fera "+sh.beastHp+"/"+sh.beastMaxHp});
                    if (sh.beastLost) {
                      const fury = classDomadorOnCreatureDefeated(st, pid);
                      if (fury.activated) {
                        set({ combatPassiveState: st });
                        res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": "+(fury.note||"Fúria de Domador")+" — a fera foi derrotada"});
                      }
                    }
                  }
                }
                if (pc.classId==="mestre-de-marionetes" && pid===def.id) {
                  // Fios do Destino (12/12/2026, refinamento do Jota): a
                  // Marionete tem HP próprio por rank (% do HP máximo
                  // do Mestre, ceil; padrão D) e
                  // o dano DIVIDE — ¾ no Mestre, ¼ no HP da Marionete
                  // (parcela devolvida ao Mestre, limitada ao HP de antes
                  // do golpe; padrão Paladino/Domador). Substitui a
                  // transferência de 20% ao alvo vinculado. Se a parcela
                  // zerar o HP da Marionete, a Sombraneco desbloqueia
                  // aqui mesmo; com a Marionete caída, sem divisão.
                  if (!st.entries.some((e) => e.characterId === pid && e.id === "class:marionete:fio")) {
                    // Combate que não semeou no início (ex.: world-boss):
                    // a Marionete entra cheia no primeiro dano.
                    classMarioneteCombatStart(st, pc, finalStats(pc).hp);
                  }
                  const sh = classMarioneteAbsorbDamage(st, pid, dealt);
                  if (sh.share>0) {
                    const masterNow = get().characters[pid];
                    if (masterNow && masterNow.current.hp>0) {
                      const healedHp = Math.min(hpBefore, masterNow.current.hp + sh.share);
                      if (healedHp > masterNow.current.hp) {
                        get().patchCharacter(pid, { current: { ...masterNow.current, hp: healedHp } });
                      }
                    }
                    set({ combatPassiveState: st });
                    res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": Fios do Destino — Marionete rank "+sh.rank+" absorve "+sh.share+" de dano (¼) · HP da Marionete "+sh.puppetHp+"/"+sh.puppetMaxHp});
                    if (sh.puppetLost) {
                      const lost = classMarioneteOnPuppetLost(st, pid);
                      if (lost.unlocked) {
                        set({ combatPassiveState: st });
                        res.log.push({id:uid("lg"),at:Date.now(),kind:"passive" as const,text:pc.name+": perdeu a Marionete — "+(lost.note||"Marionete Sombraneco desbloqueada")});
                      }
                    }
                  }
                }
              }
            }

            if (tankIdShare && tankShare > 0) {
              const tank = get().characters[tankIdShare];
              if (tank) {
                // Muralha: a parcela assumida é dano que o Tank RECEBE — vale
                // a redução pelo HP atual dele, antes de sofrer a parcela.
                // Ordem: primeiro a divisão (50% do dano que chegaria no
                // aliado), depois a redução do Tank sobre a parte dele. A
                // parte do aliado não é reduzida (ele não é Tank) e a parcela
                // do Tank não volta a ser dividida — cada redução vale uma
                // única vez, sobre o dano que cada um recebe.
                const tankMult = classTankDamageTakenMult(tank, finalStats(tank).hp);
                const reducedShare = Math.round(tankShare * tankMult);
                const tankApplied = applyDamage(tank, reducedShare, { paradoxo: ritaParadoxoOpts(get()) });
                get().patchCharacter(tankIdShare, { current: tankApplied.ch.current });
                res.log.push({
                  id: uid("lg"),
                  at: Date.now(),
                  kind: "passive" as const,
                  text: tankMult !== 1
                    ? `${tank.name} (Muralha) assume ${reducedShare} de dano de ${def.name} (${tankShare} reduzido — HP < ${tankMult === 0.25 ? "25" : "50"}%)`
                    : `${tank.name} (Muralha) assume ${tankShare} de dano de ${def.name}`,
                });
              }
            }

            // Vampiro: lifesteal 50% só com Blood máx + alvo sangrando (sobre dano total)
            if ("raceId" in atk && atk.raceId === "vampiro") {
              const bleeding = get().combatStatusEffects.some(
                (e) => e.targetId === def.id && e.id === "bleeding" && e.stacks > 0,
              );
              const mult = raceVampireLifestealMult(get().combatPassiveState, atk.id, bleeding);
              if (mult > 0) {
                const heal = Math.ceil(res.damage * mult);
                const maxHp = finalStats(atk).hp;
                const cur = get().characters[atk.id];
                if (cur) {
                  get().patchCharacter(atk.id, {
                    current: {
                      ...cur.current,
                      hp: Math.min(maxHp, cur.current.hp + heal),
                    },
                  });
                  res.log.push({
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "passive" as const,
                    text: `${atk.name}: Blood Hugh rouba ${heal} HP (requer sangramento)`,
                  });
                }
              }
            }

            if (res.applyBlind) {
              get().applyCombatStatusEffect("blind", def.id, { duration: 1, sourceId: atk.id });
            }

            // Alquimista: veneno e atordoamento no defensor.
            if (res.applyPoison) {
              get().applyCombatStatusEffect("poison", def.id, { duration: 2, sourceId: atk.id });
            }
            if (res.applyStun) {
              get().applyCombatStatusEffect("stun", def.id, { duration: 1, sourceId: atk.id });
            }

            // Cryomante — Coração Glacial: 3 Congelamentos → Congelado 1 turno.
            // A janela sem novo Congelamento é marcada na entrada
            // class:cryomante:resfriado (3 ticks no início dos turnos do alvo:
            // desativa no início do 3º turno dele — o Resfriado ainda cobre
            // esse turno, e o próximo turno do Cryomante só chega depois que
            // ele expira, então não há brecha nem turno extra bloqueado). O
            // efeito Resfriado em si (−2 AGI, 2 turnos) é aplicado em
            // nextTurn, ao fim do Congelamento. Enquanto a entrada estiver
            // ativa, o corpo não acumula novos Congelamentos.
            if (res.applyFreeze) {
              get().applyCombatStatusEffect("freeze", def.id, { duration: 1, sourceId: atk.id });
              const st = get().combatPassiveState;
              if (!st.entries.some((e) => e.characterId === def.id && e.id === "class:cryomante:resfriado")) {
                st.entries.push({ id: "class:cryomante:resfriado", characterId: def.id, origin: "class", name: "Resfriado", stacks: 0, maxStacks: 1, turnsRemaining: 3, active: true, meta: {} });
                set({ combatPassiveState: st });
              }
            }

            // Mago: ao consumir o Octagrama, restaura 100% do MP.
            if (res.restoreMp && "raceId" in atk && atk.classId === "mago") {
              const magoNow = get().characters[atk.id];
              if (magoNow) {
                const maxMp = finalStats(magoNow).mp;
                get().patchCharacter(atk.id, {
                  current: { ...magoNow.current, mp: maxMp },
                });
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Octagrama Arcano — MP restaurado` });
              }
            }

            // Mago: ao consumir o Octagrama, o visual é só o efeito da
            // afinidade do próprio Mago (decisão do Jota, 11/12/2026) —
            // sem duração, sem debuff mecânico. Vai para o log visível
            // como o espetáculo do Octagrama (mesmo padrão da entrada
            // de MP restaurado acima).
            if (res.magoVisualEffects?.length) {
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Octagrama Arcano — ${res.magoVisualEffects.join(", ")}` });
            }

            // Druida — Comunhão Natural: aos 3 stacks de Natureza, cura 10%
            // do HP máx + 10% do MP máx do Druida e +2 INT por 2 turnos
            // (status "int" com power 2 — mesmo padrão do Bardo, que usa
            // power 1 para +1; §2). Vai para o log visível como as outras
            // notas de passiva.
            if (res.druidaComunhao && "raceId" in atk && atk.classId === "druida") {
              const druidaNow = get().characters[atk.id];
              if (druidaNow) {
                const maxHp = finalStats(druidaNow).hp;
                const maxMp = finalStats(druidaNow).mp;
                get().patchCharacter(atk.id, {
                  current: {
                    ...druidaNow.current,
                    hp: Math.min(maxHp, druidaNow.current.hp + Math.floor(maxHp * 0.10)),
                    mp: Math.min(maxMp, druidaNow.current.mp + Math.floor(maxMp * 0.10)),
                  },
                });
                get().applyCombatStatusEffect("int", atk.id, { sourceId: atk.id, stacks: 1, duration: 2, power: 2 });
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Comunhão com a Natureza — +10% HP, +10% MP, +2 INT (2 turnos)` });
              }
            }

            {
              const st = get().combatPassiveState;
              const maybe = raceDoppelTryRestore(st, get().characters[def.id] ?? applied.ch);
              if (maybe) {
                get().patchCharacter(def.id, {
                  raceId: maybe.restored.raceId,
                  classId: maybe.restored.classId,
                  affinityId: maybe.restored.affinityId,
                  allocated: maybe.restored.allocated,
                  current: maybe.restored.current,
                  skills: maybe.restored.skills,
                });
                set({
                  combatPassiveState: st,
                  combatLog: [{
                    id: uid("lg"),
                    at: Date.now(),
                    kind: "passive" as const,
                    text: maybe.note,
                  }, ...get().combatLog].slice(0, 80),
                });
              }
            }
          } else {
            const enemy = get().combatEnemies[s.defenderId!];
            if (enemy) {
              set({
                combatEnemies: {
                  ...get().combatEnemies,
                  [enemy.id]: {
                    ...enemy,
                    current: { ...enemy.current, hp: Math.max(0, enemy.current.hp - res.damage) },
                  },
                },
              });
              // Cryomante — Coração Glacial no inimigo (PvE): mesmo consumo
              // do ramo de personagem — freeze 1 turno + janela de Resfriado
              // (3 ticks; ver o comentário no ramo de personagem).
              if (res.applyFreeze) {
                get().applyCombatStatusEffect("freeze", enemy.id, { duration: 1, sourceId: atk.id });
                const st = get().combatPassiveState;
                if (!st.entries.some((e) => e.characterId === enemy.id && e.id === "class:cryomante:resfriado")) {
                  st.entries.push({ id: "class:cryomante:resfriado", characterId: enemy.id, origin: "class", name: "Resfriado", stacks: 0, maxStacks: 1, turnsRemaining: 3, active: true, meta: {} });
                  set({ combatPassiveState: st });
                }
              }

              // Mago: no PvE o restoreMp e o visual do Octagrama eram
              // descartados neste ramo (só o freeze era consumido) — mesmo
              // consumo do ramo de personagem.
              if (res.restoreMp && "raceId" in atk && atk.classId === "mago") {
                const magoNow = get().characters[atk.id];
                if (magoNow) {
                  const maxMp = finalStats(magoNow).mp;
                  get().patchCharacter(atk.id, {
                    current: { ...magoNow.current, mp: maxMp },
                  });
                  res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Octagrama Arcano — MP restaurado` });
                }
              }
              if (res.magoVisualEffects?.length) {
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Octagrama Arcano — ${res.magoVisualEffects.join(", ")}` });
              }

              // Druida — Comunhão Natural no inimigo (PvE): mesmo consumo
              // do ramo de personagem — cura 10% HP/MP + +2 INT (2 turnos).
              if (res.druidaComunhao && "raceId" in atk && atk.classId === "druida") {
                const druidaNow = get().characters[atk.id];
                if (druidaNow) {
                  const maxHp = finalStats(druidaNow).hp;
                  const maxMp = finalStats(druidaNow).mp;
                  get().patchCharacter(atk.id, {
                    current: {
                      ...druidaNow.current,
                      hp: Math.min(maxHp, druidaNow.current.hp + Math.floor(maxHp * 0.10)),
                      mp: Math.min(maxMp, druidaNow.current.mp + Math.floor(maxMp * 0.10)),
                    },
                  });
                  get().applyCombatStatusEffect("int", atk.id, { sourceId: atk.id, stacks: 1, duration: 2, power: 2 });
                  res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Comunhão com a Natureza — +10% HP, +10% MP, +2 INT (2 turnos)` });
                }
              }
            }
          }
        }

        // Alquimista Sombrio — Corrosão Profana: o resolver consumiu 1
        // da contagem armada pelo veneno neste acerto; aqui a Corrosão
        // entra no defensor (2 turnos, −4 HP/turno no início do turno
        // dele, não removível por limpeza). Fora do bloco de dano para
        // valer também em acerto com dano 0 e nos dois ramos (PvP/PvE).
        // Antes do loop de efeitos da skill: se este golpe reenvenenar,
        // a contagem é renovada para 2 depois do consumo.
        if (res.hit && res.applyCorrosao) {
          const appliedCor = get().applyCombatStatusEffect("corrosao", def.id, {
            duration: 2,
            sourceId: res.corrosaoSourceId ?? atk.id,
          });
          if (appliedCor) {
            res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name} está Corroído — −4 HP/turno por 2 turnos (não sai na limpeza)` });
          }
        }

        // Ilusionista — Inversão Sensorial + Mundo Invertido: o acerto
        // aplica/renova a inversão no defensor (2 turnos; movimento
        // espelhado no moveCombatParticipant). Só 1 alvo por
        // Ilusionista: se ele tinha outro alvo invertido, a inversão
        // dele sai (só se a fonte ainda for este Ilusionista — outro
        // Ilusionista pode ter assumido aquele alvo). Com o Mundo
        // Invertido (4º inimigo diferente em diante), a instância
        // entra com power 1 e a troca de atributos vale na conta de
        // combate (applyCombatStatusStats) enquanto a inversão durar;
        // expiração/limpeza do efeito encerra a troca junto. Fora do
        // bloco de dano, mesmo padrão da Corrosão acima (vale em acerto
        // com dano 0 e nos dois ramos PvP/PvE). Se a aplicação for
        // bloqueada (imunidade de limpeza, reação de raça), o acerto
        // ainda contou para os 4 inimigos e o alvo anterior mantém a
        // inversão até expirar.
        if (res.hit && res.applyInversao && "raceId" in atk && atk.classId === "ilusionista") {
          const appliedInv = get().applyCombatStatusEffect("inversao", def.id, {
            duration: 2,
            sourceId: atk.id,
            power: res.mundoInvertido ? 1 : 0,
          });
          if (appliedInv) {
            const replacedId = res.replacedInversaoTargetId;
            if (replacedId && replacedId !== def.id) {
              const replacedEffect = get().combatStatusEffects.find(
                (e) => e.id === "inversao" && e.targetId === replacedId,
              );
              if (replacedEffect && replacedEffect.sourceId === atk.id) {
                get().removeCombatStatusEffect("inversao", replacedId);
                const replacedName =
                  get().characters[replacedId]?.name ??
                  get().combatEnemies[replacedId]?.name ??
                  replacedId;
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${replacedName} não está mais invertido (a Inversão Sensorial passou para ${def.name})` });
              }
            }
            res.log.push({
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: res.mundoInvertido
                ? `${def.name} está Invertido — movimento espelhado e atributos trocados (ATK↔DEF, ATK MGC↔RES, AGI↔INT) por 2 turnos (Mundo Invertido)`
                : `${def.name} está Invertido — movimento espelhado por 2 turnos`,
            });
          }
        }

        // Cavaleiro — Investida Montada: empurrão + colisão (decisão do
        // Jota, 11/12/2026). Ao acertar com a Investida armada, o alvo é
        // empurrado 1 casa PARA LONGE do Cavaleiro. OBSTÁCULO NÃO conta
        // como colisão: borda da arena ou aliado atrás do alvo só
        // bloqueiam o empurrão, sem dano adicional. Só outro INIMIGO na
        // casa de destino causa colisão — o alvo não sai do lugar e ambos
        // sofrem 20% do ATK do Cavaleiro (collisionDamage do resolver).
        // "Inimigo" aqui: quem está em combatEnemies ou, no PvP (alvo
        // personagem), outro personagem que não o Cavaleiro. Alvo já
        // derrotado pelo golpe não é empurrado.
        if (res.hit && res.cavaleiroInvestida && "raceId" in atk && atk.classId === "cavaleiro") {
          const defNow = get().characters[def.id] ?? get().combatEnemies[def.id];
          if (defNow && defNow.current.hp > 0) {
            const positions = get().combatPositions;
            const occupants = get().combatParticipants
              .filter((pid) => pid !== atk.id && pid !== def.id && positions[pid])
              .map((pid) => {
                const ch = get().characters[pid];
                const en = get().combatEnemies[pid];
                const hp = ch?.current.hp ?? en?.current.hp ?? 1;
                return {
                  id: pid,
                  x: positions[pid].x,
                  y: positions[pid].y,
                  hp,
                  enemy: Boolean(en) || ("raceId" in def && Boolean(ch)),
                };
              })
              .filter((o) => o.hp > 0);
            const push = classCavaleiroInvestidaPush(
              positions[atk.id],
              positions[def.id],
              occupants,
              ARENA_COLS,
              ARENA_ROWS,
            );
            if (push.pushed && push.to) {
              set({
                combatPositions: { ...get().combatPositions, [def.id]: push.to },
              });
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Investida empurra ${def.name} 1 casa para longe` });
            } else if (push.collisionId) {
              const other = get().characters[push.collisionId] ?? get().combatEnemies[push.collisionId];
              const amt = res.cavaleiroInvestida.collisionDamage;
              if (other && amt > 0) {
                for (const victimId of [def.id, push.collisionId]) {
                  const victimCh = get().characters[victimId];
                  if (victimCh) {
                    const appliedC = applyDamage(victimCh, amt, { paradoxo: ritaParadoxoOpts(get()) });
                    get().patchCharacter(victimId, { current: appliedC.ch.current });
                  } else {
                    const victimEn = get().combatEnemies[victimId];
                    if (victimEn) {
                      set({
                        combatEnemies: {
                          ...get().combatEnemies,
                          [victimId]: { ...victimEn, current: { ...victimEn.current, hp: Math.max(0, victimEn.current.hp - amt) } },
                        },
                      });
                    }
                  }
                }
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Investida — ${def.name} colide com ${other.name}; ambos sofrem ${amt} de dano (20% do ATK)` });
              }
            } else if (push.blocked === "edge" || push.blocked === "ally") {
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: Investida — ${def.name} não é empurrado (${push.blocked === "edge" ? "borda da arena" : "aliado atrás"}); obstáculo não conta como colisão` });
            }
          }
        }

        // NORMAL_COMBAT_EXPLOSION_TRIGGER: resolvido pelo fim da duração em nextTurn.

        // LIFESTEAL_ACTIVE_NORMAL_COMBAT
        if (res.hit && res.damage > 0) {
          const activeLifesteal = get().combatStatusEffects.find(
            (effect) => effect.id === "lifesteal" && effect.targetId === atk.id
          );
          if (activeLifesteal) {
            const character = get().characters[atk.id];
            if (character) {
              const maxHp = finalStats(character).hp;
              const percent = Math.max(1, Math.min(100, activeLifesteal.power ?? 10));
              const healing = Math.ceil(lazuliBaseDamage * percent / 100);
              get().patchCharacter(atk.id, {
                current: {
                  ...character.current,
                  hp: Math.min(maxHp, character.current.hp + healing),
                },
              });
            }
          }
        }

        /* SKILL_EFFECTS_NORMAL_COMBAT */
        /* SKILL_RECOVERY_AND_CLEAN */
        const commandEffects: NonNullable<typeof skill>["effects"] =
          parsedSkillCommands.map((command) => {
            const effectId = command.operation ?? command.command;
            return {
              effectId,
              stacks: command.stacks,
              percent: command.percent ?? undefined,
              duration: command.duration ?? undefined,
              chance: 100,
              target: [
                "heal", "recovery", "regeneration", "lifesteal",
                "clean", "strengthening", "defender", "agile",
                "atk", "atk_mgc", "def", "res", "int", "agi",
              ].includes(effectId) ? "attacker" : "defender",
            };
          });

        const runtimeEffects = [...(skill?.effects ?? []), ...(commandEffects ?? [])];
        const appliesWithoutHit =
          skill?.type === "buff" ||
          skill?.type === "heal" ||
          parsedSkillCommands.some((command) =>
            ["heal", "recovery", "regeneration", "lifesteal", "clean",
             "strengthening", "defender", "agile", "atk", "atk_mgc",
             "def", "res", "int", "agi"].includes(command.command)
          );

        if (runtimeEffects.length && (res.hit || appliesWithoutHit)) {
          for (const effect of runtimeEffects) {
            if (!effect.effectId) continue;
            const definition = STATUS_EFFECTS[effect.effectId];
            if (!definition) continue;

            const chance = Math.max(0, Math.min(100, effect.chance ?? 100));
            if (Math.random() * 100 >= chance) continue;

            const isSelfTarget = effect.target === "attacker";
            const canApplyOnMiss =
              isSelfTarget ||
              (!effect.target && (skill?.type === "buff" || skill?.type === "heal"));

            if (!res.hit && !canApplyOnMiss) continue;

            const targetId = isSelfTarget ? atk.id : def.id;

            if (effect.effectId === "heal") {
              const character = get().characters[targetId];
              if (character) {
                const maxHp = finalStats(character).hp;
                const percent = normalizeSkillPercent(effect.percent ?? effect.stacks, 10);
                const seal = raceHealReceivedMult(get().combatPassiveState, targetId);
                const rawHeal = Math.ceil(maxHp * percent / 100);
                // B18 Buffer-Healer: o mult da Ressonância vale sobre a cura.
                const healAmt = Math.max(0, Math.floor(rawHeal * seal.mult * bufferHealerMult));
                get().patchCharacter(targetId, {
                  current: {
                    ...character.current,
                    hp: Math.min(maxHp, character.current.hp + healAmt),
                  },
                });
                // Cura que levanta o caído o coloca de volta na
                // batalha (0 HP não participa — Jota, 12/12/2026).
                rejoinCombatAfterHeal(get, set, targetId);
                if (seal.note && healAmt < rawHeal) {
                  set({
                    combatLog: [{
                      id: uid("lg"),
                      at: Date.now(),
                      kind: "passive" as const,
                      text: `${character.name}: ${seal.note}`,
                    }, ...get().combatLog].slice(0, 80),
                  });
                }
              }
              continue;
            }
            if (effect.effectId === "clean") {
              // Corrosão Profana: a Corrosão NÃO sai na limpeza de debuff.
              const removable = get().combatStatusEffects.filter((entry) =>
                entry.targetId === targetId &&
                entry.id !== "clean" &&
                entry.id !== "corrosao" &&
                STATUS_EFFECTS[entry.id]?.category === "debuff"
              );
              for (const entry of removable) {
                get().removeCombatStatusEffect(entry.id, targetId);
              }
              get().applyCombatStatusEffect("clean", targetId, {
                sourceId: atk.id,
                stacks: 1,
                duration: effect.duration ?? 1,
              });
              continue;
            }

            if (effect.effectId === "lifesteal") {
              get().applyCombatStatusEffect("lifesteal", targetId, {
                sourceId: atk.id,
                stacks: 1,
                duration: effect.duration ?? skill?.duration ?? 1,
              });
              const currentEffects = get().combatStatusEffects;
              set({
                combatStatusEffects: currentEffects.map((entry) =>
                  entry.id === "lifesteal" && entry.targetId === targetId
                    ? { ...entry, power: normalizeSkillPercent(effect.percent ?? effect.stacks, 10) }
                    : entry
                ),
              });
              continue;
            }

            // B18 Buffer-Healer: o mult da Ressonância vale sobre o buff —
            // só para efeitos de atributo, com o valor original como piso.
            const statBuffIds = ["atk", "atk_mgc", "def", "res", "int", "agi", "strengthening", "defender", "agile"];
            const buffStacks = effect.stacks == null || bufferHealerMult === 1 || !statBuffIds.includes(effect.effectId)
              ? effect.stacks
              : Math.max(effect.stacks, Math.round(effect.stacks * bufferHealerMult));
            const appliedEffect = get().applyCombatStatusEffect(effect.effectId, targetId, {
              sourceId: atk.id,
              stacks: buffStacks,
              duration: effect.duration ?? skill?.duration,
              power: effect.percent == null
                ? undefined
                : normalizeSkillPercent(effect.percent),
            });

            // Alquimista Sombrio — Corrosão Profana (decisão do Jota,
            // 11/12/2026: o veneno vem de TODAS as skills dele):
            // qualquer skill dele que envenene o defensor arma os
            // próximos 2 ataques bem-sucedidos contra ele para
            // aplicarem Corrosão. O golpe que envenena não consome a
            // contagem (o consumo é no resolver, que já rodou).
            if (
              appliedEffect &&
              effect.effectId === "poison" &&
              !isSelfTarget &&
              "raceId" in atk &&
              atk.classId === "alquimista-sombrio"
            ) {
              const arm = classAlquimistaSombrioOnPoison(get().combatPassiveState, atk, targetId);
              if (arm.armed && arm.note) {
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name}: ${arm.note}` });
              }
            }


            if (["recovery", "regeneration"].includes(effect.effectId)) {
              const currentEffects = get().combatStatusEffects;
              set({
                combatStatusEffects: currentEffects.map((entry) =>
                  entry.id === effect.effectId && entry.targetId === targetId
                    ? { ...entry, power: normalizeSkillPercent(effect.percent ?? effect.stacks, 10) }
                    : entry
                ),
              });
            }
          }
        }

        // Duelista — Domínio do Duelo: a resolução do Domínio
        // (promoção do Clone, vitória, derrota, abertura) pode
        // impedir o encerramento automático do combate — ex.: no
        // PvP sem inimigos, a primeira queda encerraria tudo, mas
        // com Clone/Domínio a luta continua. Ver bloco de abate e
        // resolução logo abaixo.
        let duelistaSuppressFinish = false;
        let duelistaRemovalId: string | null = null;

        const defeatedCharacter = get().characters[def.id];
        const defeatedEnemy = get().combatEnemies[def.id];

        // Só conta como queda quem estava vivo no início da
        // rolagem: suporte em caído que continua com 0 HP não
        // re-dispara o bloco de abate nem o fim de combate.
        const defeatedId = defenderFallen
          ? null
          : defeatedCharacter && defeatedCharacter.current.hp <= 0
            ? def.id
            : defeatedEnemy && defeatedEnemy.current.hp <= 0
              ? def.id
              : null;

        if (defeatedId) {
          {
            const killer = get().characters[atk.id];
            const st = get().combatPassiveState;
            // Necromante — Servos da Morte (12/12/2026): cadáver de
            // inimigo/personagem caído fica registrado como revivível
            // (Servo com 3 Almas ou aliado com 15); Servo derrotado de
            // novo NÃO vira cadáver nem rende Alma ao Ceifador/
            // Necromante (ele já é um morto-vivo) — ele se desfaz,
            // sai do registro e libera a vaga dos 3 Servos.
            // Invocador (12/12/2026): invocação derrotada segue o
            // mesmo padrão — some, libera a vaga (1 ativa) e não
            // vira cadáver nem rende Alma; stacks e "anterior" do
            // Vínculo ficam como estão.
            // Artífice (12/12/2026): projeto destruído idem — some,
            // libera o tier para refazer e não vira cadáver nem
            // rende Alma; o progresso "completado" fica.
            // Duelista — Domínio do Duelo (12/12/2026): Clone caído
            // some como temporário (sem cadáver/Alma) e o Original
            // continua — dentro do Domínio, o duelo segue só com
            // ele (1 Clone por ativação: não cria outro até fechar).
            // Original caído com Clone vivo: o Clone vira o
            // Original — o personagem do Duelista continua em
            // combate com atributos normais (os dele), vitais
            // proporcionais aos do Clone sobrevivente (fração de
            // HP/MP/EST/SAN dele sobre os máximos normais, HP mín.
            // 1) e na casa do Clone; a entidade Clone some. Vale
            // dentro e fora do Domínio. Original caído sem Clone
            // (ou Clone caído com Original já caído) com Domínio
            // aberto = derrota no Domínio: EST zerado, fora de
            // combate e vulnerável, stacks resetados, capacidade
            // não aumenta. Promoção/derrota só neste bloco de abate
            // do rollCombat — morte por contra-ataque, DoT de início
            // de turno, espelho ou dano de kit em área não promove
            // (mesmo limite dos temporários).
            const defeatedIsClone =
              defeatedCharacter?.classId === CLONE_CLASS_ID ||
              classDuelistaIsClone(st, defeatedId);
            let duelistaPromoted = false;
            if (defeatedIsClone) {
              const cloneOwnerId = classDuelistaCloneOwner(st, defeatedId);
              const owner = cloneOwnerId ? get().characters[cloneOwnerId] : null;
              if (owner && owner.current.hp > 0) {
                duelistaSuppressFinish = true;
              } else if (cloneOwnerId && owner && classDuelistaDomain(st, cloneOwnerId)) {
                classDuelistaCloseDomain(st, owner, "defeat");
                get().patchCharacter(cloneOwnerId, {
                  current: { ...owner.current, est: 0 },
                });
                set({
                  combatPassiveState: st,
                  combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${owner.name} perdeu o Domínio do Duelo — EST zerado, fora de combate e vulnerável. Stacks resetados.` }, ...get().combatLog].slice(0, 80),
                });
              }
            } else if (defeatedCharacter?.classId === "duelista") {
              const cloneId = classDuelistaClone(st, defeatedId);
              const clone = cloneId ? get().characters[cloneId] : null;
              if (cloneId && clone && clone.current.hp > 0) {
                const ownerStats = finalStats(defeatedCharacter);
                const cloneStats = finalStats(clone);
                const proportional = (cur: number, cloneMax: number, ownerMax: number) =>
                  Math.min(ownerMax, Math.round((cloneMax > 0 ? cur / cloneMax : 0) * ownerMax));
                classDuelistaRemoveClone(st, cloneId);
                const characters = { ...get().characters };
                const npcs = { ...get().npcs };
                delete characters[cloneId];
                delete npcs[cloneId];
                const combatMovement = { ...get().combatMovement };
                delete combatMovement[cloneId];
                const clonePos = get().combatPositions[cloneId];
                set({
                  characters,
                  npcs,
                  combatNpcIds: get().combatNpcIds.filter((id) => id !== cloneId),
                  combatXpParticipants: get().combatXpParticipants.filter((id) => id !== cloneId),
                  combatMovement,
                  combatPassiveState: st,
                  combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${defeatedCharacter.name} caiu, mas o Clone se torna o Original — atributos normais, vitais proporcionais aos do Clone sobrevivente. O duelo continua.` }, ...get().combatLog].slice(0, 80),
                });
                get().patchCharacter(defeatedId, {
                  current: {
                    hp: Math.max(1, proportional(clone.current.hp, cloneStats.hp, ownerStats.hp)),
                    mp: proportional(clone.current.mp, cloneStats.mp, ownerStats.mp),
                    est: proportional(clone.current.est, cloneStats.est, ownerStats.est),
                    san: proportional(clone.current.san, cloneStats.san, ownerStats.san),
                  },
                });
                if (clonePos) {
                  set({
                    combatPositions: { ...get().combatPositions, [defeatedId]: clonePos },
                  });
                }
                duelistaPromoted = true;
                duelistaSuppressFinish = true;
                duelistaRemovalId = cloneId;
              } else if (classDuelistaDomain(st, defeatedId)) {
                classDuelistaCloseDomain(st, defeatedCharacter, "defeat");
                get().patchCharacter(defeatedId, {
                  current: { ...get().characters[defeatedId].current, est: 0 },
                });
                set({
                  combatPassiveState: st,
                  combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${defeatedCharacter.name} perdeu o Domínio do Duelo — EST zerado, fora de combate e vulnerável. Stacks resetados.` }, ...get().combatLog].slice(0, 80),
                });
                // PvP com outros combatentes fora do Domínio: a luta
                // de fora continua (sem inimigos, a queda encerraria).
                const livingOutside = get().combatParticipants.filter((pid) => {
                  if (pid === defeatedId) return false;
                  const c = get().characters[pid];
                  return Boolean(c && c.current.hp > 0 &&
                    !classDuelistaDomainOf(st, pid));
                });
                if (Object.keys(get().combatEnemies).length === 0 && livingOutside.length >= 2) {
                  duelistaSuppressFinish = true;
                }
              }
            }
            const defeatedIsServo =
              defeatedCharacter?.classId === SERVO_CLASS_ID ||
              classNecromanteIsServo(st, defeatedId);
            const defeatedIsSummon =
              defeatedCharacter?.classId === SUMMON_CLASS_ID ||
              classInvocadorIsSummon(st, defeatedId);
            const defeatedIsProject =
              defeatedCharacter?.classId === PROJECT_CLASS_ID ||
              classArtificeIsProject(st, defeatedId);
            const defeatedIsTemporary =
              defeatedIsServo || defeatedIsSummon || defeatedIsProject || defeatedIsClone;
            if (defeatedIsTemporary) {
              const removed = defeatedIsServo
                ? classNecromanteRemoveServo(st, defeatedId)
                : defeatedIsProject
                  ? classArtificeRemoveProject(st, defeatedId)
                  : defeatedIsClone
                    ? classDuelistaRemoveClone(st, defeatedId)
                    : classInvocadorRemoveSummon(st, defeatedId);
              const ownerName = removed.ownerId
                ? get().characters[removed.ownerId]?.name
                : null;
              const characters = { ...get().characters };
              const npcs = { ...get().npcs };
              delete characters[defeatedId];
              delete npcs[defeatedId];
              const combatMovement = { ...get().combatMovement };
              delete combatMovement[defeatedId];
              set({
                characters,
                npcs,
                combatNpcIds: get().combatNpcIds.filter((id) => id !== defeatedId),
                combatXpParticipants: get().combatXpParticipants.filter((id) => id !== defeatedId),
                combatMovement,
                combatPassiveState: st,
                combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: defeatedIsServo
                  ? `${def.name} se desfez${ownerName ? ` (Servo de ${ownerName})` : ""} — vaga de Servo liberada.`
                  : defeatedIsProject
                    ? `${def.name} foi destruído${ownerName ? ` (projeto de ${ownerName})` : ""} — pode ser refeito (ação do turno + ${ARTIFICE_PROJECT_MP_COST} MP).`
                    : defeatedIsClone
                      ? `${def.name} caiu${ownerName ? ` — o Original ${ownerName} continua` : ""}.`
                      : `${def.name} se desfez${ownerName ? ` (invocação de ${ownerName})` : ""} — vaga de invocação liberada.` }, ...get().combatLog].slice(0, 80),
              });
            } else if (!duelistaPromoted) {
              classNecromanteRegisterCorpse(
                st,
                defeatedId,
                def.name,
                defeatedEnemy ? "enemy" : "character",
              );
              set({ combatPassiveState: st });
            }
            if (!defeatedIsTemporary && !duelistaPromoted && killer?.classId === "ceifador") {
              const r = classCeifadorOnKill(res.damage||0, st, killer);
              if (r.healPool) {
                for (const pid of get().combatParticipants) {
                       const ally = get().characters[pid];
                  if (!ally || ally.current.hp<=0) continue;
                  const maxHp = finalStats(ally).hp;
                  const heal = Math.max(1, Math.floor(r.healPool / Math.max(1,get().combatParticipants.filter(id=>get().characters[id]?.current.hp>0).length)));
                  get().patchCharacter(pid,{current:{...ally.current,hp:Math.min(maxHp,ally.current.hp+heal)}});
                }
                set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:killer.name+": "+r.note},...get().combatLog].slice(0,80)});
              }
            }
            if (!defeatedIsTemporary && !duelistaPromoted && killer?.classId === "necromante") {
              const r = classNecromanteOnKill(st, killer);
              if (r.note) set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:killer.name+": "+r.note},...get().combatLog].slice(0,80)});
            }
            // Ronin — Vingança dos 47: aliado derrotado → cada Ronin
            // vivo em combate marca o responsável, que é QUEM DEU O
            // GOLPE FINAL (decisão do Jota, 11/12/2026) — aqui, o
            // atacante desta rolagem. +25% de dano contra ele até ele
            // ser derrotado (ganchos nos resolvers PvP/PvE); outra
            // queda com a marca ativa NÃO troca a marca (não pode ser
            // interrompida até o alvo cair). O motor não tem times:
            // "aliado" é personagem derrotado e "inimigo responsável"
            // é o atacante inimigo (combatEnemies) — ou, num combate
            // sem inimigos (duelo PvP puro), o personagem que deu o
            // golpe final (rival presumido). Com inimigos em campo,
            // personagem que derruba personagem é presumido aliado
            // (fogo amigo) e não vira alvo da Vingança — mesmo padrão
            // do Gladiador, de não punir o grupo.
            const killerIsEnemy = Boolean(get().combatEnemies[atk.id]);
            const enemiesInCombat = get().combatParticipants.some(
              (pid) => Boolean(get().combatEnemies[pid]),
            );
            if (defeatedCharacter && !defeatedIsClone && !duelistaPromoted && (killerIsEnemy || !enemiesInCombat)) {
              for (const pid of get().combatParticipants) {
                const ronin = get().characters[pid];
                if (!ronin || ronin.classId !== "ronin" || ronin.current.hp <= 0) continue;
                const r = classRoninVengeanceOnAllyDefeated(st, ronin, defeatedId, atk.id);
                if (r.marked && r.note) {
                  set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:ronin.name+": "+r.note+" ("+atk.name+" derrubou "+defeatedCharacter.name+")"},...get().combatLog].slice(0,80)});
                }
              }
            }
            // Vingança cumprida: o derrotado era o responsável marcado
            // de algum Ronin → a marca limpa (vale para inimigo ou
            // personagem derrotado, morto por quem for).
            for (const roninId of classRoninVengeanceOnDefeated(st, defeatedId)) {
              const ronin = get().characters[roninId];
              set({combatPassiveState:st,combatLog:[{id:uid("lg"),at:Date.now(),kind:"passive" as const,text:(ronin?.name ?? "Ronin")+": Vingança dos 47 cumprida — "+def.name+" foi derrotado"},...get().combatLog].slice(0,80)});
            }
          }
          const removalId = duelistaRemovalId ?? defeatedId;
          const nextParticipants = get().combatParticipants.filter(
            (id) => id !== removalId,
          );
          const nextOrder = get().combatOrder.filter(
            (id) => id !== removalId,
          );
          const nextPositions = { ...get().combatPositions };
          delete nextPositions[removalId];

          set({
            combatParticipants: nextParticipants,
            combatOrder: nextOrder,
            combatPositions: nextPositions,
            defenderId: null,
          });
        }

        // Duelista — Domínio do Duelo: resolução no fim da rolagem.
        // Vitória: todos os puxados caíram (HP 0 ou fora dos
        // participantes) com o lado do Duelista vivo — fecha o
        // Domínio, reseta os stacks e a próxima ativação pode levar
        // +1 atingido (até 3). O Clone sobrevivente continua em
        // campo fora do Domínio. Abertura: aos 3 stacks o corpo
        // deixou a abertura pendente; aqui, já sabendo quem caiu no
        // golpe, puxa os atingidos ainda em combate (o do golpe
        // primeiro, depois os mais recentes), até a capacidade —
        // Clone alheio não é puxado sozinho (entra com o Original
        // dele) e quem já está num Domínio não é puxado para outro.
        // Sem atingido em condições, o Domínio não abre e os stacks
        // zeram. Formato no log: puxados x lado do Duelista
        // (2x1 = 2 puxados contra ele sozinho; 2x2 = 2 puxados
        // contra ele + Clone; 3x1 = 3 puxados contra ele sozinho).
        {
          const st = get().combatPassiveState;
          const aliveParticipant = (id: string) => {
            if (!get().combatParticipants.includes(id)) return false;
            const c = get().characters[id];
            const en = get().combatEnemies[id];
            return Boolean((c && c.current.hp > 0) || (en && en.current.hp > 0));
          };
          for (const domain of classDuelistaDomains(st)) {
            const owner = get().characters[domain.ownerId];
            if (!owner) continue;
            const sideAlive = aliveParticipant(domain.ownerId) ||
              Boolean(domain.cloneId && aliveParticipant(domain.cloneId));
            const pulledAlive = domain.pulledIds.filter(aliveParticipant);
            if (sideAlive && pulledAlive.length === 0) {
              const closed = classDuelistaCloseDomain(st, owner, "victory");
              set({
                combatPassiveState: st,
                combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${owner.name} venceu o Domínio do Duelo — stacks resetados; a próxima ativação pode levar até ${closed.capacity} atingido(s).` }, ...get().combatLog].slice(0, 80),
              });
              // PvP com combatentes fora do Domínio: a luta de fora
              // continua (sem inimigos, a queda encerraria tudo).
              const livingOutside = get().combatParticipants.filter((pid) => {
                const c = get().characters[pid];
                return Boolean(c && c.current.hp > 0 && pid !== domain.ownerId &&
                  pid !== domain.cloneId && !classDuelistaDomainOf(st, pid));
              });
              if (Object.keys(get().combatEnemies).length === 0 && livingOutside.length >= 1) {
                duelistaSuppressFinish = true;
              }
            }
          }
          const atkChar = get().characters[atk.id];
          if (atkChar?.classId === "duelista" && atkChar.current.hp > 0) {
            const candidates = classDuelistaPendingDomain(st, atk.id);
            if (candidates) {
              const capacity = classDuelistaCapacity(st, atk.id);
              const pulled = candidates
                .filter((id) => id !== atk.id && aliveParticipant(id) &&
                  get().characters[id]?.classId !== CLONE_CLASS_ID &&
                  !classDuelistaIsClone(st, id) &&
                  !classDuelistaDomainOf(st, id))
                .slice(0, capacity);
              if (pulled.length > 0) {
                const domain = classDuelistaOpenDomain(st, atkChar, pulled);
                const pulledNames = pulled
                  .map((id) => (get().characters[id] ?? get().combatEnemies[id])?.name ?? id)
                  .join(", ");
                const sideCount = 1 + (domain?.cloneId ? 1 : 0);
                set({
                  combatPassiveState: st,
                  combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atkChar.name} abre o Domínio do Duelo (${pulled.length}x${sideCount}) e puxa ${pulledNames} para o combate separado — só os participantes interagem entre si; +25% contra os puxados.` }, ...get().combatLog].slice(0, 80),
                });
                const livingOutside = get().combatParticipants.filter((pid) => {
                  const c = get().characters[pid];
                  const en = get().combatEnemies[pid];
                  return Boolean(((c && c.current.hp > 0) || (en && en.current.hp > 0)) &&
                    !classDuelistaDomainOf(st, pid));
                });
                if (Object.keys(get().combatEnemies).length === 0 && livingOutside.length >= 1) {
                  duelistaSuppressFinish = true;
                }
              } else {
                classDuelistaResetStacks(st, atkChar);
                set({
                  combatPassiveState: st,
                  combatLog: [{ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atkChar.name}: o Domínio do Duelo não abriu — nenhum atingido em condições de ser puxado. Stacks resetados.` }, ...get().combatLog].slice(0, 80),
                });
              }
            }
          }
        }

        const remainingPlayers = get().combatParticipants.filter(
          (id) =>
            Boolean(get().characters[id]) &&
            get().characters[id].current.hp > 0,
        );

        const remainingEnemies = get().combatParticipants.filter(
          (id) =>
            Boolean(get().combatEnemies[id]) &&
            get().combatEnemies[id].current.hp > 0,
        );

        // Fim de combate (correção de 12/12/2026, desenho do
        // Jota): combate entre personagens NÃO encerra sozinho —
        // quem encerra é o mestre (endCombat). O encerramento
        // automático só vale quando os DOIS lados tinham
        // participantes e um deles caiu por completo. Antes, num
        // combate sem inimigos, remainingEnemies era 0 desde o
        // início e a primeira queda encerrava tudo, com a mensagem
        // errada ("todos os inimigos foram derrotados"). O caído já
        // saiu dos participantes no bloco de abate, então "tinha
        // participantes" conta também quem acabou de cair.
        const participantsNow = get().combatParticipants;
        const hadPlayers =
          participantsNow.some((id) => Boolean(get().characters[id])) ||
          Boolean(defeatedCharacter);
        const hadEnemies =
          participantsNow.some((id) => Boolean(get().combatEnemies[id])) ||
          Boolean(defeatedEnemy);
        const playersDown = hadPlayers && remainingPlayers.length === 0;
        const enemiesDown = hadEnemies && remainingEnemies.length === 0;

        const combatFinished =
          Boolean(defeatedId) &&
          !duelistaSuppressFinish &&
          hadPlayers &&
          hadEnemies &&
          (playersDown || enemiesDown);

        if (combatFinished) {
          // Necromante/Invocador/Artífice: fim do combate limpa
          // os temporários (Servos, invocações e projetos).
          const swept = sweepTemporaries(get());
          set({
            characters: swept.characters,
            npcs: swept.npcs,
            combatNpcIds: swept.combatNpcIds,
            combatActive: false,
            combatParticipants: [],
            combatOrder: [],
            combatPositions: {},
            combatMovement: {},
            combatAirborne: {},
            attackerId: null,
            defenderId: null,
            pendingCounter: null,
            combatStatusEffects: [],
            combatPassiveState: emptyPassiveState(),
            combatLog: [
              {
                id: uid("lg"),
                at: Date.now(),
                kind: "system" as const,
                text:
                  playersDown
                    ? "Combate encerrado: todos os jogadores foram derrotados."
                    : "Combate encerrado: todos os inimigos foram derrotados.",
              },
              ...get().combatLog,
            ].slice(0, 80),
          });

          return;
        }

        set({
          lastRoll: {
            sides: 20,
            value: res.attackerRoll,
            attacker: res.attackerRoll,
            defender: res.defenderRoll,
            label: `${atk.name} vs ${def.name}`,
          },
          // Usa get().combatLog (não o `s` do início da rolagem): os logs
          // do kit e do bloco "Skill used" são escritos no meio da
          // rolagem e seriam descartados se o log final partisse do
          // snapshot inicial (ex.: a linha da Ascensão Cronal da Rita).
          combatLog: [...res.log, ...get().combatLog].slice(0, 80),
          pendingCounter:
            res.counterAvailable && !defeatedCharacter && !defeatedEnemy
              ? { defenderId: def.id, attackerId: atk.id }
              : null,
          tab: "combate",
        });

        // Oráculo — Presságio (12/12/2026): a ação do atacante
        // resolve previsões pendentes sobre ele — skill (skillId de
        // skill aprovada ou de kit) conta "skill", o resto conta
        // "ataque" (inclusive o ataque automático do inimigo no PvE,
        // a Descida Celestial e o ataque adiado do Monge, que passam
        // por aqui). Fica no FIM da rolagem: a esquiva dos 3 stacks
        // já zerou os stacks no resolver, então um acerto de previsão
        // neste mesmo ataque entra como stack novo. Ação bloqueada
        // (stun/freeze/immobilize) e skill sem recurso retornam antes
        // e não resolvem; contra-ataque não passa por aqui.
        {
          const cur = get();
          if (cur.combatActive) {
            const resolved = resolveOraculoPredictions(
              cur.combatPassiveState, cur.characters, cur.combatEnemies, atk.id,
              skill || (skillId && String(skillId).startsWith("kit:")) ? "skill" : "ataque",
            );
            if (resolved) {
              set({
                combatPassiveState: resolved.passiveState,
                combatLog: [
                  ...resolved.logTexts.map((text) => ({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text })),
                  ...get().combatLog,
                ].slice(0, 80),
              });
            }
          }
        }

        if (s.combatEnemies[atk.id] && !res.counterAvailable) {
          get().nextTurn();
        }
      },

      attemptEscape: (characterId) => {
        const s = get();

        if (!s.combatActive) return;
        if (!s.combatParticipants.includes(characterId)) return;
        if (!s.characters[characterId]) return;
        // Duelista — Domínio do Duelo: ninguém foge de dentro do
        // Domínio (nem o Duelista, nem o puxado) — o duelo só fecha
        // com vitória ou derrota.
        if (classDuelistaDomainOf(s.combatPassiveState, characterId)) {
          set({
            combatLog: [{
              id: uid("lg"), at: Date.now(), kind: "system" as const,
              text: `${s.characters[characterId].name} não pode fugir: está no Domínio do Duelo (combate separado).`,
            }, ...s.combatLog].slice(0, 80),
          });
          return;
        }

        const enemyId =
          s.defenderId && s.combatEnemies[s.defenderId]
            ? s.defenderId
            : s.combatParticipants.find((id) => Boolean(s.combatEnemies[id]));

        if (!enemyId) return;

        const enemy = s.combatEnemies[enemyId];

        if (enemy.kind === "boss" && !s.allowBossEscape) {
          set({
            combatLog: [
              ...s.combatLog,
              {
                id: uid("lg"),
                at: Date.now(),
                kind: "system" as const,
                text: "Fuga bloqueada: o Mestre não permite fuga contra Boss.",
              },
            ],
          });
          return;
        }

        const playerRoll = rollDie(100);
        const enemyRoll = rollDie(100);
        const success = playerRoll > enemyRoll;

        const nextParticipants = success
          ? s.combatParticipants.filter((id) => id !== characterId)
          : s.combatParticipants;

        const nextOrder = success
          ? s.combatOrder.filter((id) => id !== characterId)
          : s.combatOrder;

        const nextPositions = { ...s.combatPositions };
        const nextMovement = { ...s.combatMovement };

        if (success) {
          delete nextPositions[characterId];
          delete nextMovement[characterId];
        }

        const nextTurnIndex = success
          ? Math.min(s.combatTurnIndex, Math.max(0, nextOrder.length - 1))
          : s.combatTurnIndex;

        const nextAttackerId =
          success && s.attackerId === characterId
            ? (nextOrder[nextTurnIndex] ?? null)
            : s.attackerId;

        const nextDefenderId =
          success && s.defenderId === characterId
            ? (nextOrder.find((id) => id !== nextAttackerId) ?? null)
            : s.defenderId;

        set({
          combatParticipants: nextParticipants,
          combatOrder: nextOrder,
          combatTurnIndex: nextTurnIndex,
          combatPositions: nextPositions,
          combatMovement: nextMovement,
          attackerId: nextAttackerId,
          defenderId: nextDefenderId,
          pendingCounter: null,
          combatLog: [
            ...s.combatLog,
            {
              id: uid("lg"),
              at: Date.now(),
              kind: success ? "system" as const : "miss" as const,
              text: success
                ? `${s.characters[characterId].name} tenta fugir: D100 = ${playerRoll} contra D100 = ${enemyRoll}. Fuga bem-sucedida.`
                : `${s.characters[characterId].name} tenta fugir: D100 = ${playerRoll} contra D100 = ${enemyRoll}. Fuga falhou.`,
            },
          ],
        });
      },

      resolveCounter: (mode) => {
        const s = get();
        if (!s.pendingCounter) return;

        const def = s.characters[s.pendingCounter.defenderId];
        const atk =
          s.characters[s.pendingCounter.attackerId] ??
          s.combatEnemies[s.pendingCounter.attackerId];

        if (!def || !atk) {
          set({ pendingCounter: null });
          return;
        }

        // 0 HP não participa do combate (Jota, 12/12/2026): caído
        // não contra-ataca nem pode ser alvo do contra-ataque.
        if (def.current.hp <= 0 || atk.current.hp <= 0) {
          set({ pendingCounter: null });
          return;
        }

        if (mode === "defend") {
          set({
            pendingCounter: null,
            combatLog: [
              {
                id: uid("lg"),
                at: Date.now(),
                kind: "counter" as const,
                text: `${def.name} esquiva / defende (0 EST).`,
              },
              ...s.combatLog,
            ],
          });
          return;
        }

        if (def.current.est < 3) return;

        get().patchCharacter(def.id, {
          current: { ...def.current, est: def.current.est - 3 },
        });

        // Contra-ataque é um ataque normal para as passivas: passa o
        // estado de combate (antes ele era descartado aqui, então
        // stacks não acumulavam e efeitos armados não consumiam),
        // os efeitos de status, a Harmonia do Bardo aliado e as
        // posições/Furtividade do Assassino — mesmo contexto do
        // rollCombat. O resultado NÃO reabre pendingCounter: não há
        // contra-ataque contra contra-ataque.
        const counterAttacker = get().characters[def.id];
        const harmonyBardoId = s.combatParticipants.find((pid) => {
          const c = get().characters[pid];
          return Boolean(c && c.classId === "bardo" && c.current.hp > 0 &&
            classDuelistaCanInteract(s.combatPassiveState, pid, def.id));
        }) ?? null;
        const counterAtkPos = s.combatPositions[def.id] ?? null;
        const counterDefPos = s.combatPositions[atk.id] ?? null;
        const counterFromStealth =
          counterAttacker.classId === "assassino"
            ? classAssassinIsStealth(s.combatPassiveState, def.id)
            : false;
        const res = "raceId" in atk
          ? resolveAttack({
              attacker: counterAttacker,
              defender: atk,
              kind: "physical",
              bardoId: harmonyBardoId,
              statusEffects: s.combatStatusEffects,
              passiveState: s.combatPassiveState,
              fromStealth: counterFromStealth,
              attackerPos: counterAtkPos,
              defenderPos: counterDefPos,
            })
          : resolveEnemyAttack({
              attacker: counterAttacker,
              defender: atk,
              kind: "physical",
              bardoId: harmonyBardoId,
              statusEffects: s.combatStatusEffects,
              passiveState: s.combatPassiveState,
              fromStealth: counterFromStealth,
              attackerPos: counterAtkPos,
              defenderPos: counterDefPos,
            });
        if (res.passiveState) {
          set({ combatPassiveState: res.passiveState });
        }
        // Assassino: contra-atacar também grava a direção do
        // contra-atacante virado para o alvo, como um ataque normal.
        if (
          counterAtkPos &&
          counterDefPos &&
          (counterAtkPos.x !== counterDefPos.x || counterAtkPos.y !== counterDefPos.y) &&
          classAssassinRecordFacing(get().combatPassiveState, def.id, counterAtkPos, counterDefPos)
        ) {
          set({ combatPassiveState: get().combatPassiveState });
        }

        if (res.hit && res.damage > 0) {
          if ("raceId" in atk) {
            const applied = applyDamage(atk, res.damage, { paradoxo: ritaParadoxoOpts(get()) });
            get().patchCharacter(atk.id, { current: applied.ch.current });
          } else {
            const enemy = get().combatEnemies[s.pendingCounter.attackerId];

            if (enemy) {
              set({
                combatEnemies: {
                  ...get().combatEnemies,
                  [enemy.id]: {
                    ...enemy,
                    current: {
                      ...enemy.current,
                      hp: Math.max(0, enemy.current.hp - res.damage),
                    },
                  },
                },
              });
            }
          }
        }

        // Efeitos devolvidos pelo resolver também valem no
        // contra-ataque (mesmo consumo do rollCombat): sem isto, a
        // passiva consumiria o estado mas o efeito não entraria.
        if (res.hit && res.damage > 0) {
          if (res.applyBlind) {
            get().applyCombatStatusEffect("blind", atk.id, { duration: 1, sourceId: def.id });
          }
          if (res.applyPoison) {
            get().applyCombatStatusEffect("poison", atk.id, { duration: 2, sourceId: def.id });
          }
          if (res.applyStun) {
            get().applyCombatStatusEffect("stun", atk.id, { duration: 1, sourceId: def.id });
          }
          if (res.applyFreeze) {
            get().applyCombatStatusEffect("freeze", atk.id, { duration: 1, sourceId: def.id });
            const st = get().combatPassiveState;
            if (!st.entries.some((e) => e.characterId === atk.id && e.id === "class:cryomante:resfriado")) {
              st.entries.push({ id: "class:cryomante:resfriado", characterId: atk.id, origin: "class", name: "Resfriado", stacks: 0, maxStacks: 1, turnsRemaining: 3, active: true, meta: {} });
              set({ combatPassiveState: st });
            }
          }
          if (res.restoreMp && counterAttacker.classId === "mago") {
            const magoNow = get().characters[def.id];
            if (magoNow) {
              get().patchCharacter(def.id, {
                current: { ...magoNow.current, mp: finalStats(magoNow).mp },
              });
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Octagrama Arcano — MP restaurado` });
            }
          }
          if (res.magoVisualEffects?.length) {
            res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Octagrama Arcano — ${res.magoVisualEffects.join(", ")}` });
          }
          if (res.druidaComunhao && counterAttacker.classId === "druida") {
            const druidaNow = get().characters[def.id];
            if (druidaNow) {
              const maxHp = finalStats(druidaNow).hp;
              const maxMp = finalStats(druidaNow).mp;
              get().patchCharacter(def.id, {
                current: {
                  ...druidaNow.current,
                  hp: Math.min(maxHp, druidaNow.current.hp + Math.floor(maxHp * 0.10)),
                  mp: Math.min(maxMp, druidaNow.current.mp + Math.floor(maxMp * 0.10)),
                },
              });
              get().applyCombatStatusEffect("int", def.id, { sourceId: def.id, stacks: 1, duration: 2, power: 2 });
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Comunhão com a Natureza — +10% HP, +10% MP, +2 INT (2 turnos)` });
            }
          }
        }
        if (res.hit && res.applyCorrosao) {
          const appliedCor = get().applyCombatStatusEffect("corrosao", atk.id, {
            duration: 2,
            sourceId: res.corrosaoSourceId ?? def.id,
          });
          if (appliedCor) {
            res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${atk.name} está Corroído — −4 HP/turno por 2 turnos (não sai na limpeza)` });
          }
        }
        if (res.hit && res.applyInversao && counterAttacker.classId === "ilusionista") {
          const appliedInv = get().applyCombatStatusEffect("inversao", atk.id, {
            duration: 2,
            sourceId: def.id,
            power: res.mundoInvertido ? 1 : 0,
          });
          if (appliedInv) {
            const replacedId = res.replacedInversaoTargetId;
            if (replacedId && replacedId !== atk.id) {
              const replacedEffect = get().combatStatusEffects.find(
                (e) => e.id === "inversao" && e.targetId === replacedId,
              );
              if (replacedEffect && replacedEffect.sourceId === def.id) {
                get().removeCombatStatusEffect("inversao", replacedId);
                const replacedName =
                  get().characters[replacedId]?.name ??
                  get().combatEnemies[replacedId]?.name ??
                  replacedId;
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${replacedName} não está mais invertido (a Inversão Sensorial passou para ${atk.name})` });
              }
            }
            res.log.push({
              id: uid("lg"),
              at: Date.now(),
              kind: "passive" as const,
              text: res.mundoInvertido
                ? `${atk.name} está Invertido — movimento espelhado e atributos trocados (ATK↔DEF, ATK MGC↔RES, AGI↔INT) por 2 turnos (Mundo Invertido)`
                : `${atk.name} está Invertido — movimento espelhado por 2 turnos`,
            });
          }
        }
        if (res.hit && res.cavaleiroInvestida && counterAttacker.classId === "cavaleiro") {
          const targetNow = get().characters[atk.id] ?? get().combatEnemies[atk.id];
          if (targetNow && targetNow.current.hp > 0) {
            const positions = get().combatPositions;
            const occupants = get().combatParticipants
              .filter((pid) => pid !== def.id && pid !== atk.id && positions[pid])
              .map((pid) => {
                const ch = get().characters[pid];
                const en = get().combatEnemies[pid];
                const hp = ch?.current.hp ?? en?.current.hp ?? 1;
                return {
                  id: pid,
                  x: positions[pid].x,
                  y: positions[pid].y,
                  hp,
                  enemy: Boolean(en) || ("raceId" in atk && Boolean(ch)),
                };
              })
              .filter((o) => o.hp > 0);
            const push = classCavaleiroInvestidaPush(
              positions[def.id],
              positions[atk.id],
              occupants,
              ARENA_COLS,
              ARENA_ROWS,
            );
            if (push.pushed && push.to) {
              set({ combatPositions: { ...get().combatPositions, [atk.id]: push.to } });
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Investida empurra ${atk.name} 1 casa para longe` });
            } else if (push.collisionId) {
              const other = get().characters[push.collisionId] ?? get().combatEnemies[push.collisionId];
              const amt = res.cavaleiroInvestida.collisionDamage;
              if (other && amt > 0) {
                for (const victimId of [atk.id, push.collisionId]) {
                  const victimCh = get().characters[victimId];
                  if (victimCh) {
                    const appliedC = applyDamage(victimCh, amt, { paradoxo: ritaParadoxoOpts(get()) });
                    get().patchCharacter(victimId, { current: appliedC.ch.current });
                  } else {
                    const victimEn = get().combatEnemies[victimId];
                    if (victimEn) {
                      set({
                        combatEnemies: {
                          ...get().combatEnemies,
                          [victimId]: { ...victimEn, current: { ...victimEn.current, hp: Math.max(0, victimEn.current.hp - amt) } },
                        },
                      });
                    }
                  }
                }
                res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Investida — ${atk.name} colide com ${other.name}; ambos sofrem ${amt} de dano (20% do ATK)` });
              }
            } else if (push.blocked === "edge" || push.blocked === "ally") {
              res.log.push({ id: uid("lg"), at: Date.now(), kind: "passive" as const, text: `${def.name}: Investida — ${atk.name} não é empurrado (${push.blocked === "edge" ? "borda da arena" : "aliado atrás"}); obstáculo não conta como colisão` });
            }
          }
        }

        set({
          pendingCounter: null,
          combatLog: [
            {
              id: uid("lg"),
              at: Date.now(),
              kind: "counter" as const,
              text: `${def.name} contra-ataca (−3 EST).`,
            },
            ...res.log,
            ...get().combatLog,
          ].slice(0, 80),
        });
      },

      rollLoose: (sides) => {
        const value = 1 + Math.floor(Math.random() * sides);
        const self = get().selfId ? get().characters[get().selfId!] : null;
        set({
          lastRoll: {
            sides,
            value,
            attacker: value,
            defender: 0,
            label: `${self?.name ?? "Mesa"} · D${sides}`,
          },
          combatLog: [
            {
              id: uid("lg"),
              at: Date.now(),
              kind: "roll" as const,
              text: `${self?.name ?? "Mesa"} rola D${sides} = ${value}.`,
            },
            ...get().combatLog,
          ].slice(0, 80),
          tab: "combate",
        });
      },

      setCombatXpAward: (n) => set({ combatXpAward: Math.max(0, n) }),
      awardCombatXp: () => {
        const s = get();

        s.combatXpParticipants.forEach((id) => {
          if (s.characters[id]) {
            s.grantXp(id, s.combatXpAward);
          }
        });

        set({
          combatXpParticipants: [],
          combatLog: [
            {
              id: uid("lg"),
              at: Date.now(),
              kind: "xp" as const,
              text: `O Mestre concede ${s.combatXpAward} XP de combate a todos os personagens na mesa.`,
            },
            ...s.combatLog,
          ],
        });
      },

      sendChat: (text, fromName) => {
        const t = text.trim();
        if (!t) return;
        const self = get().selfId ? get().characters[get().selfId!] : null;
        set({
          chat: [
            ...get().chat,
            {
              id: uid("msg"),
              // Mensagem recebida traz o nome de quem mandou; sem
              // ele (cliente antigo), cai no nome local como antes.
              from: fromName ?? self?.name ?? (get().role === "mestre" ? "Mestre" : "Jogador"),
              fromId: fromName ? "remoto" : (get().selfId ?? "anon"),
              text: t,
              at: Date.now(),
            },
          ].slice(-80),
        });
      },

      buyMysteryBox: () => {
        const id = get().selfId;
        if (!id) return;
        const ch = get().characters[id];
        if (!ch) return;
        let sil = ch.currency.silver;
        let gold = ch.currency.gold;
        if (sil >= 40) sil -= 40;
        else if (gold > 0) {
          gold -= 1;
          sil += 105;
        } else return;
        const loot = [
          {
            name: "Poção menor",
            desc: "Recupera 8 HP.",
            tier: "basic" as const,
            price: 30,
          },
          {
            name: "Pó de prata",
            desc: "Material alquímico.",
            tier: "basic" as const,
            price: 30,
          },
          {
            name: "Adaga gasta",
            desc: "Arma simples. +1 ATK.",
            slot: "arma" as const,
            tier: "basic" as const,
            price: 30,
            bonus: { atk: 1 },
          },
          {
            name: "Amuleto opaco",
            desc: "Colar sem afinidade. +3 HP e +3 MP.",
            slot: "colar" as const,
            tier: "basic" as const,
            price: 30,
            bonus: { hp: 3, mp: 3 },
          },
        ][Math.floor(Math.random() * 4)];
        get().patchCharacter(id, {
          currency: { ...ch.currency, silver: sil, gold },
          inventory: [
            ...ch.inventory,
            {
              ...loot,
              id: uid("it"),
              name: loot.name,
              desc: loot.desc,
              qty: 1,
              slot: "slot" in loot ? loot.slot : undefined,
            },
          ],
        });
      },

      equipItem: (itemId) => {
        const id = get().selfId;
        if (!id) return;

        const ch = get().characters[id];
        if (!ch) return;

        const item = ch.inventory.find((i) => i.id === itemId);
        if (!item?.slot) return;

        const equipment = { ...ch.equipment };
        const previous = equipment[item.slot];

        // Se já existe um item nesse slot, ele volta para a mochila.
        const inventory = ch.inventory
          .filter((i) => i.id !== itemId)
          .concat(previous ? [previous] : []);

        equipment[item.slot] = item;

        get().patchCharacter(id, {
          equipment,
          inventory,
        });
      },

      unequipItem: (slot) => {
        const id = get().selfId;
        if (!id) return;

        const ch = get().characters[id];
        if (!ch) return;

        const item = ch.equipment[slot];
        if (!item) return;

        const equipment = { ...ch.equipment };
        delete equipment[slot];

        get().patchCharacter(id, {
          equipment,
          inventory: [...ch.inventory, item],
        });
      },
      useItem: (itemId) => {
        const id = get().selfId;
        if (!id) return;
        const ch = get().characters[id];
        if (!ch) return;

        const item = ch.inventory.find((entry) => entry.id === itemId);
        if (!item || item.qty < 1) return;

        const match = item.effect?.match(/^potion:(hp|mp|est|san):(\d+)$/i);
        if (!match) return;

        const stat = match[1].toLowerCase() as "hp" | "mp" | "est" | "san";
        const amount = Math.max(0, Number(match[2]) || 0);
        if (amount <= 0) return;

        const maximum = finalStats(ch)[stat];
        const currentValue = ch.current[stat];
        const recovered = Math.min(amount, Math.max(0, maximum - currentValue));
        if (recovered <= 0) return;

        const inventory = ch.inventory
          .map((entry) => entry.id === itemId
            ? { ...entry, qty: entry.qty - 1 }
            : entry)
          .filter((entry) => entry.qty > 0);

        get().patchCharacter(id, {
          current: { ...ch.current, [stat]: currentValue + recovered },
          inventory,
        });
      },

      discardItem: (itemId) => {
        const id = get().selfId;
        if (!id) return;
        const ch = get().characters[id];
        if (!ch) return;
        const inventory = ch.inventory.filter((item) => item.id !== itemId);
        get().patchCharacter(id, { inventory });
      },

      grantItem: (characterId, item) => {
        // grantItem supports npc
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;

        const inventory = [...ch.inventory];

        const existing = inventory.find(
          (invItem) => invItem.id === item.id,
        );

        if (existing) {
          existing.qty += Math.max(1, item.qty);
        } else {
          inventory.push({
            ...item,
            qty: Math.max(1, item.qty),
          });
        }

                if (get().characters[characterId]) get().patchCharacter(characterId, { inventory });
        if (get().npcs[characterId]) get().updateNpc(characterId, { inventory });
        // sync combat copy
        if (get().characters[characterId] && get().npcs[characterId]) {
          const s3 = get();
          set({ npcs: { ...s3.npcs, [characterId]: { ...s3.npcs[characterId], inventory } } });
        }

      },
      equipItemFor: (characterId, itemId) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const item = ch.inventory.find((i) => i.id === itemId);
        if (!item || !item.slot) return;
        const equipment = { ...ch.equipment };
        const previous = equipment[item.slot];
        const inventory = ch.inventory.filter((i) => i.id !== itemId).concat(previous ? [previous] : []);
        equipment[item.slot] = item;
        if (s.characters[characterId]) get().patchCharacter(characterId, { equipment, inventory });
        if (s.npcs[characterId]) get().updateNpc(characterId, { equipment, inventory });
      },

      unequipItemFor: (characterId, slot) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const item = ch.equipment[slot];
        if (!item) return;
        const equipment = { ...ch.equipment };
        delete equipment[slot];
        const inventory = [...ch.inventory, item];
        if (s.characters[characterId]) get().patchCharacter(characterId, { equipment, inventory });
        if (s.npcs[characterId]) get().updateNpc(characterId, { equipment, inventory });
      },

      useItemFor: (characterId, itemId) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const item = ch.inventory.find((entry) => entry.id === itemId);
        if (!item || item.qty < 1) return;
        const match = item.effect && item.effect.match(/^potion:(hp|mp|est|san):(\d+)$/i);
        if (!match) return;
        const stat = match[1].toLowerCase() as "hp" | "mp" | "est" | "san";
        const amount = Math.max(0, Number(match[2]) || 0);
        if (amount <= 0) return;
        const maximum = finalStats(ch)[stat];
        const currentValue = ch.current[stat];
        const recovered = Math.min(amount, Math.max(0, maximum - currentValue));
        if (recovered <= 0) return;
        const inventory = ch.inventory.map((entry) => entry.id === itemId ? { ...entry, qty: entry.qty - 1 } : entry).filter((entry) => entry.qty > 0);
        const current = { ...ch.current, [stat]: currentValue + recovered };
        if (s.characters[characterId]) get().patchCharacter(characterId, { current, inventory });
        if (s.npcs[characterId]) get().updateNpc(characterId, { current, inventory });
      },

      restoreVitals: (characterId) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const st = finalStats(ch);
        const current = { hp: st.hp, mp: st.mp, est: st.est, san: st.san };
        if (s.characters[characterId]) get().patchCharacter(characterId, { current });
        if (s.npcs[characterId]) get().updateNpc(characterId, { current });
        set({
          combatLog: [{
            id: uid("lg"),
            at: Date.now(),
            kind: "heal" as const,
            text: ch.name + " recuperou HP/MP/EST/SAN completos.",
          }, ...get().combatLog].slice(0, 80),
        });
      },

      healAllCharacters: () => {
        const s = get();
        if (s.role !== "mestre") return 0;
        // Personagens da mesa: personagem do mestre + slots dos
        // players. NPCs/inimigos não entram — "curar todos" é a
        // party, não o outro lado da luta.
        const targetIds = Array.from(
          new Set(
            [s.masterId, s.selfId, ...s.slots].filter(
              (id): id is string => Boolean(id && s.characters[id]),
            ),
          ),
        );
        let healed = 0;
        for (const characterId of targetIds) {
          const ch = get().characters[characterId];
          if (!ch) continue;
          const st = finalStats(ch);
          const full = { hp: st.hp, mp: st.mp, est: st.est, san: st.san };
          if (
            ch.current.hp < full.hp ||
            ch.current.mp < full.mp ||
            ch.current.est < full.est ||
            ch.current.san < full.san
          ) {
            healed += 1;
          }
          // Restaura tudo: HP, MP, EST e Sanidade cheios (decisão do Jota).
          get().patchCharacter(characterId, { current: full });
          // Caído curado no meio da luta volta a participar.
          rejoinCombatAfterHeal(get, set, characterId);
        }
        if (targetIds.length > 0) {
          set({
            combatLog: [{
              id: uid("lg"),
              at: Date.now(),
              kind: "heal" as const,
              text: "O Mestre curou todos os personagens (HP, MP, EST e Sanidade cheios).",
            }, ...get().combatLog].slice(0, 80),
          });
        }
        return healed;
      },

      grantCurrency: (characterId, amount) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const currency = {
          bronze: Math.max(0, (ch.currency?.bronze ?? 0) + Math.floor(amount.bronze ?? 0)),
          silver: Math.max(0, (ch.currency?.silver ?? 0) + Math.floor(amount.silver ?? 0)),
          gold: Math.max(0, (ch.currency?.gold ?? 0) + Math.floor(amount.gold ?? 0)),
          platinum: Math.max(0, (ch.currency?.platinum ?? 0) + Math.floor(amount.platinum ?? 0)),
        };
        if (s.characters[characterId]) get().patchCharacter(characterId, { currency });
        if (s.npcs[characterId]) get().updateNpc(characterId, { currency });
      },

      grantRootPoints: (characterId, amount) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return;
        const rootPoints = Math.max(0, (ch.rootPoints ?? 0) + Math.floor(amount));
        if (s.characters[characterId]) get().patchCharacter(characterId, { rootPoints });
        if (s.npcs[characterId]) get().updateNpc(characterId, { rootPoints });
      },

      unlockTreeNode: (characterId, nodeId) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return false;
        const tree = getCharacterTree(ch);
        if (!tree) return false;
        const unlocked = ch.unlockedTreeNodes ?? [];
        const points = ch.rootPoints ?? 0;
        if (!canUnlockTreeNode(tree, unlocked, points, nodeId).ok) return false;
        const node = tree.nodes.find((n) => n.id === nodeId);
        if (!node) return false;
        const patch = {
          rootPoints: points - (node.cost ?? 1),
          unlockedTreeNodes: [...unlocked, nodeId],
        };
        if (s.characters[characterId]) get().patchCharacter(characterId, patch);
        if (s.npcs[characterId]) get().updateNpc(characterId, patch);
        return true;
      },


      createTradeProposal: (input) => {
        const state = get();
        const fromId = state.selfId;
        if (!fromId || fromId === input.toCharacterId) return null;
        const from = state.characters[fromId];
        const to = state.characters[input.toCharacterId];
        if (!from || !to) return null;

        const fromItems = [];
        for (const row of input.fromItems) {
          const offer = buildOfferFromInventory(from.inventory, row.itemId, row.qty);
          if (!offer) return null;
          fromItems.push(offer);
        }

        const toItems = [];
        if (input.kind === "trade") {
          for (const row of input.toItems ?? []) {
            const offer = buildOfferFromInventory(to.inventory, row.itemId, row.qty);
            if (!offer) return null;
            toItems.push(offer);
          }
        }

        if (fromItems.length === 0 && currencyTotal(input.fromCurrency ?? {}) === 0) return null;

        const proposal: TradeProposal = {
          id: uid("tr"),
          kind: input.kind,
          status: "pending",
          fromCharacterId: fromId,
          toCharacterId: input.toCharacterId,
          fromItems,
          toItems: input.kind === "gift" ? [] : toItems,
          fromCurrency: input.fromCurrency ?? {},
          toCurrency: input.kind === "gift" ? {} : (input.toCurrency ?? {}),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        set((st) => ({ trades: [proposal, ...st.trades].slice(0, 100) }));
        return proposal.id;
      },

      acceptTradeProposal: (tradeId) => {
        const state = get();
        const proposal = state.trades.find((trade) => trade.id === tradeId);
        if (!proposal || proposal.status !== "pending" || state.selfId !== proposal.toCharacterId) return false;

        const from = state.characters[proposal.fromCharacterId];
        const to = state.characters[proposal.toCharacterId];
        if (!from || !to) return false;

        const result = applyTradeTransfer(from, to, proposal);
        if (!result.ok) {
          set((st) => ({
            trades: st.trades.map((trade) =>
              trade.id === tradeId
                ? { ...trade, status: "failed", failReason: result.reason, updatedAt: Date.now() }
                : trade
            ),
          }));
          return false;
        }

        get().patchCharacter(result.from.id, {
          inventory: result.from.inventory,
          currency: result.from.currency,
        });
        get().patchCharacter(result.to.id, {
          inventory: result.to.inventory,
          currency: result.to.currency,
        });
        set((st) => ({
          trades: st.trades.map((trade) =>
            trade.id === tradeId ? { ...trade, status: "accepted", updatedAt: Date.now() } : trade
          ),
        }));
        return true;
      },

      rejectTradeProposal: (tradeId) => {
        const state = get();
        const proposal = state.trades.find((trade) => trade.id === tradeId);
        if (!proposal || proposal.status !== "pending" || state.selfId !== proposal.toCharacterId) return;
        set((st) => ({
          trades: st.trades.map((trade) =>
            trade.id === tradeId ? { ...trade, status: "rejected", updatedAt: Date.now() } : trade
          ),
        }));
      },

      cancelTradeProposal: (tradeId) => {
        const state = get();
        const proposal = state.trades.find((trade) => trade.id === tradeId);
        if (!proposal || proposal.status !== "pending" || state.selfId !== proposal.fromCharacterId) return;
        set((st) => ({
          trades: st.trades.map((trade) =>
            trade.id === tradeId ? { ...trade, status: "cancelled", updatedAt: Date.now() } : trade
          ),
        }));
      },

      receiveTradeMessage: (message) => {
        const upsert = (proposal: TradeProposal) => {
          set((st) => {
            const existing = st.trades.find((trade) => trade.id === proposal.id);
            if (!existing) {
              return { trades: [proposal, ...st.trades].slice(0, 100) };
            }
            // Estado final nunca volta para pendente, e versão mais
            // antiga não sobrescreve a mais nova (reenvios e ordem
            // trocada entre aparelhos são esperados).
            if (existing.status !== "pending" && proposal.status === "pending") return {};
            if (proposal.updatedAt < existing.updatedAt) return {};
            return {
              trades: st.trades.map((trade) =>
                trade.id === proposal.id ? proposal : trade,
              ),
            };
          });
        };

        if (message.type === "trade-upsert") {
          upsert(message.proposal);
          return;
        }

        const local = get().trades.find((trade) => trade.id === message.tradeId);
        const proposal = local ?? message.proposal;
        if (!proposal) return;

        if (message.type === "trade-accept") {
          if (message.byCharacterId !== proposal.toCharacterId) return;
          // Já aplicada neste aparelho (quem aceitou aplica na hora;
          // reenvio ao reconectar cai aqui): não transfere de novo.
          if (local && local.status !== "pending") {
            if (message.proposal) upsert(message.proposal);
            return;
          }
          const from = get().characters[proposal.fromCharacterId];
          const to = get().characters[proposal.toCharacterId];
          if (!from || !to) {
            // Sem as fichas neste aparelho ainda: guarda a proposta
            // pendente; o aceite é reenviado ao reconectar.
            upsert({ ...proposal, status: "pending" });
            return;
          }
          // A proposta embutida no aceite já vem "accepted"; a
          // transferência revalida como pendente neste aparelho.
          const result = applyTradeTransfer(from, to, { ...proposal, status: "pending" });
          if (!result.ok) {
            upsert({
              ...proposal,
              status: "failed",
              failReason: result.reason,
              updatedAt: Date.now(),
            });
            return;
          }
          get().patchCharacter(result.from.id, {
            inventory: result.from.inventory,
            currency: result.from.currency,
          });
          get().patchCharacter(result.to.id, {
            inventory: result.to.inventory,
            currency: result.to.currency,
          });
          upsert({ ...proposal, status: "accepted", updatedAt: Date.now() });
          return;
        }

        // Recusa só vale de quem receberia; cancelamento, de quem enviou.
        const expectedBy =
          message.type === "trade-reject"
            ? proposal.toCharacterId
            : proposal.fromCharacterId;
        if (message.byCharacterId !== expectedBy) return;
        if (local && local.status !== "pending") return;
        upsert({
          ...proposal,
          status: message.type === "trade-reject" ? "rejected" : "cancelled",
          updatedAt: message.proposal?.updatedAt ?? Date.now(),
        });
      },

      addShopListing: (item) => {
        const listing = { ...item, id: item.id || uid("shop"), qty: Math.max(1, item.qty || 1) };
        set((s) => ({ shopCatalog: [...(s.shopCatalog || []), listing] }));
      },

      removeShopListing: (itemId) => {
        set((s) => ({ shopCatalog: (s.shopCatalog || []).filter((i) => i.id !== itemId) }));
      },

      buyFromShop: (characterId, itemId) => {
        const s = get();
        const ch = s.characters[characterId] ?? s.npcs[characterId];
        if (!ch) return false;
        const listing = (s.shopCatalog || []).find((i) => i.id === itemId);
        if (!listing) return false;
        const pc = listing.priceCurrency || {};
        const cost = {
          bronze: Math.max(0, Math.floor(pc.bronze ?? 0)),
          silver: Math.max(0, Math.floor(pc.silver ?? (listing.price ?? 0))),
          gold: Math.max(0, Math.floor(pc.gold ?? 0)),
          platinum: Math.max(0, Math.floor(pc.platinum ?? 0)),
        };
        const c = ch.currency || { bronze: 0, silver: 0, gold: 0, platinum: 0 };
        if ((c.bronze || 0) < cost.bronze) return false;
        if ((c.silver || 0) < cost.silver) return false;
        if ((c.gold || 0) < cost.gold) return false;
        if ((c.platinum || 0) < cost.platinum) return false;
        const currency = {
          bronze: (c.bronze || 0) - cost.bronze,
          silver: (c.silver || 0) - cost.silver,
          gold: (c.gold || 0) - cost.gold,
          platinum: (c.platinum || 0) - cost.platinum,
        };
        // Item de raça mantém o id canônico: é ele que conta para
        // os 3 itens do desbloqueio/mudança de raça.
        const isRaceItem = listing.effect?.startsWith("race-change:");
        const granted = {
          ...listing,
          id: isRaceItem ? listing.id : uid("item"),
          qty: 1,
        };
        delete (granted as { priceCurrency?: unknown }).priceCurrency;
        const inventory = [...(ch.inventory || [])];
        const existing =
          inventory.find((inv) => inv.id === granted.id) ??
          inventory.find(
            (inv) => inv.name === granted.name && inv.effect === granted.effect && !inv.slot && !granted.slot,
          );
        if (existing) existing.qty += 1;
        else inventory.push(granted);
        if (s.characters[characterId]) get().patchCharacter(characterId, { currency, inventory });
        if (s.npcs[characterId]) get().updateNpc(characterId, { currency, inventory });
        return true;
      },

      disarmTrap: () => set({ trap: null }),
    }),
    {
      name: "rpg-platis-v1",
      version: SAVE_VERSION,
      storage: persistStorage,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...saved,
          // Save antigo pode não ter as entidades dos Bosses
          // mundiais; sem elas o Boss nem aparece no mapa e a
          // proximidade de 40x40 nunca dispara a Boss fight.
          entities: withBossEntities(saved.entities ?? current.entities),
          // Conta do player: save antigo não tem a lista — nasce
          // das iniciais mais o que as fichas salvas já traziam
          // desbloqueado, para nenhum desbloqueio se perder.
          accountUnlockedRaces: Array.from(
            new Set([
              ...INITIAL_RACE_IDS,
              ...(saved.accountUnlockedRaces ?? []),
              ...Object.values(saved.characters ?? {}).flatMap(
                (ch) => ch.unlockedRaces ?? [],
              ),
            ]),
          ),
        };
      },
      partialize: (s) => ({
        shopCatalog: s.shopCatalog,
        version: s.version,
        role: s.role,
        selfId: s.selfId,
        accountUnlockedRaces: s.accountUnlockedRaces,
        arenaIdentityName: s.arenaIdentityName,
        characters: s.characters,
        npcs: s.npcs,
        quests: s.quests,
        platisDate: s.platisDate,
        slots: s.slots,
        masterId: s.masterId,
        movementLocked: s.movementLocked,
        showGrid: s.showGrid,
        worldMapView: s.worldMapView,
        continentId: s.continentId,
        layer: s.layer,
        layers: s.layers,
        viewX: s.viewX,
        viewY: s.viewY,
        explored: s.explored,
        entities: s.entities,
        hiddenEntities: s.hiddenEntities,
        combatLog: s.combatLog,
        ritaSummonDay: s.ritaSummonDay,
        combatXpAward: s.combatXpAward,
        chat: s.chat,
        tab: s.tab,
        trades: s.trades,
      }),
    },
  ),
);

void RACE_BY_ID;
void CLASS_BY_ID;
void GRID_H;
