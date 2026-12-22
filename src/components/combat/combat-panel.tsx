import { DiceTray } from "./dice-tray";
import { Button } from "@/components/ui/button";
import { usePlatis } from "@/lib/store";
import { CharacterCard } from "@/components/character/character-card";
import { StatBar } from "@/components/character/stat-bar";
import { WorldBossCard } from "./world-boss-card";
import { WorldBossCombatPanel } from "./world-boss-combat-panel";
import { BOSSES, WORLD_BOSS_DETAILS } from "@/data/world";
import type { Character, CombatEnemy, CombatLogEntry } from "@/data/types";
import { useState, useEffect, useCallback, useMemo, lazy, Suspense, Component, type ReactNode } from "react";
import type { Arena3DToken } from "./arena-3d";

// Arena 3D sob demanda: só carrega (three.js) quando a vista 3D abre.
const Arena3D = lazy(() => import("./arena-3d"));

/** Sem WebGL a vista 3D nem monta — fica na 2D (mesmo padrão do dado). */
function supportsWebGLArena(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch { return false; }
}

/** Se a arena 3D falhar mesmo assim, cai para a 2D sem derrubar a aba. */
class Arena3DErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
import { Droplet, Eye, EyeOff, Feather } from "lucide-react";
import { PassiveIndicators } from "./passive-indicators";
import { listPassiveVisuals, combatIsHidden, combatIsRevealed, classCacadorRastroReveals, classBatedorDetects, COMPANION_RANKS, ARMADILHA_TIPOS, classArmadilheiroTraps, classArmadilheiroPendings, classNecromanteAlmas, classNecromanteServos, classNecromanteCorpses, INVOCADOR_CREATURES, INVOCADOR_SUMMON_MP_COST, INVOCADOR_MAX_STACKS, INVOCADOR_ALEISTER_LEVEL, INVOCADOR_ALEISTER_ID, classInvocadorCreature, classInvocadorStacks, classInvocadorLast, classInvocadorSummons, ARTIFICE_PROJECTS, ARTIFICE_PROJECT_MP_COST, ARTIFICE_ENGENHOCA_TIER, classArtificeCompleted, classArtificeProjects, classArtificeCanCreate, DUELISTA_CLONE_EST_COST, classDuelistaDomain, classDuelistaCanInteract, classDuelistaStacks, classDuelistaCapacity, classDuelistaClone, classDuelistaCanCreateClone, XAMA_SPIRITS, classXamaSpirit } from "@/lib/passives";
import type { CompanionRank } from "@/lib/passives";
import { finalStats } from "@/lib/stats";
import { isSpecialRita, resolveCharacterImage } from "@/lib/special-characters/rita-summon";
import {
  RITA_SUMMON_MAX_PER_DAY,
  ritaSummonButtonState,
} from "@/lib/special-characters/rita-summon";
import { getCharacterKit, characterBrasaoLevel } from "@/data/character-kits";
import {
  ARENA_COLS,
  ARENA_MAP_AREAS,
  ARENA_ROWS,
  ARENA_TILT_DEG,
  BASIC_ATTACK_RANGE,
  BOSS_PARTICIPANT_ID,
  FLY_ELEVATION_PX,
  MOVE_PER_TURN,
  areaCells,
  canHitTarget,
  canMoveParticipant,
  cellKey,
  cellsWithin,
  isAirborne,
  manhattan,
  resolveArenaSelfId,
  skillRangeInfo,
} from "@/lib/combat-arena";
import type { ArenaPos, ArenaView } from "@/lib/combat-arena";
import type { CombatMoveP2PMessage } from "@/lib/multiplayer/skill-events";

// Cor do log por tipo (frente A da passada visual): mesmo texto, leitura de relance.
const LOG_KIND_STYLE: Record<CombatLogEntry["kind"], { label: string; color: string; bg?: string }> = {
  hit: { label: "DANO", color: "#e07a6a" },
  crit: { label: "CRÍTICO", color: "#d9b45c", bg: "rgba(176,138,62,0.12)" },
  heal: { label: "CURA", color: "#93b07e" },
  miss: { label: "ERRO", color: "#6b675c" },
  passive: { label: "PASSIVA", color: "#a58fd0" },
  roll: { label: "DADO", color: "#7ea6c9" },
  counter: { label: "CONTRA", color: "#d99a5c" },
  xp: { label: "XP", color: "#c9b458" },
  system: { label: "EFEITO", color: "#9a9588" },
};

/** Números em negrito nas linhas de dano/crítico/cura, sem mudar o texto. */
function logTextWithBoldNumbers(text: string, bold: boolean) {
  if (!bold) return text;
  return text.split(/(\d+(?:[.,]\d+)?)/g).map((part, i) =>
    /^\d/.test(part) ? <strong key={i} className="font-semibold text-ink">{part}</strong> : part,
  );
}

type ArenaToken = {
  id: string;
  name: string;
  /** Letra do token: P (jogador), N (NPC), E (inimigo), B (boss). */
  label: string;
  image: string | null;
  isEnemy: boolean;
  selected: boolean;
  outOfRange: boolean;
  airborne: boolean;
  /** Escondido — selo só para o mestre. */
  hidden: boolean;
  /** Revelado pelo Rastro de Sangue — selo só na tela do Caçador. */
  rastro: boolean;
  /** Revelado pelos Olhos do Predador do Batedor — visível para todos os jogadores por 2 turnos. */
  revealed: boolean;
  /** Boss mundial: token maior, anel de perigo e nome em destaque. */
  isBoss: boolean;
  /** Fração de HP (0–1) para a barrinha embaixo do token; null sem HP conhecido. */
  hpPct: number | null;
  pos: ArenaPos;
  /** Peça da vista 3D (kit/rita/boss/comum) e dados do desenho. */
  piece: string;
  raceId: string | null;
  classId: string | null;
  affinityId: string | null;
  down: boolean;
};

type ArenaGridProps = {
  arenaImage: string;
  view: ArenaView;
  highlights: Map<string, "move" | "range" | "area">;
  tokens: ArenaToken[];
  onCellClick: (x: number, y: number) => void;
  clickEnabled: boolean;
};

/**
 * O grid da arena (16 x 12), usado no combate normal e no de boss.
 *
 * Vista 2.5D: o piso inclina em perspectiva (rotateX de
 * ARENA_TILT_DEG, CSS 3D puro, sem motor 3D) e quem está voando
 * flutua acima da casa (translateZ) com sombra no chão, marca de asa
 * e selo "AR". Na vista de cima o piso é plano e só a marca fica.
 *
 * O clique para mover continua certo sob a inclinação porque cada
 * casa é um elemento próprio — o navegador faz o hit-test sob o
 * transform (o cálculo linear por getBoundingClientRect quebraria
 * com a inclinação). Os tokens têm pointer-events: none para o
 * clique cair na casa de baixo.
 */
