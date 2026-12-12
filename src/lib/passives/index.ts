export type {
  PassiveCombatState,
  PassiveRuntimeEntry,
  PassiveVisual,
  PassiveContext,
  StatMods,
  PassiveOrigin,
  PassiveTrigger,
} from "./types";

export {
  emptyPassiveState,
  raceStatMods,
  applyStatMods,
  raceStunChance,
  raceAvoidAttack,
  raceDamageDealtMult,
  raceOnLethal,
  raceAfterDamageTaken,
  raceOnHitSeal,
  raceCombatStart,
  tickPassiveDurations,
  raceHealReceivedMult,
  raceTurnStartHeal,
  raceAdaptStatusDuration,
  raceOnNegativeStatus,
  isAllyNearby,
  raceOrcCombatStart,
  raceOrcPenaltyMods,
  raceDragonoideOnHit,
  raceDragonFuryMods,
  raceUmbralOnHit,
  raceVampireOnSkill,
  raceVampireLifestealMult,
  raceKitsuneOnAttack,
  raceKitsuneOnAttackTurn,
  raceKitsuneTryAvoidHit,
  raceDoppelOnTurn,
  raceHomunculusOnLethal,
  raceDoppelAssimilate,
  raceDoppelTryRestore,
  raceDoppelCanAssimilate,
  isNaturalTerrain,
  NATURAL_ARENA_IDS,
  raceFaeOnNegativeStatus,
  raceUmbralCheckForm,
  raceIsUntargetable,
  raceUmbralOnArenaEnter,
  isDarkTerrain,
  DARK_ARENA_IDS,
  raceKitsuneOnDamageTaken,
  raceKitsuneCheckDesperation,
  raceDoppelCheckDesperation,
  raceDesperationStatMult,
  raceDoppelRoninDamageMult,
  raceDoppelMirrorAbsorb,
  raceDoppelMirrorTurnReset,
  raceKitsuneJokerExtraStack,
  raceHomunculusTryReactivate,
} from "./race-rules";