function ArenaGrid({
  arenaImage,
  view,
  highlights,
  tokens,
  onCellClick,
  clickEnabled,
}: ArenaGridProps) {
  const is25d = view === "2.5d";
  // Zoom da arena (celular): 1x cabe na tela; 1.7x deixa a casa
  // tocável e o nome do token legível, rolando para os lados.
  const [zoom, setZoom] = useState(1);
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < ARENA_ROWS; y += 1) {
    for (let x = 0; x < ARENA_COLS; x += 1) cells.push({ x, y });
  }
  return (
    <div className="relative mx-auto mt-2 w-full max-w-[760px]">
      <div className="absolute top-1.5 right-1.5 z-30 flex gap-1 lg:hidden">
        <button type="button" aria-label="Diminuir zoom da arena" onClick={() => setZoom(1)}
          className="flex size-10 items-center justify-center rounded-md bg-bg/85 text-base ring-1 ring-line">−</button>
        <button type="button" aria-label="Aumentar zoom da arena" onClick={() => setZoom(1.7)}
          className="flex size-10 items-center justify-center rounded-md bg-bg/85 text-base ring-1 ring-line">+</button>
      </div>
    <div
      className="relative w-full overflow-auto rounded-md border border-line"
      style={is25d ? { perspective: "1100px" } : undefined}
    >
      <div style={{ width: `${zoom * 100}%` }} className="relative">
      {is25d && (
        <img
          src={`/images/arenas/${arenaImage}`}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
          draggable={false}
        />
      )}
      <div
        className="relative aspect-[4/3] w-full"
        style={{ backgroundColor: "#171717" }}
      >
        <div
          className="absolute left-0 w-full"
          style={
            is25d
              ? {
                  top: "50%",
                  aspectRatio: "16 / 19.5",
                  transform: `translateY(-50%) rotateX(${ARENA_TILT_DEG}deg)`,
                  transformStyle: "preserve-3d",
                }
              : { top: 0, aspectRatio: "4 / 3" }
          }
        >
          <img
            src={`/images/arenas/${arenaImage}`}
            alt=""
            className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover"
            draggable={false}
            onError={(event) => {
              console.error("Falha ao carregar arena:", event.currentTarget.src);
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(220,220,220,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(220,220,220,0.18) 1px, transparent 1px)",
              backgroundSize: "6.25% 8.333333%",
            }}
          />
          {/* Áreas do mapa — só visual (ARENA_MAP_AREAS em
              combat-arena.ts): tom sutil sobre o piso, sem nome do
              cenário dentro da arena (pedido do Jota). Ficam dentro
              do piso, então inclinam junto na vista 2.5D.
              pointer-events-none para o clique cair na casa de baixo. */}
          {ARENA_MAP_AREAS.map((area) => (
            <div
              key={area.id}
              aria-hidden="true"
              className="pointer-events-none absolute z-0 ring-1 ring-inset ring-white/10"
              style={{
                left: `${(area.x / 16) * 100}%`,
                top: `${(area.y / 12) * 100}%`,
                width: `${(area.w / 16) * 100}%`,
                height: `${(area.h / 12) * 100}%`,
                background: area.tint,
              }}
            />
          ))}
          {cells.map(({ x, y }) => {
            const kind = highlights.get(`${x},${y}`);
            return (
              <div
                key={`${x},${y}`}
                aria-label={`Casa ${x + 1}, ${y + 1}`}
                className={`absolute z-[2] ${clickEnabled ? "cursor-pointer" : ""}`}
                style={{
                  left: `${(x / 16) * 100}%`,
                  top: `${(y / 12) * 100}%`,
                  width: "6.25%",
                  height: "8.333333%",
                  background:
                    kind === "area"
                      ? "rgba(181,74,60,0.45)"
                      : kind === "range"
                        ? "rgba(176,138,62,0.30)"
                        : kind === "move"
                          ? "rgba(109,133,96,0.32)"
                          : undefined,
                  boxShadow:
                    kind === "area"
                      ? "inset 0 0 0 1px rgba(224,122,106,0.9)"
                      : undefined,
                }}
                onClick={() => {
                  if (clickEnabled) onCellClick(x, y);
                }}
              />
            );
          })}
          {tokens.map((token) => (
            <div key={token.id}>
              {is25d && token.airborne && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-[5]"
                  style={{
                    left: `${((token.pos.x + 0.5) / 16) * 100}%`,
                    top: `${((token.pos.y + 0.5) / 12) * 100}%`,
                    width: "6.25%",
                    height: "8.333333%",
                    transform: "translate(-50%, -50%)",
                    background:
                      "radial-gradient(ellipse at center, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.25) 55%, transparent 75%)",
                  }}
                />
              )}
              <div
                className="pointer-events-none absolute z-10"
                style={{
                  left: `${((token.pos.x + 0.5) / 16) * 100}%`,
                  top: `${((token.pos.y + 0.5) / 12) * 100}%`,
                  width: "6.25%",
                  height: "8.333333%",
                  transform: `translate(-50%, -50%)${token.isBoss ? " scale(1.5)" : ""}${is25d && token.airborne ? ` translateZ(${FLY_ELEVATION_PX}px)` : ""}`,
                  zIndex: token.isBoss ? 15 : undefined,
                }}
                title={token.airborne ? `${token.name} — no ar (voando)` : token.name}
              >
                <div
                  className="relative flex h-full w-full items-center justify-center overflow-hidden rounded border-2"
                  style={{
                    borderColor: token.isEnemy ? "#b54a3c" : "#4a7aa8",
                    background: token.isEnemy ? "#2a1410" : "#101c26",
                    boxShadow: token.isBoss
                      ? "0 0 0 2.5px rgba(181,74,60,0.85), 0 0 14px rgba(181,74,60,0.55)"
                      : token.outOfRange
                        ? "0 0 0 3px rgba(181,74,60,0.9)"
                        : token.selected
                          ? "0 0 0 2px #d9b45c"
                          : undefined,
                  }}
                >
                  {token.image ? (
                    <img src={token.image} alt={token.name} className="h-full w-full object-cover" draggable={false} />
                  ) : (
                    <span className="text-[10px] font-bold text-white">{token.label}</span>
                  )}
                </div>
                {token.airborne && (
                  <span
                    className="absolute -top-2 -right-2 z-20 flex items-center gap-0.5 rounded-full bg-bg/90 px-1 py-px text-[8px] font-bold ring-1"
                    style={{ color: "#7ea6c9", ["--tw-ring-color" as string]: "#4a7aa8" }}
                    aria-label="Voando"
                  >
                    <Feather className="size-2.5" /> AR
                  </span>
                )}
                {token.hidden && (
                  <span
                    className="absolute -top-2 -left-2 z-20 flex items-center gap-0.5 rounded-full bg-bg/90 px-1 py-px text-[8px] font-bold text-muted ring-1 ring-line"
                    aria-label="Escondido"
                  >
                    <EyeOff className="size-2.5" /> ESCONDIDO
                  </span>
                )}
                {token.rastro && (
                  <span
                    className="absolute -top-2 -left-2 z-20 flex items-center gap-0.5 rounded-full bg-bg/90 px-1 py-px text-[8px] font-bold ring-1"
                    style={{ color: "#e07a6a", ["--tw-ring-color" as string]: "#b54a3c" }}
                    aria-label="Rastro de Sangue"
                  >
                    <Droplet className="size-2.5" /> RASTRO
                  </span>
                )}
                {token.revealed && (
                  <span
                    className="absolute -top-2 -left-2 z-20 flex items-center gap-0.5 rounded-full bg-bg/90 px-1 py-px text-[8px] font-bold ring-1"
                    style={{ color: "#d9b45c", ["--tw-ring-color" as string]: "#b08a3e" }}
                    aria-label="Revelado pelo Batedor"
                  >
                    <Eye className="size-2.5" /> REVELADO
                  </span>
                )}
                {/* Nome curto + barrinha de HP embaixo do token */}
                <div className="absolute top-full left-1/2 z-20 mt-0.5 w-[130%] -translate-x-1/2">
                  <div
                    className={`truncate rounded-sm bg-bg/70 px-1 text-center leading-tight ${token.isBoss ? "text-[10px] font-bold" : "text-[9px]"}`}
                    style={{ color: token.isBoss ? "#e8a294" : "#ece8dc" }}
                  >
                    {token.name}
                  </div>
                  {token.hpPct != null && (
                    <div className="mx-auto mt-px h-1 w-4/5 overflow-hidden rounded-full bg-bg/80">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.max(0, Math.min(100, token.hpPct * 100))}%`,
                          background: "#b54a3c",
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
    </div>
  );
}

export function CombatPanel() {
  const [movingParticipantId, setMovingParticipantId] = useState<string | null>(null);
  const [selectedArena, setSelectedArena] = useState("basic_arena.jpg");
  const arenas = [
    ["basic_arena.jpg", "Arena clássica"],
    ["basic2_arena.jpg", "Arena clássica II"],
    ["break_arena.jpg", "Arena destruída"],
    ["circle_arena.jpg", "Arena circular"],
    ["earth_arena.jpg", "Terra"],
    ["fire_arena.jpg", "Vulcânica"],
    ["water_arena.jpg", "Aquática"],
    ["magic_arena.jpg", "Mágica"],
    ["fisic_arena.jpg", "Física"],
    ["forest_arena.jpg", "Floresta"],
    ["ruin_arena.jpg", "Ruínas"],
    ["sanctuary_arena.jpg", "Santuário"],
    ["roses_arena.jpg", "Rosas"],
    ["sund_arena.jpg", "Sund"],
    ["ammit_arena.jpg", "Domínio de Ammit"],
    ["camazotz_arena.jpg", "Domínio de Camazotz"],
    ["jormungandr_arena.jpg", "Domínio de Jörmungandr"],
    ["skoll_e_hati_arena.jpg", "Domínio de Skoll e Hati"],
    ["tsuchigumo_arena.jpg", "Domínio de Tsuchigumo"],
    ["wendigo_arena.jpg", "Domínio de Wendigo"],
  ] as const;
  const role = usePlatis((s) => s.role);
  const combatActive = usePlatis((s) => s.combatActive);
  const combatMode = usePlatis((s) => s.combatMode);
  const worldBossId = usePlatis((s) => s.worldBossId);
  const worldBossCombat = usePlatis((s) => s.worldBossCombat);
  const combatAirborne = usePlatis((s) => s.combatAirborne);
  const startCombat = usePlatis((s) => s.startCombat);
  const setCombatArena = usePlatis((s) => s.setCombatArena);
  const setWarriorStance = usePlatis((s) => s.setWarriorStance);
  const armCavaleiroInvestida = usePlatis((s) => s.armCavaleiroInvestida);
  const meditateMonge = usePlatis((s) => s.meditateMonge);
  const predictOraculo = usePlatis((s) => s.predictOraculo);
  const prepareArmadilha = usePlatis((s) => s.prepareArmadilha);
  const resolveArmadilha = usePlatis((s) => s.resolveArmadilha);
  const reviveNecromanteServo = usePlatis((s) => s.reviveNecromanteServo);
  const reviveNecromanteAlly = usePlatis((s) => s.reviveNecromanteAlly);
  const summonInvocadorCreature = usePlatis((s) => s.summonInvocadorCreature);
  // Armadilheiro: modo "escolher a casa" — o próximo clique no grid
  // prepara a armadilha escondida naquela casa (ação do turno).
  const [trapMode, setTrapMode] = useState(false);
  const descidaCelestial = usePlatis((s) => s.descidaCelestial);
  const setGladiadorAdversary = usePlatis((s) => s.setGladiadorAdversary);
  const setCombatHidden = usePlatis((s) => s.setCombatHidden);
  const createArtificeProject = usePlatis((s) => s.createArtificeProject);
  const createDuelistaClone = usePlatis((s) => s.createDuelistaClone);
  const chooseXamaSpirit = usePlatis((s) => s.chooseXamaSpirit);
  const tryCronomanteRewind = usePlatis((s) => s.tryCronomanteRewind);
  const setPaladinoOath = usePlatis((s) => s.setPaladinoOath);
  const setDomadorBond = usePlatis((s) => s.setDomadorBond);
  const recreateMarionete = usePlatis((s) => s.recreateMarionete);
  const useSombraneco = usePlatis((s) => s.useSombraneco);
  const assimilateTarget = usePlatis((s) => s.assimilateTarget);
  const npcs = usePlatis((s) => s.npcs);
  // Rita não é selecionável para aliados/inimigos: só entra pelo
  // Chamado Temporal, como suporte temporário por 3 turnos.
  const visibleNpcs = Object.values(npcs).filter((npc) => !isSpecialRita(npc));
  const addNpcToCombat = usePlatis((s) => s.addNpcToCombat);
  const addNpcAsEnemy = usePlatis((s) => s.addNpcAsEnemy);
  const combatPassiveState = usePlatis((s) => s.combatPassiveState);
  const endCombat = usePlatis((s) => s.endCombat);
  // Chamado Temporal — Rita (personagem especial): botão liberado direto (mestre e players).
  const summonRita = usePlatis((s) => s.summonRita);
  const ritaSummonDay = usePlatis((s) => s.ritaSummonDay);
  const ritaBattle = usePlatis((s) => s.ritaBattle);
  const ritaButton = ritaSummonButtonState(ritaSummonDay, ritaBattle, combatActive);
  // Motivo da última tentativa negada (a loja também registra no log).
  const [ritaSummonError, setRitaSummonError] = useState<string | null>(null);
  // Ranks de fera/marionete (12/12/2026): só o mestre da mesa concede
  // a fera/marionete e escolhe o rank ao vincular/criar (HP base = %
  // do HP máximo do dono). Sem escolha, padrão D. Os controles só
  // aparecem para role === "mestre".
  const [domadorRank, setDomadorRank] = useState<CompanionRank>("D");
  const [marioneteRank, setMarioneteRank] = useState<CompanionRank>("D");
  useEffect(() => {
    setRitaSummonError(null);
  }, [combatActive]);
const nextTurn = usePlatis((s) => s.nextTurn);
  const clearCombatLog = usePlatis((s) => s.clearCombatLog);
  const characters = usePlatis((s) => s.characters);
  const combatEnemies = usePlatis((s) => s.combatEnemies);
  const combatNpcIds = usePlatis((s) => s.combatNpcIds);
  const combatParticipants = usePlatis((s) => s.combatParticipants);
  const combatPositions = usePlatis((s) => s.combatPositions);
  const combatMovement = usePlatis((s) => s.combatMovement);
  const moveCombatParticipant = usePlatis((s) => s.moveCombatParticipant);
  const selfId = usePlatis((s) => s.selfId);
  // Vínculo por nome: quem o jogador controla é o personagem do nome
  // declarado no seletor "Sou o..." (sem declaração, o próprio
  // personagem dele). O mestre não precisa de vínculo.
  const arenaIdentityName = usePlatis((s) => s.arenaIdentityName);
  const setArenaIdentityName = usePlatis((s) => s.setArenaIdentityName);
  const ownId = useMemo(
    () => resolveArenaSelfId(role, arenaIdentityName, characters, selfId),
    [role, arenaIdentityName, characters, selfId],
  );
  const ownName = ownId ? characters[ownId]?.name ?? null : null;
  // Skill em prévia: primeiro clique seleciona (mostra a área no grid),
  // segundo clique (ou "Rolar agora") executa. "kit:<id>" ou id da skill.
  const [previewSkillId, setPreviewSkillId] = useState<string | null>(null);
  // Vista da arena: inclinada em perspectiva (2.5D, padrão) ou de cima.
  const [arenaView, setArenaView] = useState<ArenaView>("2.5d");
  // Vista da arena: 2D (atual, reserva) ou 3D tabuleiro de xadrez.
  // Preferência salva no aparelho; sem WebGL fica na 2D com aviso.
  const [arenaMode, setArenaMode] = useState<"2d" | "3d">(() => {
    try { return localStorage.getItem("platis-arena-mode") === "3d" ? "3d" : "2d"; }
    catch { return "2d"; }
  });
  const [webglOk, setWebglOk] = useState(true);
  useEffect(() => { setWebglOk(supportsWebGLArena()); }, []);
  const chooseArenaMode = (mode: "2d" | "3d") => {
    setArenaMode(mode);
    try { localStorage.setItem("platis-arena-mode", mode); } catch { /* sem storage, vale na sessão */ }
  };
  const show3d = arenaMode === "3d" && webglOk;
  const slots = usePlatis((s) => s.slots);
  const attackerId = usePlatis((s) => s.attackerId);
  const defenderId = usePlatis((s) => s.defenderId);
  const select = usePlatis((s) => s.selectFighter);
  const rollCombat = usePlatis((s) => s.rollCombat);
  const attemptEscape = usePlatis((s) => s.attemptEscape);
  const rollLoose = usePlatis((s) => s.rollLoose);
  const last = usePlatis((s) => s.lastRoll);
  const log = usePlatis((s) => s.combatLog);
  const pending = usePlatis((s) => s.pendingCounter);
  const resolveCounter = usePlatis((s) => s.resolveCounter);
  const trap = usePlatis((s) => s.trap);
  const disarm = usePlatis((s) => s.disarmTrap);

  const canMoveHere = useCallback(
    (id: string) => canMoveParticipant(role, ownId, id),
    [role, ownId],
  );

  // Move local (otimista) + avisa o mestre por P2P, que aplica com
  // autoridade e sincroniza todo mundo pelo snapshot de combate.
  // A mensagem leva o nome declarado: é ele que prova ao mestre que
  // quem move é o dono do personagem.
  const sendCombatMove = useCallback((id: string, x: number, y: number) => {
    moveCombatParticipant(id, x, y);
    if (role !== "mestre") {
      const detail: CombatMoveP2PMessage = {
        type: "combat-move",
        characterId: id,
        playerName: arenaIdentityName ?? ownName ?? "",
        x,
        y,
      };
      window.dispatchEvent(new CustomEvent("platis-combat-move", { detail }));
    }
  }, [moveCombatParticipant, role, arenaIdentityName, ownName]);

  const moveArenaBy = useCallback((id: string, dx: number, dy: number) => {
    if (!canMoveHere(id)) return;
    const state = usePlatis.getState();
    const position = state.combatPositions[id];
    if (!position) return;
    const x = position.x + dx;
    const y = position.y + dy;

    if (x < 0 || x > 19 || y < 0 || y > 14) {
      if (state.characters[id]) attemptEscape(id);
      return;
    }
    sendCombatMove(id, x, y);
  }, [attemptEscape, canMoveHere, sendCombatMove]);

  useEffect(() => {
    if (!combatActive) return;

    const onArenaKeyDown = (event: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(
        (event.target as HTMLElement)?.tagName
      )) return;

      const directions: Record<string, [number, number]> = {
        ArrowUp: [0, -1],
        KeyW: [0, -1],
        ArrowDown: [0, 1],
        KeyS: [0, 1],
        ArrowLeft: [-1, 0],
        KeyA: [-1, 0],
        ArrowRight: [1, 0],
        KeyD: [1, 0],
      };

      const direction = directions[event.code];
      if (!direction || !movingParticipantId) return;

      const position = usePlatis.getState().combatPositions[movingParticipantId];
      if (!position) return;

      event.preventDefault();
      moveArenaBy(movingParticipantId, direction[0], direction[1]);
    };

    window.addEventListener("keydown", onArenaKeyDown);
    return () => window.removeEventListener("keydown", onArenaKeyDown);
  }, [combatActive, movingParticipantId, moveArenaBy]);

  // Jogador: o token selecionado é sempre o próprio personagem (pelo
  // vínculo por nome) — os outros nem são clicáveis (ver os chips).
  useEffect(() => {
    if (!combatActive) return;
    if (role === "mestre") return;
    if (!ownId || !combatParticipants.includes(ownId)) return;
    if (movingParticipantId !== ownId) setMovingParticipantId(ownId);
  }, [combatActive, role, ownId, combatParticipants, movingParticipantId]);

  // Trocou o modo de combate (normal <-> boss): limpa a seleção e a
  // prévia de skill, que eram do combate anterior.
  useEffect(() => {
    setPreviewSkillId(null);
    setMovingParticipantId(null);
  }, [combatMode]);

  // A prévia é da skill do atacante atual; trocou o atacante, limpa.
  useEffect(() => {
    setPreviewSkillId(null);
  }, [attackerId]);

  const attacker = attackerId ? (characters[attackerId] ?? combatEnemies[attackerId] ?? null) : null;
  const defender = defenderId ? (characters[defenderId] ?? combatEnemies[defenderId] ?? null) : null;
  const attackerEnemy = attackerId ? combatEnemies[attackerId] ?? null : null;
  const defenderEnemy = defenderId ? combatEnemies[defenderId] ?? null : null;

  const positionOrDefault = useCallback((id: string) => {
    const position = combatPositions[id];
    if (position) return position;
    const isEnemy = Boolean(combatEnemies[id]);
    return {
      x: isEnemy ? 14 : 1,
      y: Math.min(11, 2 + Math.max(0, combatParticipants.indexOf(id)) * 2),
    };
  }, [combatPositions, combatEnemies, combatParticipants]);

  const attackerPos = attackerId ? positionOrDefault(attackerId) : null;
  const defenderPos = defenderId ? positionOrDefault(defenderId) : null;

  // Skill em prévia (kit ou regular). Sem prévia, o grid mostra o
  // alcance do ataque básico (1 casa, corpo a corpo).
  const previewSkill = (() => {
    if (!previewSkillId || !attacker || !("raceId" in attacker)) return null;
    if (previewSkillId.startsWith("kit:")) {
      return getCharacterKit(attacker)?.skills.find((sk) => sk.id === previewSkillId.slice(4)) ?? null;
    }
    return attacker.skills.find((sk) => sk.id === previewSkillId) ?? null;
  })();
  const previewInfo = previewSkill
    ? skillRangeInfo(previewSkill)
    : { range: BASIC_ATTACK_RANGE, target: "unico" as const, radius: 0 };
  const defenderDist =
    attackerPos && defenderPos ? manhattan(attackerPos, defenderPos) : null;
  // Corpo a corpo não alcança quem está no ar (regra do Hræsvelgr,
  // generalizada); skill à distância alcança se estiver no alcance.
  const defenderAirborne = defenderId
    ? isAirborne(combatAirborne, defenderId)
    : false;
  const blockedByAir = defenderAirborne && previewInfo.range <= 1;
  const outOfRange =
    defenderDist !== null &&
    !canHitTarget(previewInfo.range, defenderDist, defenderAirborne);

  const rangeCells = useMemo(
    () => (attackerPos ? cellsWithin(attackerPos, previewInfo.range) : []),
    [attackerPos, previewInfo.range],
  );
  const areaCellsForTarget = useMemo(() => {
    if (!defenderPos) return [];
    if (previewInfo.target === "area") return areaCells(defenderPos, previewInfo.radius);
    return [defenderPos];
  }, [defenderPos, previewInfo.target, previewInfo.radius]);

  // Casas que o participante selecionado ainda pode andar neste turno.
  const movingPos = movingParticipantId ? positionOrDefault(movingParticipantId) : null;
  const movingRemaining = movingParticipantId
    ? (combatMovement[movingParticipantId] ?? MOVE_PER_TURN)
    : null;
  const reachableCells = useMemo(
    () => (movingPos && movingRemaining !== null ? cellsWithin(movingPos, movingRemaining) : []),
    [movingPos, movingRemaining],
  );
  // Prioridade na hora de pintar: área > alcance > movimento.
  const highlightByCell = useMemo(() => {
    const map = new Map<string, "move" | "range" | "area">();
    for (const cell of reachableCells) map.set(cellKey(cell), "move");
    for (const cell of rangeCells) map.set(cellKey(cell), "range");
    for (const cell of areaCellsForTarget) map.set(cellKey(cell), "area");
    return map;
  }, [reachableCells, rangeCells, areaCellsForTarget]);
  const roster: (Character | CombatEnemy)[] = [];
  for (const id of slots) {
    if (id && characters[id]) roster.push(characters[id]);
  }
  for (const enemy of Object.values(combatEnemies)) {
    roster.push(enemy);
  }

  // Personagens jogadores no combate (para o seletor "Sou o...").
  const playerFighters = combatParticipants
    .map((id) => characters[id])
    .filter((ch): ch is Character => Boolean(ch) && !ch.isMaster);

  // World Boss como participante da arena (id "world-boss"): nome e
  // imagem vêm dos dados do boss; a posição e o voo vivem em
  // combatPositions/combatAirborne como os dos outros participantes.
  const bossDetail = worldBossCombat
    ? (WORLD_BOSS_DETAILS.find((b) => b.id === worldBossCombat.bossId) ?? null)
    : null;
  const bossName = worldBossCombat
    ? (BOSSES.find((b) => b.id === worldBossCombat.bossId)?.name ?? "World Boss")
    : null;
  const bossFighter =
    bossDetail && bossName
      ? { name: bossName, image: bossDetail.image ?? null }
      : null;
  const resolveFighter = (id: string) => {
    if (id === BOSS_PARTICIPANT_ID) return bossFighter;
    return characters[id] ?? combatEnemies[id] ?? null;
  };

  // Tokens do grid (combate normal e de boss usam o mesmo grid).
  const arenaTokens: ArenaToken[] = [
    ...new Set([...Object.keys(combatPositions), ...combatParticipants]),
  ]
    .map((id) => {
      const fighter = resolveFighter(id);
      if (!fighter) return null;
      // Escondido + detecção (Caçador/Batedor): o token (a
      // localização) some para os jogadores; o mestre vê com selo
      // ESCONDIDO; o Caçador — só ele, decisão do Jota — vê com selo
      // RASTRO quando o escondido está a ≤50% de HP; revelado pelo
      // Batedor (Olhos do Predador, 2 turnos) aparece para TODOS os
      // jogadores com selo REVELADO; o próprio Batedor enxerga o
      // escondido a até 6 casas mesmo entre varreduras.
      const hidden = combatIsHidden(combatPassiveState, id);
      const revealed = hidden && combatIsRevealed(combatPassiveState, id);
      const ownChar = ownId ? characters[ownId] ?? null : null;
      const hp = characters[id]?.current.hp ?? combatEnemies[id]?.current.hp ?? 0;
      const maxHp = characters[id]
        ? finalStats(characters[id]).hp
        : combatEnemies[id]?.stats.hp ?? 0;
      const rastro = Boolean(
        hidden && ownChar &&
        classCacadorRastroReveals(combatPassiveState, ownChar, id, hp, maxHp),
      );
      const batedorSees = Boolean(
        hidden && ownChar &&
        classBatedorDetects(
          combatPassiveState,
          ownChar,
          id,
          hp,
          manhattan(positionOrDefault(ownChar.id), positionOrDefault(id)),
        ),
      );
      if (hidden && role !== "mestre" && !rastro && !revealed && !batedorSees) return null;
      const isEnemy =
        Boolean(combatEnemies[id]) || id === BOSS_PARTICIPANT_ID;
      return {
        id,
        name: fighter.name,
        label:
          id === BOSS_PARTICIPANT_ID
            ? "B"
            : combatEnemies[id]
              ? "E"
              : combatNpcIds.includes(id)
                ? "N"
                : "P",
        image: resolveCharacterImage(fighter.image) ?? null,
        isEnemy,
        selected: movingParticipantId === id,
        outOfRange: defenderId === id && outOfRange,
        airborne: isAirborne(combatAirborne, id),
        hidden: hidden && role === "mestre",
        rastro: rastro && role !== "mestre" && !revealed,
        revealed,
        isBoss: id === BOSS_PARTICIPANT_ID,
        hpPct: maxHp > 0 ? hp / maxHp : null,
        pos: positionOrDefault(id),
        piece: id === BOSS_PARTICIPANT_ID
          ? (worldBossCombat?.bossId ?? "boss")
          : characters[id] && isSpecialRita(characters[id])
            ? "rita"
            : characters[id]
              ? (getCharacterKit(characters[id])?.matchName.split(" ")[0] ?? "comum")
              : "comum",
        raceId: (characters[id]?.raceId
          ?? ["goblin", "orc", "morto-vivo", "lizard", "vampiro", "dragonoide", "lupino", "oni", "gigante", "anao", "elfo"]
            .find((r) => fighter.name.toLowerCase().includes(r))
          ?? null) as string | null,
        classId: (characters[id]?.classId ?? null) as string | null,
        affinityId: (characters[id]?.affinityId ?? null) as string | null,
        down: hp <= 0,
      } satisfies ArenaToken;
    })
    .filter((t): t is ArenaToken => t !== null);

  // Status do boss na arena (só no modo boss): está no ar? a quantas
  // casas está o jogador mais próximo?
  const bossAirborne =
    worldBossCombat !== null &&
    isAirborne(combatAirborne, BOSS_PARTICIPANT_ID);
  const bossPos = combatPositions[BOSS_PARTICIPANT_ID] ?? null;
  const bossNearestDist =
    bossPos !== null
      ? Math.min(
          ...playerFighters.map((ch) =>
            manhattan(positionOrDefault(ch.id), bossPos),
          ),
          Number.POSITIVE_INFINITY,
        )
      : null;
  const bossNearest =
    bossNearestDist !== null && Number.isFinite(bossNearestDist)
      ? bossNearestDist
      : null;

  const canClickCells =
    movingParticipantId !== null && canMoveHere(movingParticipantId);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-28 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        {trap?.armed && (
          <div className="panel p-4">
            <h3 className="font-display text-xl">Armadilha</h3>
            <p className="text-sm text-muted">
              Click Timer Event na célula {trap.cell}. Toque antes do tempo acabar.
            </p>
            <Button className="mt-2" onClick={disarm}>
              Desarmar
            </Button>
          </div>
        )}

        <div className={combatActive ? "max-lg:order-4" : "max-lg:order-1"}>
          <DiceTray last={last} onRoll={rollLoose} />
        </div>

        {combatActive && (
          <div className="panel max-lg:order-1 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg">Arena · 16 × 12</h2>
                <p className="text-[10px] text-muted">
                  16 colunas de largura · 12 linhas de altura
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted">
                  {role === "mestre"
                    ? movingParticipantId
                      ? "Escolha uma direção"
                      : "Selecione um participante"
                    : ownName
                      ? `Você move: ${ownName}`
                      : "Você move só o seu personagem"}
                </span>
                <div className="flex overflow-hidden rounded-md ring-1 ring-line" role="group" aria-label="Vista da arena">
                  {(["2d", "3d"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={arenaMode === mode}
                      onClick={() => chooseArenaMode(mode)}
                      className={`min-h-10 px-3 text-xs font-semibold lg:min-h-8 ${arenaMode === mode ? "bg-raised text-ink" : "text-muted"}`}
                    >
                      {mode === "2d" ? "2D" : "3D"}
                    </button>
                  ))}
                </div>
                {!show3d && (
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  title="Alternar entre a vista inclinada em perspectiva (2.5D) e a vista de cima"
                  onClick={() =>
                    setArenaView(arenaView === "2.5d" ? "topo" : "2.5d")
                  }
                >
                  Vista: {arenaView === "2.5d" ? "2.5D" : "de cima"}
                </Button>
                )}
              </div>
            </div>

            {usePlatis.getState().role === "mestre" && (
              <div className="mt-3">
                <label className="mb-1 block text-xs text-muted">Escolher arena</label>
                <select
                  className="h-10 w-full rounded-md border border-line bg-raised px-3 text-sm"
                  value={selectedArena}
                  onChange={(event) => { setSelectedArena(event.target.value); setCombatArena(event.target.value); }}
                >
                  {arenas.map(([file, label]) => (
                    <option key={file} value={file}>{label}</option>
                  ))}
                </select>
              </div>
            )}
            {role === "jogador" && (
              <div className="mt-3">
                <label className="mb-1 block text-xs text-muted">Sou o...</label>
                <select
                  className="h-10 w-full rounded-md border border-line bg-raised px-3 text-sm"
                  value={arenaIdentityName ?? ownName ?? ""}
                  onChange={(event) => setArenaIdentityName(event.target.value || null)}
                >
                  <option value="">Escolher personagem...</option>
                  {playerFighters.map((ch) => (
                    <option key={ch.id} value={ch.name}>{ch.name}</option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-muted">
                  {ownName
                    ? `Você move ${ownName} — o vínculo é pelo nome, igual ao kit e à árvore dele.`
                    : "Escolha quem você é para mover o seu personagem na arena."}
                </p>
              </div>
            )}
            <div className="mt-2 flex max-h-20 flex-wrap gap-1 overflow-y-auto">
              {Object.entries(combatPositions).map(([id]) => {
                const fighter = resolveFighter(id);
                if (!fighter) return null;
                const selected = movingParticipantId === id;
                const movable = canMoveHere(id);

                return (
                  <Button
                    key={id}
                    variant={selected ? "secondary" : "ghost"}
                    className="min-h-10 px-2.5 text-[11px] lg:min-h-7 lg:text-[10px]"
                    disabled={!movable}
                    title={movable ? undefined : "Só o Mestre move este participante — você move só o seu personagem"}
                    onClick={() => setMovingParticipantId(selected ? null : id)}
                  >
                    {id === BOSS_PARTICIPANT_ID ? "B" : combatEnemies[id] ? "E" : combatNpcIds.includes(id) ? "N" : "P"} · {fighter.name}
                  </Button>
                );
              })}
            </div>

            {/* O grid agora é o ArenaGrid: vista 2.5D (piso inclinado,
                tokens voadores flutuando) ou de cima. O clique cai na
                casa certa porque cada casa é um elemento próprio. */}
            {arenaMode === "3d" && !webglOk && (
              <p className="mt-2 text-center text-[11px] text-muted">
                Este aparelho não tem WebGL para a arena 3D — mostrando a vista 2D.
              </p>
            )}
            {show3d ? (
              <div className="mx-auto mt-2 w-full max-w-[760px]">
                <Arena3DErrorBoundary fallback={
                  <p className="p-4 text-center text-sm text-muted">
                    A arena 3D não abriu neste aparelho — toque em 2D para continuar na vista atual.
                  </p>
                }>
                  <Suspense fallback={<p className="p-4 text-center text-sm text-muted">Montando o tabuleiro 3D…</p>}>
                    <Arena3D
                      tokens={arenaTokens as Arena3DToken[]}
                      highlights={highlightByCell}
                      clickEnabled={canClickCells || trapMode}
                      onTokenClick={(id) => {
                        if (canMoveHere(id)) setMovingParticipantId(id);
                        else select("defender", id);
                      }}
                      onCellClick={(x, y) => {
                        if (trapMode && attacker && "classId" in attacker && attacker.classId === "armadilheiro") {
                          prepareArmadilha(attacker.id, x, y);
                          setTrapMode(false);
                          return;
                        }
                        if (!movingParticipantId) return;
                        sendCombatMove(movingParticipantId, x, y);
                      }}
                    />
                  </Suspense>
                </Arena3DErrorBoundary>
                <p className="mt-1 text-center text-[10px] text-muted">
                  Arraste para girar · pinça para zoom · toque numa peça para selecionar e numa casa acesa para mover
                </p>
              </div>
            ) : (
            <ArenaGrid
              arenaImage={selectedArena}
              view={arenaView}
              highlights={highlightByCell}
              tokens={arenaTokens}
              onCellClick={(x, y) => {
                if (trapMode && attacker && "classId" in attacker && attacker.classId === "armadilheiro") {
                  prepareArmadilha(attacker.id, x, y);
                  setTrapMode(false);
                  return;
                }
                if (!movingParticipantId) return;
                sendCombatMove(movingParticipantId, x, y);
              }}
              clickEnabled={canClickCells || trapMode}
            />
            )}

            {/* Armadilheiro — Armadilha Mortal: as casas armadas são
                escondidas dos jogadores; só o mestre vê (selo em
                texto, padrão do estado escondido do Caçador). */}
            {role === "mestre" && classArmadilheiroTraps(combatPassiveState).length > 0 && (
              <p className="mt-2 text-center text-[11px] text-amber-300">
                🪤 Armadilhas escondidas (só o mestre vê):{" "}
                {classArmadilheiroTraps(combatPassiveState)
                  .map((t) => `(${t.x},${t.y}) de ${characters[t.ownerId]?.name ?? "Armadilheiro"}`)
                  .join(" · ")}
              </p>
            )}
            {trapMode && (
              <p className="mt-2 text-center text-[11px] font-semibold text-amber-300">
                Clique numa casa do grid para preparar a armadilha escondida nela (gasta a ação do turno).
              </p>
            )}
            <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-muted">
              <span><span className="text-amber-400">■</span> Alcance {previewSkill ? `de ${previewSkill.name}` : "do ataque básico"}</span>
              <span><span className="text-red-400">■</span> Área de acerto</span>
              <span><span className="text-emerald-400">■</span> Onde dá para andar</span>
              <span>🪽 No ar (voando) — corpo a corpo não alcança</span>
            </div>
            {/* Legenda das áreas nomeadas do mapa (só cenário, sem
                efeito no combate). */}
            <div className="mt-1 hidden flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-muted sm:flex">
              {ARENA_MAP_AREAS.map((area) => (
                <span key={area.id} className="flex items-center gap-1">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-white/20"
                    style={{ background: area.labelColor }}
                    aria-hidden="true"
                  />
                  {area.emoji} {area.name}
                </span>
              ))}
            </div>
            {movingParticipantId && movingRemaining !== null && (
              <p className="mt-1 text-center text-[11px]">
                Movimento de {characters[movingParticipantId]?.name ?? combatEnemies[movingParticipantId]?.name ?? "—"}: {movingRemaining}/{MOVE_PER_TURN} casas neste turno
              </p>
            )}
            {attacker && defender && !classDuelistaCanInteract(combatPassiveState, attacker.id, defender.id) && (
              <p className="mt-1 text-center text-[11px] font-semibold text-red-400">
                ⚠ {defender.name} está isolado pelo Domínio do Duelo — só os participantes do Domínio interagem entre si
              </p>
            )}
            {attacker && defender && defenderDist !== null && (
              <p className={`mt-1 text-center text-[11px] ${outOfRange ? "font-semibold text-red-400" : "text-muted"}`}>
                {blockedByAir
                  ? `⚠ ${defender.name} está no ar — corpo a corpo não alcança (só skills à distância)`
                  : outOfRange
                    ? `⚠ ${defender.name} está fora de alcance — ${defenderDist} casas (alcance ${previewInfo.range})`
                    : `${defender.name} está a ${defenderDist} ${defenderDist === 1 ? "casa" : "casas"} (alcance ${previewInfo.range})`}
              </p>
            )}
            {combatMode === "world-boss" && worldBossCombat && bossName && (
              <p className={`mt-1 text-center text-[11px] ${bossAirborne ? "font-semibold text-sky-300" : "text-muted"}`}>
                {bossAirborne
                  ? `🪽 ${bossName} está no ar — corpo a corpo não alcança (só skills à distância)`
                  : `${bossName} está no chão`}
                {bossNearest !== null
                  ? ` · jogador mais próximo a ${bossNearest} ${bossNearest === 1 ? "casa" : "casas"}`
                  : ""}
              </p>
            )}
            {previewSkill && previewSkillId && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 rounded-md border border-line bg-raised/40 p-2">
                <span className="text-xs">
                  {previewSkill.name} — alcance {previewInfo.range} · {previewInfo.target === "area" ? `área (raio ${previewInfo.radius})` : "alvo único"}
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    rollCombat(previewSkill.type === "ataque-magico" ? "magical" : "physical", previewSkillId);
                    setPreviewSkillId(null);
                  }}
                >
                  Rolar agora
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPreviewSkillId(null)}>
                  Cancelar
                </Button>
              </div>
            )}

            <div className="mt-3 flex flex-col items-center gap-1">
              <Button
                size="icon"
                variant="secondary"
                disabled={!movingParticipantId || !canMoveHere(movingParticipantId)}
                onClick={() => movingParticipantId && moveArenaBy(movingParticipantId, 0, -1)}
                aria-label="Mover para frente"
              >↑</Button>
              <div className="flex gap-2">
                <Button
                  size="icon"
                  variant="secondary"
                  disabled={!movingParticipantId || !canMoveHere(movingParticipantId)}
                  onClick={() => movingParticipantId && moveArenaBy(movingParticipantId, -1, 0)}
                  aria-label="Mover para esquerda"
                >←</Button>
      <Button
                  size="icon"
                  variant="secondary"
                  disabled={!movingParticipantId || !canMoveHere(movingParticipantId)}
                  onClick={() => movingParticipantId && moveArenaBy(movingParticipantId, 1, 0)}
                  aria-label="Mover para direita"
                >→</Button>
              </div>
              <Button
                size="icon"
                variant="secondary"
                disabled={!movingParticipantId || !canMoveHere(movingParticipantId)}
                onClick={() => movingParticipantId && moveArenaBy(movingParticipantId, 0, 1)}
                aria-label="Mover para trás"
              >↓</Button>
            </div>

            <div className="mt-2 flex justify-center gap-3 text-[9px] text-muted">
              <span>P = Jogador</span>
              <span>N = NPC aliado</span>
              <span>E = Inimigo</span>
              <span>B = World Boss</span>
            </div>
          </div>
        )}

        {combatMode === "world-boss" && worldBossCombat && (
          <div className="max-lg:order-2"><WorldBossCombatPanel /></div>
        )}

        {combatMode !== "world-boss" && (
        <div className="panel max-lg:order-2 p-4">
          <h2 className="font-display text-2xl">Resolução D20</h2>
          <details className="mt-1">
            <summary className="min-h-9 cursor-pointer py-1.5 text-xs text-muted underline-offset-4 hover:underline">
              Como resolve — regras resumidas
            </summary>
            <p className="text-xs text-muted">
              Ataque físico: D20 + ATK contra D20 + DEF. Ataque mágico: D20 + ATK MGC contra
              D20 + RES. Maior total acerta. Crítico do ataque básico: 15–19 ×2, 20 ×3. Dano
              básico rola D[ATK] ou D[ATK MGC]; habilidade ofensiva causa o dano máximo do
              atributo + efeito, com crítico no máximo ×2 (habilidade com crítico próprio ou
              vários golpes não critica). Contra-ataque: defensor tira acima de 13 e atacante
              abaixo de 8 no D20.
            </p>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            {role === "mestre" && (
              <>
                <Button disabled={combatActive} onClick={startCombat}>
                  {combatActive ? "Combate em andamento" : "Iniciar combate"}
                </Button>
                {combatActive && (
                  <Button variant="secondary" onClick={() => endCombat()}>
                    Encerrar combate
                  </Button>
                )}
              </>
            )}
            {/* Chamado Temporal — Rita (personagem especial,
                Chronums/Atemporal/Luz): 1x por batalha, máx. 3
                participações por dia, fica 3 turnos e some. Botão
                liberado direto para mestre e players (Jota,
                12/12/2026); limites continuam valendo. */}
            <div className="flex flex-col gap-1">
                  <Button
                    variant="outline"
                    disabled={ritaButton.disabled}
                    title={ritaButton.reason ?? "Invocar a Rita no combate"}
                    onClick={() => {
                      if (summonRita()) {
                        setRitaSummonError(null);
                      } else {
                        setRitaSummonError(
                          ritaButton.reason ?? "Rita já está no combate.",
                        );
                      }
                    }}
                  >
                    ⏳ Chamado Temporal
                  </Button>
                  <p className="text-[11px] text-muted">
                    {ritaButton.activeTurn !== null
                      ? `Rita em combate — turno ${ritaButton.activeTurn} de 3 · ${ritaButton.remainingToday} de ${RITA_SUMMON_MAX_PER_DAY} hoje`
                      : `${ritaButton.remainingToday} de ${RITA_SUMMON_MAX_PER_DAY} participações hoje`}
                  </p>
              {ritaSummonError && (
                <p className="text-[11px] font-semibold text-red-400">
                  {ritaSummonError}
                </p>
              )}
            </div>
            {role !== "mestre" && (
              <p className="text-xs text-muted">
                {combatActive
                  ? "Combate em andamento — apenas o Mestre controla o início e o fim."
                  : "Aguardando o Mestre iniciar o combate."}
              </p>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <FighterPick
              label="Atacante"
              current={attackerId}
              roster={roster}
              onPick={(id) => select("attacker", id)}
            />
            <FighterPick
              label="Defensor"
              current={defenderId}
              roster={roster}
              onPick={(id) => select("defender", id)}
            />
          </div>
          {combatActive && combatMode === "normal" && combatParticipants
            .map((id) => characters[id])
            .filter((ch) => ch && ch.classId === "xama")
            .map((ch) => {
              // Xamã — Pacto dos Espíritos: a escolha é no início da
              // batalha, por quem controla o Xamã; escolhido, fica
              // travado até o fim dela (na próxima batalha escolhe de
              // novo). Sem escolha, nenhum ramo fica ativo.
              const spirit = classXamaSpirit(combatPassiveState, ch);
              const def = XAMA_SPIRITS.find((s) => s.id === spirit);
              return (
                <div key={ch.id} className="mt-3 flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-muted">
                    {ch.name} — Pacto dos Espíritos:
                  </span>
                  {def ? (
                    <span className="text-[11px] font-semibold" title={`${def.detail} (travado até o fim desta batalha)`}>
                      {def.name} (travado até o fim da batalha)
                    </span>
                  ) : (
                    XAMA_SPIRITS.map((s) => (
                      <Button
                        key={s.id}
                        size="sm"
                        variant="secondary"
                        type="button"
                        title={`${s.detail} — vale até o fim desta batalha, sem troca durante ela`}
                        onClick={() => chooseXamaSpirit(ch.id, s.id)}
                      >
                        {s.name}
                      </Button>
                    ))
                  )}
                </div>
              );
            })}
<div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={!combatActive}
              onClick={nextTurn}
            >
              Próximo Turno
            </Button>
            {attacker && "classId" in attacker && attacker.classId === "guerreiro" && (
              <div className="flex flex-wrap gap-1">
                {(["ofensiva", "defensiva", "mobilidade"] as const).map((st) => (
                  <Button key={st} size="sm" variant="secondary" type="button" onClick={() => setWarriorStance(attacker.id, st)}>
                    Postura {st}
                  </Button>
                ))}
              </div>
            )}
            {attacker && "raceId" in attacker && attacker.raceId === "doppelganger" && defender && (
              <Button size="sm" variant="secondary" type="button" onClick={() => assimilateTarget(attacker.id, defender.id)}>
                Assimilar alvo
              </Button>
            )}
            {attacker && "classId" in attacker && attacker.classId === "cavaleiro" && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} onClick={() => armCavaleiroInvestida(attacker.id)}>
                Armar Investida
              </Button>
            )}
            {attacker && "classId" in attacker && attacker.classId === "monge" && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} onClick={() => meditateMonge(attacker.id)}>
                Meditar (adiar turno)
              </Button>
            )}
            {attacker && "classId" in attacker && attacker.classId === "oraculo" && (() => {
              // Presságio: o inimigo previsto é o DEFENSOR selecionado
              // (seletor acima); os 3 botões escolhem o tipo da próxima
              // ação dele. Prever gasta a ação do turno.
              const prep = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:oraculo:prep",
              );
              const stacks = prep?.stacks ?? 0;
              const pendingKind = typeof prep?.meta?.predictKind === "string" ? prep.meta.predictKind : null;
              return (
                <span className="inline-flex flex-wrap items-center gap-1">
                  {([
                    ["ataque", "Prever: ele vai atacar"],
                    ["movimento", "Prever: ele vai se mover"],
                    ["skill", "Prever: ele vai usar skill"],
                  ] as const).map(([kind, label]) => (
                    <Button
                      key={kind}
                      size="sm"
                      variant="secondary"
                      type="button"
                      disabled={!combatActive || !defender || defender.id === attacker.id}
                      title={defender
                        ? `Presságio (stacks ${stacks}/3): prevê que a próxima ação de ${defender.name} será ${kind} — acertar dá +1 stack; com 3, o próximo ataque dele contra o Oráculo é evitado (dano 0). Prever gasta a ação do turno.`
                        : "Selecione o inimigo no seletor Defensor para prever a próxima ação dele"}
                      onClick={() => defender && predictOraculo(attacker.id, defender.id, kind)}
                    >
                      {label}
                    </Button>
                  ))}
                  <span className="text-[11px] text-muted">
                    Presságio {stacks}/3{pendingKind ? ` · previsão pendente: ${pendingKind}` : ""}
                  </span>
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "armadilheiro" && (() => {
              const count = classArmadilheiroTraps(combatPassiveState, attacker.id).length;
              return (
                <Button
                  size="sm"
                  variant={trapMode ? "default" : "secondary"}
                  type="button"
                  disabled={!combatActive || count >= 3}
                  title={count >= 3
                    ? "Máx. 3 armadilhas ativas — uma precisa disparar para preparar outra"
                    : "Preparar é a ação do turno: clique e depois escolha a casa no grid; a armadilha fica escondida (só o mestre vê a casa) e dispara em quem pisar"}
                  onClick={() => setTrapMode(!trapMode)}
                >
                  {trapMode ? "Cancelar armadilha" : `Preparar armadilha escondida (${count}/3)`}
                </Button>
              );
            })()}
            {role === "mestre" && classArmadilheiroPendings(combatPassiveState).map((pend) => (
              <span key={pend.pendingId} className="inline-flex flex-wrap items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-1">
                <span className="text-[11px]">
                  🪤 {characters[pend.victimId]?.name ?? combatEnemies[pend.victimId]?.name ?? "Vítima"} pisou numa armadilha de {characters[pend.ownerId]?.name ?? "Armadilheiro"} — mestre, escolha o tipo:
                </span>
                {ARMADILHA_TIPOS.map(({ tipo, label, detail }) => (
                  <Button
                    key={tipo}
                    size="sm"
                    variant="secondary"
                    type="button"
                    disabled={!combatActive}
                    title={detail}
                    onClick={() => resolveArmadilha(pend.pendingId, tipo)}
                  >
                    {label}
                  </Button>
                ))}
              </span>
            ))}
            {attacker && "classId" in attacker && attacker.classId === "necromante" && (() => {
              // Servos da Morte: reviver é a ação do turno do
              // Necromante. Botão por cadáver registrado — inimigo do
              // PvE volta como Servo (3 Almas, máx. 3 Servos); personagem
              // caído pode voltar como Servo (era rival) ou como aliado
              // com 10 HP (15 Almas) — o motor não tem times, quem
              // controla o Necromante escolhe. O Servo/aliado age logo
              // depois do Necromante.
              const almas = classNecromanteAlmas(combatPassiveState, attacker.id);
              const servos = classNecromanteServos(combatPassiveState, attacker.id);
              const corpses = classNecromanteCorpses(combatPassiveState)
                .filter((c) => c.id !== attacker.id && !combatParticipants.includes(c.id));
              return (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-muted">
                    Servos da Morte: Almas {almas}/15 · Servos {servos.length}/3
                    {corpses.length === 0 ? " · nenhum cadáver revivível" : ""}
                  </span>
                  {corpses.map((corpse) => (
                    <span key={corpse.id} className="inline-flex flex-wrap items-center gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        type="button"
                        disabled={!combatActive || almas < 3 || servos.length >= 3}
                        title={servos.length >= 3
                          ? "Máx. 3 Servos ativos — um precisa cair para reviver outro"
                          : almas < 3
                            ? `Precisa de 3 Almas (tem ${almas})`
                            : `Reviver ${corpse.name} como Servo com 50% dos atributos (consome 3 Almas; gasta a ação do turno; o Servo age logo depois do Necromante)`}
                        onClick={() => reviveNecromanteServo(attacker.id, corpse.id)}
                      >
                        Reviver Servo: {corpse.name} (3 Almas)
                      </Button>
                      {corpse.kind === "character" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          type="button"
                          disabled={!combatActive || almas < 15}
                          title={almas < 15
                            ? `Precisa de 15 Almas (tem ${almas})`
                            : `Reviver ${corpse.name} como aliado com 10 HP (consome as 15 Almas; gasta a ação do turno; ele age logo depois do Necromante)`}
                          onClick={() => reviveNecromanteAlly(attacker.id, corpse.id)}
                        >
                          Reviver aliado: {corpse.name} (15 Almas, 10 HP)
                        </Button>
                      )}
                    </span>
                  ))}
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "invocador" && (() => {
              // Vínculo de Invocação: invocar é a ação do turno e custa
              // 10 MP (quem clica é quem controla o Invocador — não é
              // concessão do mestre). 1 criatura ativa; invocar outra
              // substitui a atual. Diferente da anterior = +1 stack;
              // com 5 stacks e nível 20, o botão do ALEISTER libera
              // (consome os stacks, dobro dos atributos básicos). A
              // criatura age logo depois do Invocador.
              const stacks = classInvocadorStacks(combatPassiveState, attacker.id);
              const last = classInvocadorLast(combatPassiveState, attacker.id);
              const active = classInvocadorSummons(combatPassiveState, attacker.id);
              const aleisterReady = stacks >= INVOCADOR_MAX_STACKS && attacker.level >= INVOCADOR_ALEISTER_LEVEL;
              const semMp = attacker.current.mp < INVOCADOR_SUMMON_MP_COST;
              return (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-muted">
                    Vínculo de Invocação: stacks {stacks}/{INVOCADOR_MAX_STACKS}
                    {active.length ? ` · em campo: ${active[0].creatureName}` : " · nenhuma criatura em campo"}
                    {last ? ` · anterior: ${last === INVOCADOR_ALEISTER_ID ? "ALEISTER" : (classInvocadorCreature(last)?.name ?? last)}` : ""}
                  </span>
                  {INVOCADOR_CREATURES.map((creature) => (
                    <Button
                      key={creature.id}
                      size="sm"
                      variant="secondary"
                      type="button"
                      disabled={!combatActive || semMp}
                      title={semMp
                        ? `Precisa de ${INVOCADOR_SUMMON_MP_COST} MP (tem ${attacker.current.mp})`
                        : `Invocar ${creature.name} (${creature.detail}; atributos derivados dos do Invocador) por ${INVOCADOR_SUMMON_MP_COST} MP — gasta a ação do turno, substitui a invocação atual e age logo depois do Invocador${last === creature.id ? "; mesma criatura da anterior: sem stack" : "; diferente da anterior: +1 stack"}`}
                      onClick={() => summonInvocadorCreature(attacker.id, creature.id)}
                    >
                      Invocar {creature.name} ({INVOCADOR_SUMMON_MP_COST} MP)
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    disabled={!combatActive || semMp || !aleisterReady}
                    title={aleisterReady
                      ? (semMp
                        ? `Precisa de ${INVOCADOR_SUMMON_MP_COST} MP (tem ${attacker.current.mp})`
                        : `Invocar ALEISTER por ${INVOCADOR_SUMMON_MP_COST} MP — consome os ${INVOCADOR_MAX_STACKS} stacks, dobro dos atributos básicos do Invocador, substitui a invocação atual e age logo depois dele`)
                      : stacks < INVOCADOR_MAX_STACKS
                        ? `ALEISTER exige ${INVOCADOR_MAX_STACKS} stacks (tem ${stacks}) e nível ${INVOCADOR_ALEISTER_LEVEL}`
                        : `ALEISTER exige nível ${INVOCADOR_ALEISTER_LEVEL} (está no nível ${attacker.level})`}
                    onClick={() => summonInvocadorCreature(attacker.id, INVOCADOR_ALEISTER_ID)}
                  >
                    Invocar ALEISTER ({INVOCADOR_SUMMON_MP_COST} MP)
                  </Button>
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "cavaleiro-celeste" && (() => {
              const celAr = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:celeste:ar",
              );
              const celDescida = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:celeste:descida",
              );
              const celAereo = celAr?.meta?.aereo === true;
              const celUsou = celDescida?.meta?.used === true;
              return (
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  disabled={!combatActive || !defender || !celAereo || celUsou}
                  title={celAereo
                    ? "Ação livre 1x por turno enquanto aéreo: ataque com +30% de dano e pousa no chão, sem gastar a ação do turno"
                    : "No chão: a Descida Celestial exige estar no ar"}
                  onClick={() => descidaCelestial(attacker.id)}
                >
                  Descida Celestial (+30%, ação livre){celAereo ? "" : " — no chão"}
                </Button>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "gladiador" && defender && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} onClick={() => setGladiadorAdversary(attacker.id, defender.id)}>
                Marcar Adversário
              </Button>
            )}
            {role === "mestre" && defender && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} title="Estado escondido: some do grid dos jogadores; Caçador vê pelo Rastro de Sangue a ≤50% de HP (só ele); Batedor detecta a até 6 casas e revela aos aliados por 2 turnos" onClick={() => setCombatHidden(defender.id, !combatIsHidden(combatPassiveState, defender.id))}>
                {combatIsHidden(combatPassiveState, defender.id) ? "Revelar defensor" : "Esconder defensor"}
              </Button>
            )}
            {attacker && "classId" in attacker && attacker.classId === "artifice" && (() => {
              // Mestre das Criações: criar projeto é a ação do turno
              // e custa 10 MP (quem clica é quem controla o
              // Artífice — não é concessão do mestre). Ordem
              // 1→2→3→Engenhoca Viva; projetos coexistem (1 de
              // cada), destruído pode ser refeito e cada um age
              // logo depois do Artífice.
              const completed = classArtificeCompleted(combatPassiveState, attacker.id);
              const active = classArtificeProjects(combatPassiveState, attacker.id);
              const semMp = attacker.current.mp < ARTIFICE_PROJECT_MP_COST;
              return (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-muted">
                    Mestre das Criações: completados {completed.filter((t) => t <= 3).length}/3
                    {active.length ? ` · em campo: ${active.map((pr) => pr.projectName).join(", ")}` : " · nenhum projeto em campo"}
                  </span>
                  {ARTIFICE_PROJECTS.map((project) => {
                    const can = classArtificeCanCreate(combatPassiveState, attacker, project.tier);
                    const isEngenhoca = project.tier === ARTIFICE_ENGENHOCA_TIER;
                    return (
                      <Button
                        key={project.tier}
                        size="sm"
                        variant="secondary"
                        type="button"
                        disabled={!combatActive || semMp || !can.ok}
                        title={!can.ok
                          ? `${project.name}: ${can.reason}`
                          : semMp
                            ? `Precisa de ${ARTIFICE_PROJECT_MP_COST} MP (tem ${attacker.current.mp})`
                            : `Criar ${project.name} (${project.detail} do Artífice) por ${ARTIFICE_PROJECT_MP_COST} MP — gasta a ação do turno, entra como entidade e age logo depois do Artífice${isEngenhoca ? "; soma aos projetos em campo" : ""}`}
                        onClick={() => createArtificeProject(attacker.id, project.tier as 1 | 2 | 3 | 4)}
                      >
                        Criar {project.name} ({ARTIFICE_PROJECT_MP_COST} MP)
                      </Button>
                    );
                  })}
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "duelista" && (() => {
              // Domínio do Duelo: cada acerto +1 stack; aos 3 puxa
              // os atingidos (capacidade cresce a cada vitória:
              // 1 → 2 → 3) para o combate separado. Criar o Clone
              // (50%) é a ação do turno e custa 10 EST; dentro do
              // Domínio ele entra junto (1 por ativação).
              const domain = classDuelistaDomain(combatPassiveState, attacker.id);
              const stacks = classDuelistaStacks(combatPassiveState, attacker.id);
              const capacity = classDuelistaCapacity(combatPassiveState, attacker.id);
              const cloneId = classDuelistaClone(combatPassiveState, attacker.id);
              const can = classDuelistaCanCreateClone(combatPassiveState, attacker);
              const semEst = attacker.current.est < DUELISTA_CLONE_EST_COST;
              const pulledNames = domain
                ? domain.pulledIds.map((id) => characters[id]?.name ?? combatEnemies[id]?.name ?? id).join(", ")
                : "";
              const sideCount = 1 + (cloneId ? 1 : 0);
              return (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-muted">
                    {domain
                      ? `Domínio do Duelo ${domain.pulledIds.length}x${sideCount} — puxado(s): ${pulledNames} · +25% contra eles${cloneId ? " · Clone em campo" : ""}`
                      : `Domínio do Duelo: stacks ${stacks}/3 · próxima ativação leva até ${capacity} atingido(s)${cloneId ? " · Clone em campo" : ""}`}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    disabled={!combatActive || semEst || !can.ok}
                    title={!can.ok
                      ? `Clone: ${can.reason}`
                      : semEst
                        ? `Precisa de ${DUELISTA_CLONE_EST_COST} EST (tem ${attacker.current.est})`
                        : `Criar Clone com 50% dos atributos por ${DUELISTA_CLONE_EST_COST} EST — gasta a ação do turno, age logo depois do Duelista${domain ? " e entra no Domínio" : ""}; se Original ou Clone cair, o sobrevivente vira o Original`}
                    onClick={() => createDuelistaClone(attacker.id)}
                  >
                    Criar Clone ({DUELISTA_CLONE_EST_COST} EST)
                  </Button>
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "cronomante" && defender && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} onClick={() => tryCronomanteRewind(attacker.id, defender.id)}>
                Retrocesso Temporal
              </Button>
            )}
            {attacker && "classId" in attacker && attacker.classId === "paladino" && defender && (
              <Button size="sm" variant="secondary" type="button" disabled={!combatActive} onClick={() => setPaladinoOath(attacker.id, defender.id)}>
                Juramento (alvo)
              </Button>
            )}
            {role === "mestre" && attacker && "classId" in attacker && attacker.classId === "domador" && (() => {
              const laco = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:domador:laco",
              );
              const beastHp = typeof laco?.meta?.beastHp === "number" ? laco.meta.beastHp : 0;
              const beastMaxHp = typeof laco?.meta?.beastMaxHp === "number" ? laco.meta.beastMaxHp : 0;
              const beastRank = typeof laco?.meta?.rank === "string" ? laco.meta.rank : "D";
              const feraViva = Boolean(laco?.active) && beastHp > 0;
              return (
                <span className="inline-flex items-center gap-1">
                  <select
                    aria-label="Rank da fera"
                    className="h-8 rounded-md border border-line bg-raised px-1 text-xs"
                    value={domadorRank}
                    disabled={!combatActive || feraViva}
                    onChange={(event) => setDomadorRank(event.target.value as CompanionRank)}
                  >
                    {COMPANION_RANKS.map(({ rank, pct }) => (
                      <option key={rank} value={rank}>{rank} · {pct}%</option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    disabled={!combatActive || feraViva}
                    title={feraViva
                      ? `Fera rank ${beastRank} ativa (HP ${beastHp}/${beastMaxHp}) — assume 20% do dano; +2 AGI enquanto viva`
                      : "O mestre vincula a fera no rank escolhido (HP base = % do HP máximo do Domador, arredondado pra cima)"}
                    onClick={() => setDomadorBond(attacker.id, domadorRank)}
                  >
                    Laço Bestial{feraViva ? ` (rank ${beastRank} · HP ${beastHp}/${beastMaxHp})` : ""}
                  </Button>
                </span>
              );
            })()}
            {role === "mestre" && attacker && "classId" in attacker && attacker.classId === "mestre-de-marionetes" && (() => {
              const fio = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:marionete:fio",
              );
              const puppetHp = typeof fio?.meta?.puppetHp === "number" ? fio.meta.puppetHp : 0;
              const puppetMaxHp = typeof fio?.meta?.puppetMaxHp === "number" ? fio.meta.puppetMaxHp : 0;
              const puppetRank = typeof fio?.meta?.rank === "string" ? fio.meta.rank : "D";
              const marioneteAtiva = Boolean(fio?.active) && puppetHp > 0;
              const marioneteCheia = marioneteAtiva && puppetHp >= puppetMaxHp;
              const marioneteDanificada = marioneteAtiva && !marioneteCheia;
              return (
                <span className="inline-flex max-w-full flex-wrap items-center gap-1">
                  <select
                    aria-label="Rank da marionete"
                    className="h-8 rounded-md border border-line bg-raised px-1 text-xs"
                    value={marioneteRank}
                    disabled={!combatActive || marioneteDanificada}
                    onChange={(event) => setMarioneteRank(event.target.value as CompanionRank)}
                  >
                    {COMPANION_RANKS.map(({ rank, pct }) => (
                      <option key={rank} value={rank}>{rank} · {pct}%</option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    disabled={!combatActive || marioneteDanificada}
                    title={marioneteDanificada
                      ? `Marionete rank ${puppetRank} ativa (HP ${puppetHp}/${puppetMaxHp}) — o dano recebido divide ¾ Mestre / ¼ Marionete`
                      : marioneteCheia
                        ? "Define/troca o rank da Marionete cheia (HP base = % do HP máximo do Mestre, arredondado pra cima)"
                        : "Cria uma nova Marionete cheia no rank escolhido; descarta uma Sombraneco ainda pronta"}
                    onClick={() => recreateMarionete(attacker.id, marioneteRank)}
                  >
                    {marioneteCheia ? "Definir rank da Marionete" : "Nova Marionete"}{marioneteAtiva ? ` (rank ${puppetRank} · HP ${puppetHp}/${puppetMaxHp})` : ""}
                  </Button>
                </span>
              );
            })()}
            {attacker && "classId" in attacker && attacker.classId === "mestre-de-marionetes" && defender && (() => {
              const fio = combatPassiveState.entries.find(
                (e) => e.characterId === attacker.id && e.id === "class:marionete:fio",
              );
              const sombranecoPronta = fio?.meta?.sombraneco === true;
              return (
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  disabled={!combatActive || !sombranecoPronta}
                  title={sombranecoPronta
                    ? "Ação livre na sua vez: imobiliza o defensor selecionado por 1 turno (1 uso por marionete perdida)"
                    : "Perca a Marionete (HP dela zerado) para desbloquear a Sombraneco"}
                  onClick={() => useSombraneco(attacker.id, defender.id)}
                >
                  Marionete Sombraneco (imobilizar defensor){sombranecoPronta ? "" : " — sem marionete perdida"}
                </Button>
              );
            })()}
            <Button disabled={!attacker || !defender} onClick={() => rollCombat("physical")}>
              Ataque físico
            </Button>
            <Button variant="secondary" disabled={!attacker || !defender} onClick={() => rollCombat("magical")}>
              Ataque mágico
            </Button>
            {attacker && "name" in attacker && getCharacterKit(attacker)?.skills
              .filter((sk) => !sk.brasaoLevel || characterBrasaoLevel(attacker) >= sk.brasaoLevel)
              .map((sk) => {
                const fullId = `kit:${sk.id}`;
                const selected = previewSkillId === fullId;
                return (
                  <Button
                    key={sk.id}
                    variant={selected ? "default" : "outline"}
                    disabled={!combatActive}
                    onClick={() => {
                      // 1º clique mostra a área no grid; 2º clique rola.
                      if (selected) {
                        rollCombat(sk.type === "ataque-magico" ? "magical" : "physical", fullId);
                        setPreviewSkillId(null);
                      } else {
                        setPreviewSkillId(fullId);
                      }
                    }}
                  >
                    {selected ? `Rolar: ${sk.name}` : sk.name}
                  </Button>
                );
              })}
            {attacker?.skills
              .filter((sk) => sk.status === "approved" && sk.name)
              .sort((a, b) => a.slot - b.slot)
              .map((sk) => {
                const selected = previewSkillId === sk.id;
                return (
                  <Button
                    key={sk.id}
                    variant={selected ? "default" : "outline"}
                    disabled={!defender}
                    onClick={() => {
                      // 1º clique mostra a área no grid; 2º clique rola.
                      if (selected) {
                        rollCombat(
                          sk.type === "ataque-magico" ? "magical" : "physical",
                          sk.id,
                        );
                        setPreviewSkillId(null);
                      } else {
                        setPreviewSkillId(sk.id);
                      }
                    }}
                  >
                    {selected ? `Rolar: ${sk.name}` : sk.name}
                  </Button>
                );
              })}
          </div>
          {attacker && "raceId" in attacker && combatActive && (
            <div className="mt-3">
              <p className="mb-1 text-xs font-medium text-muted">Passivas (atacante)</p>
              <PassiveIndicators
                items={listPassiveVisuals(attacker, finalStats(attacker).hp, combatPassiveState)}
              />
            </div>
          )}
          {defender && "raceId" in defender && combatActive && (
            <div className="mt-2">
              <p className="mb-1 text-xs font-medium text-muted">Passivas (defensor)</p>
              <PassiveIndicators
                items={listPassiveVisuals(defender as Character, finalStats(defender as Character).hp, combatPassiveState)}
              />
            </div>
          )}

          <div className="mt-3 rounded-md border border-line bg-raised/40 p-3">
            <p className="mb-2 text-xs font-medium text-muted">NPCs — entrar na batalha</p>
            {visibleNpcs.length === 0 ? (
              <p className="text-xs text-muted">Nenhum NPC criado. Publique um personagem como NPC ou crie no painel do mestre.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {visibleNpcs.map((npc) => (
                  <li key={npc.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-ink">{npc.name} <span className="text-xs text-muted">Nv.{npc.level}</span></span>
                    <span className="flex gap-1">
                      <Button size="sm" variant="secondary" type="button" onClick={() => addNpcToCombat(npc.id)}>
                        Aliado
                      </Button>
                      <Button size="sm" variant="outline" type="button" onClick={() => addNpcAsEnemy(npc.id)}>
                        Inimigo
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {pending && (
                 <div className="mt-3 flex flex-wrap gap-2 rounded-md bg-raised p-3">
              <p className="w-full text-sm">Reação do defensor</p>
              <Button onClick={() => resolveCounter("attack")}>Contra-atacar (−3 EST)</Button>
              <Button variant="secondary" onClick={() => resolveCounter("defend")}>
                Esquivar / Defender
              </Button>
            </div>
          )}
        </div>
        )}

        <div className="panel max-lg:order-3 max-h-72 overflow-auto p-4">
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-display text-xl">Log</h3><Button size="sm" variant="outline" onClick={clearCombatLog} disabled={log.length === 0}>Limpar Log</Button></div>
          {log.length === 0 && <p className="text-sm text-muted">Aguardando rolagem.</p>}
          <ul className="space-y-2">
            {log.map((e) => {
              const st = LOG_KIND_STYLE[e.kind] ?? LOG_KIND_STYLE.system;
              return (
                <li
                  key={e.id}
                  className={`border-l-2 py-0.5 pl-2 text-sm ${e.kind === "miss" ? "text-muted" : ""} ${e.kind === "crit" ? "font-medium" : ""}`}
                  style={{ borderColor: st.color, background: st.bg }}
                >
                  <span
                    className="mr-2 text-[10px] font-semibold tracking-wide uppercase"
                    style={{ color: st.color }}
                  >
                    {st.label}
                  </span>
                  {logTextWithBoldNumbers(e.text, e.kind === "hit" || e.kind === "crit" || e.kind === "heal")}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        {worldBossId && <WorldBossCard bossId={worldBossId} level={12} compact={false} />}
        {combatMode !== "world-boss" && (
          <>
            {attacker && !attackerEnemy && <CharacterCard character={attacker} compact />}
        {attackerEnemy && (
          <div className="panel p-4">
            <p className="font-display text-xl">{attackerEnemy.name}</p>
            <p className="text-xs text-muted">
              {attackerEnemy.kind === "boss" ? "Boss" : "Monstro"} · Nv. {attackerEnemy.level}
            </p>
            <div className="mt-2 space-y-1.5">
              <StatBar label="HP" value={attackerEnemy.current.hp} max={attackerEnemy.stats.hp} tone="hp" />
              <StatBar label="MP" value={attackerEnemy.current.mp} max={attackerEnemy.stats.mp} tone="mp" />
              <StatBar label="EST" value={attackerEnemy.current.est} max={attackerEnemy.stats.est} tone="est" />
            </div>
          </div>
        )}

        {defender && !defenderEnemy && <CharacterCard character={defender} compact />}
        {defenderEnemy && (
          <div className="panel p-4">
            <p className="font-display text-xl">{defenderEnemy.name}</p>
            <p className="text-xs text-muted">
              {defenderEnemy.kind === "boss" ? "Boss" : "Monstro"} · Nv. {defenderEnemy.level}
            </p>
            <div className="mt-2 space-y-1.5">
              <StatBar label="HP" value={defenderEnemy.current.hp} max={defenderEnemy.stats.hp} tone="hp" />
              <StatBar label="MP" value={defenderEnemy.current.mp} max={defenderEnemy.stats.mp} tone="mp" />
              <StatBar label="EST" value={defenderEnemy.current.est} max={defenderEnemy.stats.est} tone="est" />
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

function FighterPick({
  label,
  current,
  roster,
  onPick,
}: {
  label: string;
  current: string | null;
  roster: (Character | CombatEnemy)[];
  onPick: (id: string) => void;
}) {
  return (
    <div>
      <p className="mb-1 text-[10px] tracking-wide text-muted uppercase">{label}</p>
      <select
        className="h-11 w-full rounded-md bg-raised px-3 text-sm"
        value={current ?? ""}
        onChange={(e) => onPick(e.target.value)}
      >
        <option value="">Escolher</option>
        {roster.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