export {
  classBerserkAtkBonus,
  classAssassinDamageMult,
  classAssassinRecordFacing,
  classAssassinFacing,
  classAssassinFromBehind,
  classAssassinIsStealth,
  classFeiticeiroOnSkill,
  classFeiticeiroAtkMgcFromState,
  classMagoOnSkill,
  classMagoConsumePrime,
  classBufaoCombatStart,
  classBufaoOnTurn,
  classBufaoAgiBonus,
  classBufaoConsumeExtremist,
  classAttackerStatMods,
  classDefenderStatMods,
  classArqueiroOnHit,
  classArqueiroOnMiss,
  classAlquimistaOnHit,
  classCacadorOnHit,
  combatSetHidden,
  combatIsHidden,
  classCacadorRastroReveals,
  classCacadorRastroScan,
  classCacadorCanSee,
  BATEDOR_DETECT_RANGE,
  BATEDOR_REVEAL_TURNS,
  HIDDEN_PRECISION_FAIL_BELOW,
  combatIsRevealed,
  classBatedorDetects,
  classBatedorScan,
  classBatedorDamageMult,
  combatHiddenPrecisionMisses,
  classPugilistaOnBasicHit,
  classPugilistaReset,
  classGuerreiroStanceMods,
  classGuerreiroSetStance,
  classTankDamageTakenMult,
  classMongeOnHit,
  classMongeDisciplinaDefBonus,
  classMongeArmMeditacao,
  classMongeConsumeMeditacao,
  DUELISTA_CLONE_EST_COST,
  DUELISTA_STACKS_TO_DOMAIN,
  DUELISTA_DOMAIN_MAX_PULL,
  classDuelistaOnHit,
  classDuelistaDomain,
  classDuelistaDomains,
  classDuelistaDomainOf,
  classDuelistaCanInteract,
  classDuelistaStacks,
  classDuelistaVictories,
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
  classGladiadorOnHit,
  classGladiadorStatMods,
  classGladiadorCanSteal,
  classLanceiroStatMods,
  LANCEIRO_SPEAR_RANGE,
  classLanceiroOnEnemyMove,
  classLanceiroConsumeDominio,
  classDruidaStatMods,
  classDruidaOnHit,
  classCryomanteOnHit,
  classAnatomistaOnHit,
  classCeifadorOnKill,
  classCeifadorDamageMult,
  classClerigoOnSupport,
  classClerigoMarkBlessed,
  classClerigoProtecaoDivina,
  classCavaleiroArmInvestida,
  classCavaleiroConsumeInvestida,
  classCavaleiroInvestidaPush,
  classNecromanteOnKill,
  NECROMANTE_MAX_ALMAS,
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
  classBardoOnSupport,
  classBardoHarmoniaDamageMult,
  classBardoHarmoniaDamageTakenMult,
  INVOCADOR_SUMMON_MP_COST,
  INVOCADOR_MAX_STACKS,
  INVOCADOR_ALEISTER_LEVEL,
  INVOCADOR_MAX_ACTIVE,
  INVOCADOR_ALEISTER_ID,
  INVOCADOR_CREATURES,
  classInvocadorCreature,
  classInvocadorCreatureStats,
  classInvocadorAleisterStats,
  classInvocadorStacks,
  classInvocadorLast,
  classInvocadorCanAleister,
  classInvocadorOnSummon,
  classInvocadorConsumeAleister,
  classInvocadorRegisterSummon,
  classInvocadorSummons,
  classInvocadorIsSummon,
  classInvocadorRemoveSummon,
  classOraculoCombatStart,
  ORACULO_PREDICTIONS,
  classOraculoPredict,
  classOraculoResolvePrediction,
  classOraculoTryDodge,
  ARTIFICE_PROJECT_MP_COST,
  ARTIFICE_ENGENHOCA_TIER,
  ARTIFICE_PROJECTS,
  classArtificeProject,
  classArtificeProjectStats,
  classArtificeCompleted,
  classArtificeCanEngenhoca,
  classArtificeCanCreate,
  classArtificeMarkCompleted,
  classArtificeRegisterProject,
  classArtificeProjects,
  classArtificeIsProject,
  classArtificeRemoveProject,
  classBufferHealerOnSupport,
  classPaladinoCombatStart,
  classPaladinoShareDamage,
  classBruxoOnSkill,
  classRoninOnTurnStart,
  classRoninConsume,
  classRoninVengeanceOnAllyDefeated,
  classRoninVengeanceDamageMult,
  classRoninVengeanceTarget,
  classRoninVengeanceOnDefeated,
  classEspadachimOnTurn,
  classEspadachimCombatStart,
  classEspadachimDamageMult,
  XAMA_SPIRITS,
  classXamaSpirit,
  classXamaChooseSpirit,
  classXamaFeraDamageMult,
  classXamaGuardiaoDamageTakenMult,
  classXamaElementalOnSkill,
  classRunomanteOnSkill,
  classRunomanteConsumeDeath,
  classDancarinoOnHit,
  classDancarinoOnMove,
  classDancarinoResetTurn,
  classDancarinoDancaActive,
  classDancarinoAgiBonus,
  classDancarinoBlocksAgiEffect,
  classDancarinoChain,
  classCavaleiroCelesteCombatStart,
  classCavaleiroCelesteStatMods,
  classCavaleiroCelesteDamageTakenMult,
  classCavaleiroCelesteIsAirborne,
  classCavaleiroCelesteArmDescida,
  classCavaleiroCelesteConsumeDescida,
  classCavaleiroCelesteLandDescida,
  classCavaleiroCelesteResetTurn,
  classElementalistaOnSkill,
  COMPANION_RANKS,
  COMPANION_RANK_HP_PCT,
  normalizeCompanionRank,
  companionRankMaxHp,
  classDomadorShareDamage,
  classDomadorSetBond,
  classDomadorStatMods,
  classDomadorOnCreatureDefeated,
  classCronomanteTryRewind,
  classAlquimistaSombrioOnSkill,
  classAlquimistaSombrioProfanaMods,
  classAlquimistaSombrioOnPoison,
  classAlquimistaSombrioCorrosaoOnHit,
  classMarioneteCombatStart,
  classMarioneteAbsorbDamage,
  classMarioneteRecreate,
  classMarioneteOnPuppetLost,
  classMarioneteSombranecoReady,
  classMarioneteConsumeSombraneco,
  ARMADILHA_TIPOS,
  classArmadilheiroPrepare,
  classArmadilheiroTraps,
  classArmadilheiroStepOn,
  classArmadilheiroPendings,
  classArmadilheiroResolve,
  classIlusionistaOnHit,
  classIlusionistaSwapStats,
  classBufaoExtremistBonusDamage,
} from "./class-rules";
export type { CompanionRank, XamaSpirit, OraculoPrediction, ArmadilhaTipo, InvocadorCreature, ArtificeProject, DuelistaDomain } from "./class-rules";

export {
  registerLazuliHit,
  computeTankShare,
  type LazuliMarkState,
  type LazuliResult,
} from "./lazuli";

import type { Character } from "@/data/types";
import type { PassiveCombatState, PassiveVisual } from "./types";
import { RACE_BY_ID } from "@/data/races";
import { CLASS_BY_ID } from "@/data/classes";
import { classBerserkAtkBonus, classFeiticeiroAtkMgcFromState, classBufaoAgiBonus, classAlquimistaSombrioProfanaMods, normalizeCompanionRank, XAMA_SPIRITS, classXamaSpirit, classDuelistaDomain, classDuelistaStacks, classDuelistaCapacity, classDuelistaClone } from "./class-rules";

export function listPassiveVisuals(
  ch: Character,
  maxHp: number,
  state: PassiveCombatState,
): PassiveVisual[] {
  const visuals: PassiveVisual[] = [];
  const race = RACE_BY_ID[ch.raceId];
  const cls = CLASS_BY_ID[ch.classId];
  const hpRatio = maxHp > 0 ? ch.current.hp / maxHp : 1;

  if (race) {
    if (race.id === "besta") {
      const active = hpRatio <= 0.5;
      visuals.push({
        id: "race:besta:frenesi",
        name: "Frenesi",
        origin: "race",
        active,
        detail: active ? "ATIVA · ATK +3 (≤50% HP)" : "Inativa · ativa com ≤50% HP",
      });
    } else if (race.id === "semi-besta") {
      const active = hpRatio <= 0.5;
      visuals.push({
        id: "race:semi-besta:frenesi",
        name: "Frenesi Controlado",
        origin: "race",
        active,
        detail: active ? "ATIVA · AGI +2 (≤50% HP)" : "Inativa · ativa com ≤50% HP",
      });
    } else if (race.id === "fae") {
      visuals.push({
        id: "race:fae:frenesi",
        name: "Frenesi Maluco",
        origin: "race",
        active: true,
        detail: "ATIVA · ATK +2 · AGI +2",
      });
    } else if (race.id === "lizard") {
      visuals.push({
        id: "race:lizard:escamas",
        name: "Escamas de Aço",
        origin: "race",
        active: true,
        detail: "ATIVA · −10% dano físico recebido",
      });
    } else if (race.id === "driade") {
      visuals.push({
        id: "race:driade:floresta",
        name: "Floresta da Vida",
        origin: "race",
        active: true,
        detail: "ATIVA em terreno natural · +2% HP máx / turno",
      });
    } else {
      const rt = state.entries.find(
        (e) => e.characterId === ch.id && e.origin === "race" && e.active,
      );
      visuals.push({
        id: `race:${race.id}`,
        name: race.passive.name,
        origin: "race",
        active: Boolean(rt?.active),
        detail: rt?.active
          ? `ATIVA${rt.turnsRemaining != null ? ` · ${rt.turnsRemaining} turnos` : ""}${
              rt.stacks ? ` · stacks ${rt.stacks}` : ""
            }`
          : race.passive.description.slice(0, 96),
        stacks: rt?.stacks || undefined,
        maxStacks: rt?.maxStacks ?? undefined,
        turnsRemaining: rt?.turnsRemaining,
      });
    }
  }

  if (cls) {
    if (cls.id === "berserk") {
      const b = classBerserkAtkBonus(ch, maxHp);
      visuals.push({
        id: "class:berserk:furia",
        name: "Fúria Crescente",
        origin: "class",
        active: b.bonus > 0,
        detail: b.bonus > 0 ? `ATIVA · ATK +${b.bonus}` : "Inativa · ganha ATK conforme HP perdido",
      });
    } else if (cls.id === "alquimista-sombrio") {
      const p = classAlquimistaSombrioProfanaMods(ch, maxHp);
      visuals.push({
        id: "class:alquimista-sombrio:profana",
        name: "Alquimia Profana",
        origin: "class",
        active: p.active,
        detail: p.active
          ? "ATIVA · +3 ATK MGC · +3 INT (HP ≤ 20%)"
          : "Inativa · ativa com HP ≤ 20% · Corrosão Profana ao envenenar",
      });
    } else if (cls.id === "feiticeiro") {
      const stacks = classFeiticeiroAtkMgcFromState(state, ch.id, ch.classId);
      visuals.push({
        id: "class:feiticeiro:booster",
        name: "Magic Booster",
        origin: "class",
        active: stacks > 0,
        detail: stacks > 0 ? `ATIVA · +${stacks} ATK MGC` : "Inativa · +1 ATK MGC por skill",
        stacks,
        maxStacks: 5,
      });
    } else if (cls.id === "mago") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:mago:octagrama",
      );
      visuals.push({
        id: "class:mago:octagrama",
        name: "Octagrama Arcano",
        origin: "class",
        active: Boolean(e?.active),
        detail: e?.meta.primed
          ? "PRIMED · próximo ataque mágico +50%"
          : `Stacks ${e?.stacks ?? 0}/8`,
        stacks: e?.stacks ?? 0,
        maxStacks: 8,
      });
    } else if (cls.id === "bufao") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:bufao:carta",
      );
      const agi = classBufaoAgiBonus(state, ch, 10);
      visuals.push({
        id: "class:bufao:carta",
        name: "Carta do Louco",
        origin: "class",
        active: Boolean(e?.active),
        detail: e
          ? `Stacks ${e.stacks} · AGI +${agi.bonus}${agi.extremist ? " · EXTREMISTA" : ""}`
          : "Entra com 1 stack",
        stacks: e?.stacks ?? 0,
      });
    } else if (cls.id === "assassino") {
      visuals.push({
        id: "class:assassino:ponto",
        name: "Ponto Fraco",
        origin: "class",
        active: false,
        detail: "ATIVA pelas costas (casa oposta à direção do alvo) ou em Furtividade · +25% dano",
      });
    } else if (cls.id === "domador") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:domador:laco",
      );
      const fury = Boolean(e?.active && e.meta?.fury);
      const beastHp =
        typeof e?.meta?.beastHp === "number" ? e.meta.beastHp : null;
      const beastMaxHp =
        typeof e?.meta?.beastMaxHp === "number" ? e.meta.beastMaxHp : null;
      const beastRank = normalizeCompanionRank(e?.meta?.rank);
      visuals.push({
        id: "class:domador:laco",
        name: "Laço Bestial",
        origin: "class",
        active: Boolean(e?.active),
        detail: fury
          ? `ATIVA · Fúria de Domador (${e?.turnsRemaining ?? "?"} turnos) · +3 ATK/+3 AGI`
          : beastHp !== null && beastHp > 0
            ? `ATIVA · Fera rank ${beastRank} · HP ${beastHp}/${beastMaxHp ?? beastHp} · assume 20% do dano; +2 AGI enquanto viva`
            : "Vincule 1 fera (botão Laço Bestial — o mestre escolhe o rank)",
        turnsRemaining: e?.turnsRemaining ?? undefined,
      });
    } else if (cls.id === "mestre-de-marionetes") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:marionete:fio",
      );
      const puppetHp =
        typeof e?.meta?.puppetHp === "number" ? e.meta.puppetHp : null;
      const puppetMaxHp =
        typeof e?.meta?.puppetMaxHp === "number" ? e.meta.puppetMaxHp : null;
      const sombraneco = Boolean(e?.meta?.sombraneco === true);
      const puppetRank = normalizeCompanionRank(e?.meta?.rank);
      visuals.push({
        id: "class:marionete:fio",
        name: "Fios do Destino",
        origin: "class",
        active: Boolean(e?.active) || sombraneco,
        detail: sombraneco
          ? "ATIVA · Marionete Sombraneco pronta (imobilizar 1 inimigo por 1 turno)"
          : puppetHp !== null && puppetHp > 0
            ? `ATIVA · Marionete rank ${puppetRank} · HP ${puppetHp}/${puppetMaxHp ?? puppetHp} · dano recebido divide ¾ Mestre / ¼ Marionete`
            : "Marionete caída — crie outra (botão Nova Marionete)",
      });
    } else if (cls.id === "xama") {
      // Escolha por batalha (12/12/2026): o espírito vive no estado de
      // combate, não na ficha — sem escolha nesta batalha, sem ramo.
      const spirit = classXamaSpirit(state, ch);
      const def = XAMA_SPIRITS.find((s) => s.id === spirit);
      visuals.push({
        id: "class:xama:espirito",
        name: "Pacto dos Espíritos",
        origin: "class",
        active: Boolean(def),
        detail: def
          ? `ATIVA · ${def.name}: ${def.detail} (escolhido nesta batalha — travado até o fim dela)`
          : "Nenhum espírito escolhido nesta batalha — escolha no painel de combate no início da batalha; sem escolha, nenhum ramo fica ativo",
      });
    } else if (cls.id === "invocador") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:invocador:vinculo",
      );
      const stacks = e?.stacks ?? 0;
      const last = typeof e?.meta?.last === "string" ? e.meta.last : "";
      const activeSummon = state.entries.find(
        (x) => x.id === "class:invocador:invocacao" && x.active && x.meta?.ownerId === ch.id,
      );
      const activeName = typeof activeSummon?.meta?.creatureName === "string"
        ? activeSummon.meta.creatureName
        : null;
      const aleisterReady = stacks >= 5 && ch.level >= 20;
      visuals.push({
        id: "class:invocador:vinculo",
        name: "Vínculo de Invocação",
        origin: "class",
        active: Boolean(e?.active) || Boolean(activeSummon),
        detail: aleisterReady
          ? `ATIVA · 5/5 stacks — ALEISTER desbloqueado (invocar consome os stacks; dobro dos atributos básicos)${activeName ? ` · em campo: ${activeName}` : ""}`
          : `Invocar é a ação do turno (10 MP, 1 criatura ativa; nova substitui a atual) · stacks ${stacks}/5${last ? ` · anterior: ${last}` : ""}${activeName ? ` · em campo: ${activeName}` : ""}${stacks >= 5 ? " · ALEISTER exige nível 20" : ""}`,
        stacks,
        maxStacks: 5,
      });
    } else if (cls.id === "duelista") {
      const domain = classDuelistaDomain(state, ch.id);
      const stacks = classDuelistaStacks(state, ch.id);
      const capacity = classDuelistaCapacity(state, ch.id);
      const cloneActive = Boolean(classDuelistaClone(state, ch.id));
      const sideCount = 1 + (cloneActive ? 1 : 0);
      visuals.push({
        id: "class:duelista:duelo",
        name: "Domínio do Duelo",
        origin: "class",
        active: Boolean(domain) || stacks > 0 || cloneActive,
        detail: domain
          ? `ATIVA · Domínio separado ${domain.pulledIds.length}x${sideCount} — só os participantes interagem entre si · +25% contra os puxados${cloneActive ? " · Clone em campo (50%)" : ""}`
          : `Cada acerto +1 stack · aos 3 puxa até ${capacity} atingido(s) para o Domínio separado (+25% contra eles) · Clone 50% é a ação do turno (10 EST)${cloneActive ? " · Clone em campo" : ""} · stacks ${stacks}/3`,
        stacks,
        maxStacks: 3,
      });
    } else if (cls.id === "artifice") {
      const done = [1, 2, 3, 4].filter((tier) =>
        state.entries.some(
          (x) => x.characterId === ch.id && x.id === "class:artifice:proj" && x.meta?.["done" + tier] === true,
        ),
      );
      const activeNames = state.entries
        .filter((x) => x.id === "class:artifice:entidade" && x.active && x.meta?.ownerId === ch.id)
        .map((x) => (typeof x.meta?.projectName === "string" ? x.meta.projectName : "Projeto"));
      const engenhocaReady = [1, 2, 3].every((tier) => done.includes(tier));
      visuals.push({
        id: "class:artifice:proj",
        name: "Mestre das Criações",
        origin: "class",
        active: activeNames.length > 0 || engenhocaReady,
        detail: engenhocaReady
          ? `ATIVA · os 3 projetos completados — Engenhoca Viva desbloqueada (175% dos básicos, 100% HP/MP)${activeNames.length ? ` · em campo: ${activeNames.join(", ")}` : ""}`
          : `Criar projeto é a ação do turno (10 MP, ordem 1→2→3; cada um é entidade que age depois do Artífice) · completados ${done.filter((t) => t <= 3).length}/3${activeNames.length ? ` · em campo: ${activeNames.join(", ")}` : ""}`,
        stacks: done.filter((t) => t <= 3).length,
        maxStacks: 3,
      });
    } else if (cls.id === "oraculo") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:oraculo:prep",
      );
      const stacks = e?.stacks ?? 0;
      const pendingKind = typeof e?.meta?.predictKind === "string" ? e.meta.predictKind : null;
      const dodgeArmed = stacks >= 3 && typeof e?.meta?.dodgeTargetId === "string";
      visuals.push({
        id: "class:oraculo:prep",
        name: "Presságio",
        origin: "class",
        active: Boolean(e?.active),
        detail: dodgeArmed
          ? "ATIVA · 3/3 stacks — o próximo ataque do inimigo previsto contra o Oráculo é evitado (dano 0)"
          : pendingKind
            ? `ATIVA · Preparação · previsão pendente (${pendingKind}) · stacks ${stacks}/3`
            : `ATIVA · Preparação (não é surpreendido) · stacks ${stacks}/3 — prever é a ação do turno`,
        stacks,
        maxStacks: 3,
      });
    } else if (cls.id === "ilusionista") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:ilusionista:count",
      );
      const count = e?.stacks ?? 0;
      const mundo = Boolean(e?.meta?.mundo);
      visuals.push({
        id: "class:ilusionista:count",
        name: "Inversão Sensorial",
        origin: "class",
        active: Boolean(e?.active),
        detail: mundo
          ? "ATIVA · Mundo Invertido: o alvo atual da inversão move espelhado e tem os atributos trocados (ATK↔DEF, ATK MGC↔RES, AGI↔INT) enquanto a inversão durar"
          : `Acerto aplica Inversão (2 turnos, movimento espelhado, 1 alvo por vez) · inimigos diferentes ${count}/4 para o Mundo Invertido`,
        stacks: count,
        maxStacks: 4,
      });
    } else if (cls.id === "armadilheiro") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:armadilha:prep",
      );
      const count = e?.stacks ?? 0;
      visuals.push({
        id: "class:armadilha:prep",
        name: "Armadilha Mortal",
        origin: "class",
        active: count > 0,
        detail: count > 0
          ? `ATIVA · ${count}/3 armadilhas escondidas no grid (só o mestre vê as casas) — quem pisar dispara e o mestre escolhe o tipo`
          : "Preparar é a ação do turno: armadilha escondida numa casa do grid (máx. 3); quem pisar dispara e o mestre escolhe o tipo",
        stacks: count,
        maxStacks: 3,
      });
    } else if (cls.id === "batedor") {
      const revealedCount = state.entries.filter(
        (x) => x.id === "combat:revealed" && x.active && x.meta?.by === ch.id,
      ).length;
      visuals.push({
        id: "class:batedor:olhos",
        name: "Olhos do Predador",
        origin: "class",
        active: revealedCount > 0,
        detail: revealedCount > 0
          ? `ATIVA · ${revealedCount} escondido(s) revelado(s) aos aliados (2 turnos, +20% de dano contra eles)`
          : "Detecta escondidos a até 6 casas e revela aos aliados por 2 turnos (+20% contra revelado); sem penalidade de precisão contra escondidos",
        stacks: revealedCount || undefined,
      });
    } else if (cls.id === "cacador") {
      const rastroCount = state.entries.filter(
        (x) => x.characterId === ch.id && x.id.startsWith("class:cacador:rastro:") && x.active,
      ).length;
      visuals.push({
        id: "class:cacador:rastro",
        name: "Marca do Caçador · Rastro de Sangue",
        origin: "class",
        active: rastroCount > 0,
        detail: rastroCount > 0
          ? `ATIVA · Rastro revelando ${rastroCount} escondido(s) a ≤50% HP (só pra ele)`
          : "1º ataque marca o alvo (3 turnos, +20% dos ataques do Caçador); Rastro de Sangue revela escondidos a ≤50% HP só pra ele",
        stacks: rastroCount || undefined,
      });
    } else if (cls.id === "clerigo") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:clerigo:bencao",
      );
      const stacks = e?.stacks ?? 0;
      visuals.push({
        id: "class:clerigo:bencao",
        name: "Bênção Sagrada",
        origin: "class",
        active: stacks > 0 || Boolean(e?.active),
        detail:
          stacks > 0
            ? `ATIVA · ${stacks}/3 stacks · +DEF/RES`
            : "Suporte/cura concede stack (máx 3 → cura em área)",
        stacks,
        maxStacks: 3,
        turnsRemaining: e?.turnsRemaining ?? undefined,
      });
    } else if (cls.id === "guerreiro") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:guerreiro:postura",
      );
      const stance = String(e?.meta?.stance ?? "ofensiva");
      visuals.push({
        id: "class:guerreiro:postura",
        name: "Postura de Combate",
        origin: "class",
        active: true,
        detail: `Postura: ${stance}`,
      });
    } else if (cls.id === "tank") {
      visuals.push({
        id: "class:tank:muralha",
        name: "Muralha",
        origin: "class",
        active: true,
        detail: "Assume 50% do dano de aliado próximo · −50% dano com HP < 50% · −75% com HP < 25%",
      });
    } else if (cls.id === "monge") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:monge:disc",
      );
      visuals.push({
        id: "class:monge:disc",
        name: "Disciplina Corporal",
        origin: "class",
        active: (e?.stacks ?? 0) > 0,
        detail: e ? `Disciplina ${e.stacks}/3` : "A cada 3 ataques +1 stack",
        stacks: e?.stacks ?? 0,
        maxStacks: 3,
      });
    } else if (cls.id === "pugilista") {
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.id === "class:pugilista:seq",
      );
      visuals.push({
        id: "class:pugilista:seq",
        name: "Punhos de Ferro",
        origin: "class",
        active: (e?.stacks ?? 0) > 0,
        detail: e ? `Sequência ${e.stacks}` : "Golpes consecutivos",
        stacks: e?.stacks ?? 0,
      });
    } else {
      // fallback: entry de classe no estado, senão descrição oficial
      const e = state.entries.find(
        (x) => x.characterId === ch.id && x.origin === "class" && (x.active || (x.stacks ?? 0) > 0),
      );
      if (e) {
        visuals.push({
          id: e.id,
          name: e.name || cls.passive.name,
          origin: "class",
          active: Boolean(e.active),
          detail: [
            e.stacks ? `stacks ${e.stacks}${e.maxStacks != null ? "/" + e.maxStacks : ""}` : null,
            e.turnsRemaining != null ? `${e.turnsRemaining} turnos` : null,
          ].filter(Boolean).join(" · ") || cls.passive.description.slice(0, 96),
          stacks: e.stacks || undefined,
          maxStacks: e.maxStacks ?? undefined,
          turnsRemaining: e.turnsRemaining ?? undefined,
        });
      } else {
        visuals.push({
          id: `class:${cls.id}`,
          name: cls.passive.name,
          origin: "class",
          active: false,
          detail: cls.passive.description.slice(0, 120),
        });
      }
    }
  }

  // runtime entries (stacks reais)
  for (const e of state.entries) {
    if (e.characterId !== ch.id) continue;
    if (!e.active && !(e.stacks > 0)) continue;
    if (visuals.some((v) => v.id === e.id)) continue;
    visuals.push({
      id: e.id,
      name: e.name,
      origin: e.origin === "class" ? "class" : e.origin === "race" ? "race" : "character",
      active: Boolean(e.active),
      detail: [
        e.stacks ? `stacks ${e.stacks}${e.maxStacks != null ? "/" + e.maxStacks : ""}` : null,
        e.turnsRemaining != null ? `${e.turnsRemaining} turnos` : null,
      ].filter(Boolean).join(" · ") || "ativa",
      stacks: e.stacks || undefined,
      maxStacks: e.maxStacks ?? undefined,
      turnsRemaining: e.turnsRemaining ?? undefined,
    });
  }

  // Clérigo — Proteção Divina: aliado abençoado (recebeu cura/suporte do
  // Clérigo) aparece marcado no painel, para o jogador ver quem está coberto.
  const blessed = state.entries.find(
    (x) => x.characterId === ch.id && x.id === "class:clerigo:abençoado" && x.active,
  );
  if (blessed) {
    visuals.push({
      id: "class:clerigo:abençoado",
      name: "Abençoado",
      origin: "class",
      active: true,
      detail: "Proteção Divina: dano que deixaria ≤20% HP é cortado pela metade",
      turnsRemaining: blessed.turnsRemaining ?? undefined,
    });
  }

  return visuals;
}
