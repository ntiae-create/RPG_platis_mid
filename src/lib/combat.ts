import { CLASS_BY_ID } from "@/data/classes";
import { RACE_BY_ID } from "@/data/races";
import type { Character, CombatEnemy, CombatLogEntry, Skill, Stats, StatusEffectInstance } from "@/data/types";
import { rollDie, uid } from "./utils";
import { finalStats } from "./stats";
import {
  RITA_ENTRY_PARADOXO,
  RITA_PARADOX_REVIVE_HP_PCT,
} from "@/lib/special-characters/rita-summon";
import {
  applyStatMods,
  emptyPassiveState,
  raceAvoidAttack,
  raceDamageDealtMult,
  raceOnHitSeal,
  raceOnLethal,
  raceStatMods,
  raceStunChance,
  classAttackerStatMods,
  classAssassinDamageMult,
  classAssassinFromBehind,
  classDomadorStatMods,
  classMagoConsumePrime,
  classRunomanteConsumeDeath,
  classBufaoConsumeExtremist,
  raceUmbralOnHit,
  raceKitsuneOnAttack,
  raceKitsuneTryAvoidHit,
  raceIsUntargetable,
  raceDoppelRoninDamageMult,
  raceDoppelMirrorAbsorb,
  raceDesperationStatMult,
  raceOrcPenaltyMods,
  classArqueiroOnHit,
  classArqueiroOnMiss,
  classCacadorOnHit,
  classBatedorDamageMult,
  combatHiddenPrecisionMisses,
  classPugilistaOnBasicHit,
  classCavaleiroConsumeInvestida,
  classAnatomistaOnHit,
  classCryomanteOnHit,
  classDruidaStatMods,
  classDruidaOnHit,
  classLanceiroStatMods,
  classLanceiroConsumeDominio,
  classGladiadorStatMods,
  classGladiadorOnHit,
  classDuelistaOnHit,
  classMongeOnHit,
  classMongeConsumeMeditacao,
  classAlquimistaSombrioOnSkill,
  classAlquimistaSombrioProfanaMods,
  classAlquimistaSombrioCorrosaoOnHit,
  classElementalistaOnSkill,
  classBruxoOnSkill,
  classIlusionistaOnHit,
  classIlusionistaSwapStats,
  classDancarinoOnHit,
  classDancarinoAgiBonus,
  classDancarinoChain,
  classXamaFeraDamageMult,
  classXamaGuardiaoDamageTakenMult,
  classEspadachimDamageMult,
  classRoninConsume,
  classRoninVengeanceDamageMult,
  classCavaleiroCelesteDamageTakenMult,
  classCavaleiroCelesteConsumeDescida,
  classAlquimistaOnHit,
  classCavaleiroCelesteStatMods,
  classGuerreiroStanceMods,
  classDefenderStatMods,
  classCeifadorDamageMult,
  classClerigoProtecaoDivina,
  classBardoHarmoniaDamageMult,
  classBardoHarmoniaDamageTakenMult,
  classTankDamageTakenMult,
  classOraculoTryDodge,
  classBufaoExtremistBonusDamage,
  classBufaoAgiBonus,
  type PassiveCombatState,
} from "./passives";

export type CombatKind = "physical" | "magical";

export type CombatResolution = {
  attackerRoll: number;
  defenderRoll: number;
  hit: boolean;
  critMult: number;
  damage: number;
  damageDie: number;
  damageSides: number;
  counterAvailable: boolean;
  stun: boolean;
  applyBlind?: boolean;
  applyPoison?: boolean;
  applyStun?: boolean;
  applyFreeze?: boolean;
  /** Alquimista Sombrio — Corrosão Profana: este acerto consome 1 da contagem armada pelo veneno; a loja aplica o efeito `corrosao` (2 turnos, −4 HP/turno, não sai na limpeza) no defensor. */
  applyCorrosao?: boolean;
  corrosaoSourceId?: string;
  /** Ilusionista — Inversão Sensorial: este acerto aplica o efeito `inversao` (2 turnos, movimento espelhado) no defensor; a loja aplica e remove a inversão do alvo anterior dele (`replacedInversaoTargetId`). Com `mundoInvertido`, a instância entra com power 1 e os atributos básicos do alvo são trocados na conta de combate enquanto a inversão durar. */
  applyInversao?: boolean;
  mundoInvertido?: boolean;
  replacedInversaoTargetId?: string | null;
  /** Mago: efeito visual do Octagrama (só o da afinidade do próprio Mago), registrado pela loja no log visível. Sem duração, sem debuff. */
  magoVisualEffects?: string[];
  restoreMp?: boolean;
  /** Druida: a Comunhão Natural disparou (3 stacks de Natureza) — a loja consome: cura 10% do HP máx + 10% do MP máx e +2 INT por 2 turnos. */
  druidaComunhao?: boolean;
  /** Cavaleiro: a Investida foi consumida neste acerto — a loja empurra o alvo 1 casa para longe e, se houver outro inimigo na casa de destino, aplica collisionDamage (20% do ATK) a ambos. Obstáculo não conta como colisão (decisão do Jota, 11/12/2026). */
  cavaleiroInvestida?: { collisionDamage: number };
  notes: string[];
  log: CombatLogEntry[];
  passiveState?: PassiveCombatState;
};

export function applyCombatStatusStats(
  base: Stats,
  targetId: string,
  effects: StatusEffectInstance[] = [],
): Stats {
  const active = effects.filter(
    (effect) => effect.targetId === targetId && effect.stacks > 0,
  );

  // Ilusionista — Mundo Invertido: com a inversão ativa e power
  // exatamente 1 (a loja marca assim do 4º inimigo diferente em
  // diante), os atributos BÁSICOS são trocados (ATK↔DEF,
  // ATK MGC↔RES, AGI↔INT) só nesta conta, sem mudar a ficha. A troca
  // é sobre a base, ANTES dos buffs/debuffs de status abaixo — buff
  // de +2 ATK continua somando no ATK. Inversão sem power 1 (comum,
  // de skill ou do mestre) só espelha o movimento (na loja); power
  // percentual de skill (ex.: 100) não liga a troca.
  const mundoInvertido = active.some(
    (effect) => effect.id === "inversao" && effect.power === 1,
  );
  const stats = mundoInvertido ? classIlusionistaSwapStats(base) : { ...base };

  const stacks = (id: string) =>
    active.filter((effect) => effect.id === id)
      .reduce((total, effect) => total + effect.stacks, 0);

  // §2: bônus por stack usa o `power` da instância quando definido (2 por padrão).
  const buffed = (id: string) =>
    active.filter((effect) => effect.id === id)
      .reduce((total, effect) => total + (effect.power ?? 2) * effect.stacks, 0);

  if (stacks("dragon-fury") > 0) {
    for (const key of ["hp", "mp", "est", "san", "atk", "atkMgc", "def", "res", "agi", "int"] as const) {
      stats[key] += 2;
    }
  }

  stats.atk += buffed("atk") + buffed("strengthening");
  stats.atkMgc += buffed("atk_mgc") + buffed("strengthening");
  stats.def += buffed("def") + buffed("defender") - 3 * stacks("weakness");
  stats.res += buffed("res") + buffed("defender");
  // §2: o `power` da instância vale quando definido (5 por padrão p/ "int",
  // como antes — o Bardo aplica "int" com power 1 e precisa de +1, não +5).
  const intBuffed = active
    .filter((effect) => effect.id === "int")
    .reduce((total, effect) => total + (effect.power ?? 5) * effect.stacks, 0);
  stats.int += intBuffed + 5 * stacks("agile");
  stats.agi += buffed("agi") + buffed("agile") - 2 * stacks("slow") - stacks("cold") - 2 * stacks("resfriado");

  for (const key of ["atk", "atkMgc", "def", "res", "int", "agi"] as const) {
    stats[key] = Math.max(0, stats[key]);
  }
  return stats;
}

function log(kind: CombatLogEntry["kind"], text: string): CombatLogEntry {
  return { id: uid("lg"), at: Date.now(), text, kind };
}

function critMult(roll: number, extremist = false): number {
  if (extremist) {
    if (roll === 20) return 3;
    if (roll >= 13) return 2;
    return 1;
  }
  if (roll === 20) return 3;
  if (roll >= 15) return 2;
  return 1;
}

function tieBreak(
  kind: CombatKind,
  atk: Stats,
  def: Stats,
): "attacker" | "defender" {
  if (kind === "physical") {
    if (atk.atk !== def.def) return atk.atk > def.def ? "attacker" : "defender";
  } else if (atk.atkMgc !== def.res) {
    return atk.atkMgc > def.res ? "attacker" : "defender";
  }
  if (atk.res !== def.res) return atk.res > def.res ? "attacker" : "defender";
  if (atk.int !== def.int) return atk.int > def.int ? "attacker" : "defender";
  if (atk.est !== def.est) return atk.est > def.est ? "attacker" : "defender";
  return "defender";
}

/**
 * Confronto de acerto (decisão do Jota, 12/12/2026): ataque físico é
 * ATK do atacante contra DEF do defensor; ataque mágico é ATK MGC
 * contra RES. Cada lado soma o atributo ao seu D20 e o maior total
 * acerta; total empatado cai no desempate por atributos acima.
 * DEF/RES não reduzem o dano — são a defesa neste confronto (antes
 * só entravam no desempate de D20 igual). Crítico (15–19 ×2, 20 ×3),
 * contra-ataque (defensor > 13 e atacante < 8) e penalidades de
 * precisão (Cegueira/escondido, rolagem <12) continuam lendo a
 * rolagem pura do D20, sem o atributo.
 */
function confrontation(
  kind: CombatKind,
  aStats: Stats,
  dStats: Stats,
  attackerRoll: number,
  defenderRoll: number,
  attackerName: string,
  defenderName: string,
): { hit: boolean; tied: boolean; logText: string } {
  const atkStat = kind === "magical" ? aStats.atkMgc : aStats.atk;
  const defStat = kind === "magical" ? dStats.res : dStats.def;
  const attackerTotal = attackerRoll + atkStat;
  const defenderTotal = defenderRoll + defStat;
  const tied = attackerTotal === defenderTotal;
  const hit = tied
    ? tieBreak(kind, aStats, dStats) === "attacker"
    : attackerTotal > defenderTotal;
  const atkLabel = kind === "magical" ? "ATK MGC" : "ATK";
  const defLabel = kind === "magical" ? "RES" : "DEF";
  return {
    hit,
    tied,
    logText:
      `${attackerName} D20 = ${attackerRoll} + ${atkLabel} ${atkStat} = ${attackerTotal}` +
      `  ·  ${defenderName} D20 = ${defenderRoll} + ${defLabel} ${defStat} = ${defenderTotal}`,
  };
}

/**
 * Contra-ataque (decisão do Jota, 12/12/2026): só acontece quando o
 * defensor rola acima de 13 no D20 (14–20) E o atacante rola abaixo
 * de 8 (1–7) no confronto daquele ataque — as duas condições, sobre
 * as rolagens puras, sem o atributo. Vale literalmente mesmo se o
 * total com atributo ainda favorecer o atacante (ataque acerta e
 * mesmo assim abre o contra-ataque). Antes era defensor ≥17 vencendo
 * a rolagem do atacante.
 */
export function counterAttackAvailable(attackerRoll: number, defenderRoll: number): boolean {
  return defenderRoll > 13 && attackerRoll < 8;
}

/**
 * Dano de skill (decisão do Jota, 12/12/2026): "o dano é baseado no
 * tipo de ataque. Se for físico, ATK, se for mágico ATK MGC. Só que
 * não rola o dado, é o dano máximo + efeito." Skill ofensiva
 * (ataque/ataque-magico, comum ou de kit) causa o valor cheio do
 * atributo como dano base — sem dado de dano e sem o +2 antigo —
 * mais o efeito da skill (status, commandText, kit), que continua
 * como está. Ataque básico continua rolando o dado. Crítico de
 * habilidade tem teto 2x e skill com crítico próprio ou multi-hit
 * não critica (regra logo abaixo).
 */
export function isOffensiveSkill(skill?: { type?: Skill["type"] } | null): boolean {
  return skill?.type === "ataque" || skill?.type === "ataque-magico";
}

/**
 * Crítico de habilidade (decisão do Jota, 12/12/2026): "O máximo de
 * crítico de habilidades é 2x. Mas se a habilidade já tiver um
 * crítico ou algo que cause mais dano do que uma vez, então ele não
 * crita."
 *
 * - Skill ofensiva: multiplicador de crítico no máximo 2 (D20 20
 *   vira ×2, não ×3). Ataque básico e contra-ataque continuam
 *   ×2/×3 como antes.
 * - Skill com crítico próprio ou que causa dano mais de uma vez
 *   (multi-hit) não critica de jeito nenhum.
 *
 * Não há campo nos dados marcando isso — skill comum (criada pelo
 * player e aprovada pelo mestre), skill de kit e skill de World
 * Boss só têm nome/descrição (e commandText, na comum). A detecção
 * lê esses textos, sem acento/caixa:
 * - crítico próprio: "crit..." no nome/descrição/commandText
 *   (ex.: Chamas Críticas do Hilak), ou multiplicação de dano
 *   escrita no efeito — "×N"/"xN" com N ≥ 2 (ex.: Batata Quente
 *   do Carrara, "explode causando dano = turno ×3"). Princípio do
 *   Jota (12/12/2026): "o 'x' indica que é multiplicado, e só
 *   ocorre a multiplicação de dano no crítico" — então qualquer
 *   habilidade que multiplique o dano já tem o crítico dela e não
 *   critica no D20. "x" que não é multiplicação de dano não
 *   conta: dimensão de área ("3×3", "40 x 40") e usos
 *   ("1x/3x por batalha/combate") ficam de fora;
 * - multi-hit: "duplo/dupla", "dois/três/N golpes|ataques|acertos",
 *   "golpes|ataques consecutivos", "acerta N vezes", "multi-hit"
 *   (ex.: Jogo do Dedão do Carrara — "3 golpes"; Fome que Avança do
 *   Wendigo — "Golpe duplo... Dois ataques consecutivos"; Garras
 *   Rachadoras do Fenrir — "dois golpes consecutivos"), ou
 *   commandText com 2+ dados de dano em colchetes (ex.:
 *   "/explosão [4d5] /combustão [4d5]" — duas instâncias de dano).
 * Um único dado extra (ex.: "[4d12]", ou o 1d12 na descrição do
 * Corte Aéreo/Colapso) NÃO bloqueia: é o "+ efeito", que soma
 * depois sem ser multiplicado pelo crítico. Área sozinha também
 * não bloqueia. Se o Jota discordar de algum caso, ajustar é mexer
 * nos padrões abaixo.
 */
export type SkillCritBlock = "critico-proprio" | "multi-hit";

/** O que os resolvedores precisam saber da skill (comum, kit ou Boss). */
export type SkillCritInfo = {
  type?: Skill["type"];
  name?: string;
  description?: string;
  commandText?: string;
};

function normalizeSkillText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function skillCritBlock(skill?: SkillCritInfo | null): SkillCritBlock | null {
  if (!skill) return null;
  const text = normalizeSkillText(
    [skill.name ?? "", skill.description ?? "", skill.commandText ?? ""].join(" "),
  );
  if (/\bcrit/.test(text)) return "critico-proprio";
  // Multiplicação de dano no efeito ("dano = turno ×3", "dano x2") é
  // crítico próprio: dano só é multiplicado em crítico (Jota). Antes
  // do teste, tira dimensões de área ("3×3", "40 x 40" — número dos
  // dois lados do ×/x), que não são multiplicação de dano. Usos
  // ("1x/3x por batalha") também não entram: o x vem colado no
  // número de usos, sem número multiplicando depois.
  const semDimensoes = text.replace(/\d+\s*[×x]\s*\d+/g, " ");
  if (/×\s*[2-9]/.test(semDimensoes) || /(?:^|\s)x\s*[2-9]\b/.test(semDimensoes)) {
    return "critico-proprio";
  }
  const diceBrackets = (skill.commandText?.match(/\[\d+d\d+\]/g) ?? []).length;
  if (
    diceBrackets >= 2 ||
    /\bdupl[oa]\b/.test(text) ||
    /\b(dois|duas|tres|quatro|cinco|seis|\d+)\s+(golpes|ataques|acertos)\b/.test(text) ||
    /\b(golpes|ataques)\s+consecutivos\b/.test(text) ||
    /\b(acerta|atinge|golpeia)\s+(\d+|duas|tres|quatro|cinco)\s+vezes\b/.test(text) ||
    /\bmulti-?hit\b/.test(text)
  ) {
    return "multi-hit";
  }
  return null;
}

/**
 * Multiplicador de crítico do ataque já com a regra da habilidade:
 * básico (sem skill ofensiva) = critMult puro; skill ofensiva =
 * teto 2x, ou 1 se ela já tiver crítico próprio/multi-hit.
 */
export function attackCrit(
  roll: number,
  skill?: SkillCritInfo | null,
  extremist = false,
): { mult: number; block: SkillCritBlock | null; capped: boolean } {
  const base = critMult(roll, extremist);
  if (!isOffensiveSkill(skill)) return { mult: base, block: null, capped: false };
  const block = skillCritBlock(skill);
  if (block) return { mult: 1, block, capped: false };
  const mult = Math.min(base, 2);
  return { mult, block: null, capped: mult < base };
}

/** Nota do crítico para o log (null quando não há o que registrar). */
function critNote(
  crit: ReturnType<typeof attackCrit>,
  roll: number,
  extremist = false,
): string | null {
  if (crit.block) {
    // Só registra quando a rolagem critaria — sem ruído no log.
    if (critMult(roll, extremist) <= 1) return null;
    return crit.block === "critico-proprio"
      ? "Habilidade já tem crítico próprio — não critica"
      : "Habilidade causa dano mais de uma vez — não critica";
  }
  if (crit.mult === 3) return "Crítico ×3 (20)";
  if (crit.mult === 2) {
    if (crit.capped) return "Crítico ×2 (habilidade — teto 2x)";
    return extremist ? "Crítico EXTREMISTA ×2" : "Crítico ×2 (15–19)";
  }
  return null;
}

function skillDamageNote(kind: CombatKind, sides: number): string {
  const label = kind === "magical" ? "ATK MGC" : "ATK";
  return `Habilidade ofensiva: dano máximo ${label} ${sides} (sem rolagem) + efeito`;
}

/** Nota + log do contra-ataque aberto, com as duas rolagens. */
function counterAvailableLog(
  defenderName: string,
  attackerRoll: number,
  defenderRoll: number,
): { note: string; text: string } {
  return {
    note: `Contra-ataque disponível (defensor D20 ${defenderRoll} > 13 e atacante D20 ${attackerRoll} < 8)`,
    text: `${defenderName} pode contra-atacar (−3 EST): defensor tirou ${defenderRoll} (> 13) e atacante tirou ${attackerRoll} (< 8). Ou esquivar/defender (0 EST).`,
  };
}

export function resolveEnemyAttack(opts: {
  attacker: Character | CombatEnemy;
  defender: Character | CombatEnemy;
  kind: CombatKind;
  /**
   * Skill usada (comum ou de kit), quando houver. Skill ofensiva
   * causa o dano máximo do atributo, sem rolagem (Jota, 12/12/2026)
   * — antes este resolver nem recebia a skill e o PvE rolava o dado
   * como ataque básico, diferente do PvP. Nome/descrição/commandText
   * alimentam a regra do crítico de habilidade (teto 2x; crítico
   * próprio/multi-hit não critica).
   */
  skill?: SkillCritInfo | null;
  statusEffects?: StatusEffectInstance[];
  attackerRoll?: number;
  defenderRoll?: number;
  /** Id do Bardo aliado vivo, quando houver (a Harmonia vive nele). */
  bardoId?: string | null;
  passiveState?: ReturnType<typeof emptyPassiveState>;
  /**
   * Assassino — Ponto Fraco (11/12/2026): mesmo caminho do PvP
   * (furtividade lida do estado + casa oposta à direção do defensor).
   * Este resolver não tinha o gancho — contra inimigos o +25% nunca
   * entrava. Só vale para atacante personagem ("raceId").
   */
  fromStealth?: boolean;
  attackerPos?: { x: number; y: number } | null;
  defenderPos?: { x: number; y: number } | null;
  fromBehind?: boolean;
}): CombatResolution {
  const passiveState = opts.passiveState ?? emptyPassiveState();


  const notes: string[] = [];
  const logs: CombatLogEntry[] = [];
  const attackerRoll = opts.attackerRoll ?? rollDie(20);
  const defenderRoll = opts.defenderRoll ?? rollDie(20);
  const aBase = "raceId" in opts.attacker ? finalStats(opts.attacker as Character) : opts.attacker.stats;
  const dBase = "raceId" in opts.defender ? finalStats(opts.defender as Character) : opts.defender.stats;
  let aStats = applyCombatStatusStats(aBase, opts.attacker.id, opts.statusEffects);
  let dStats = applyCombatStatusStats(dBase, opts.defender.id, opts.statusEffects);
  // Guerreiro: +2 DEF da postura defensiva vale quando ele é atacado (o
  // agregador de ataque só cobre o atacante; o DEF entra no confronto
  // contra o ATK — decisão do Jota, 12/12/2026).
  if ("raceId" in opts.defender) {
    dStats = applyStatMods(dStats, classDefenderStatMods(passiveState, opts.defender));
  }

  // Dançarino — Passo de Dança (PvE): +2 AGI por ataque após mover no
  // turno (+2 AGI da Dança ativa). O agregador de mods do atacante
  // (classAttackerStatMods) não roda neste resolver (gap pré-existente de
  // todos os mods de classe do atacante no PvE, documentado no Monge) —
  // o gancho aqui é só do Dançarino, sem tocar nas outras classes.
  if ("raceId" in opts.attacker) {
    const danAgi = classDancarinoAgiBonus(passiveState, opts.attacker);
    if (danAgi) {
      aStats = applyStatMods(aStats, { agi: danAgi });
      notes.push(`Dança: AGI +${danAgi}`);
    }
  }

  // Domador — Laço Bestial (PvE): +2 AGI enquanto a fera (HP próprio
  // por rank) estiver viva e Fúria +3 ATK/+3 AGI. Mesmo padrão dos
  // ganchos acima (o agregador não roda neste resolver). Só vale para
  // atacante personagem ("raceId").
  if ("raceId" in opts.attacker) {
    const domMods = classDomadorStatMods(passiveState, opts.attacker);
    if (domMods.atk || domMods.agi) {
      aStats = applyStatMods(aStats, domMods);
      notes.push(domMods.atk ? "Fúria de Domador: ATK +3 · AGI +3" : "Laço Bestial: AGI +2 (fera viva)");
    }
  }

  // Cavaleiro Celeste — Ascensão (PvE): +2 AGI enquanto aéreo. Mesmo
  // padrão do gancho do Dançarino acima (o agregador de mods do
  // atacante não roda neste resolver — gap pré-existente). Só vale
  // para atacante personagem ("raceId"); inimigos não têm classe.
  if ("raceId" in opts.attacker) {
    const celMods = classCavaleiroCelesteStatMods(passiveState, opts.attacker);
    if (celMods.agi) {
      aStats = applyStatMods(aStats, { agi: celMods.agi });
      notes.push(`Ascensão: AGI +${celMods.agi}`);
    }
  }



  // Alquimista Sombrio — Alquimia Profana (PvE): +3 ATK MGC e +3 INT
  // com HP ≤ 20%. Mesmo padrão dos ganchos do Dançarino/Celeste acima
  // (o agregador de mods do atacante não roda neste resolver). Só vale
  // para atacante personagem ("raceId"); aStats.hp é o HP máximo.
  if ("raceId" in opts.attacker) {
    const profana = classAlquimistaSombrioProfanaMods(opts.attacker, aStats.hp);
    if (profana.active) {
      aStats = applyStatMods(aStats, { atkMgc: profana.atkMgc, int: profana.int });
      if (profana.note) notes.push(profana.note);
    }
  }

  // Confronto de acerto: D20 + ATK contra D20 + DEF (físico) ou
  // D20 + ATK MGC contra D20 + RES (mágico) — decisão do Jota,
  // 12/12/2026. aStats/dStats já estão finais aqui (mods de classe
  // acima incluídos); o espelho abaixo pode anular o ataque antes.
  const conf = confrontation(
    opts.kind, aStats, dStats, attackerRoll, defenderRoll,
    opts.attacker.name, opts.defender.name,
  );
  logs.push(log("roll", conf.logText));

  // Contra-ataque (Jota, 12/12/2026): defensor > 13 e atacante < 8
  // nas rolagens puras. Computado aqui para valer também nos
  // retornos antecipados abaixo (espelho, esquiva do Oráculo). O log
  // só anuncia quando o defensor é personagem — é quem a loja deixa
  // contra-atacar (resolveCounter); defensor inimigo mantém a flag,
  // como antes, sem anúncio.
  const counterAvailable = counterAttackAvailable(attackerRoll, defenderRoll);
  if (counterAvailable && "raceId" in opts.defender) {
    const counter = counterAvailableLog(opts.defender.name, attackerRoll, defenderRoll);
    notes.push(counter.note);
    logs.push(log("counter", counter.text));
  }


  {
    const mir = "raceId" in opts.defender ? raceDoppelMirrorAbsorb(passiveState, opts.defender) : { absorb: false, note: null };
    if (mir.absorb) {
      if (mir.note) notes.push(mir.note);
      const reflect = Math.max(1, Math.round((opts.kind === "magical" ? aStats.atkMgc : aStats.atk) * 0.5));
      notes.push("MIRROR_REFLECT:"+reflect);
      logs.push(log("miss", opts.defender.name+": "+(mir.note||"Espelho")+" (devolve "+reflect+")"));
      return {
        attackerRoll, defenderRoll, hit:false, critMult:1, damage:0, damageDie:0, damageSides:0,
        counterAvailable, stun:false, notes, log:logs, passiveState,
      };
    }
  }

  let hit = conf.hit;
  if (conf.tied) {
    notes.push(`Empate resolvido por atributos → ${hit ? "acerto" : "erro"}`);
  }
  // Cegueira no atacante (inimigo ou personagem): falha de precisão
  const attackerBlind = (opts.statusEffects ?? []).some(
    (effect) => effect.targetId === opts.attacker.id && effect.id === "blind" && effect.stacks > 0,
  );
  if (attackerBlind && attackerRoll < 12) {
    hit = false;
    notes.push("Cegueira: ataque falhou (precisão)");
  }

  // Escondido não revelado — penalidade de precisão (Batedor, nº 21,
  // 12/12/2026): rolagem do atacante < 12 falha, mesmo valor da
  // Cegueira. Isentos: o Batedor, quem ataca revelado pelo Batedor
  // e o Caçador cujo Rastro revela o alvo. Inimigo do PvE atacando
  // personagem escondido sofre a penalidade (attacker null).
  if (hit && combatHiddenPrecisionMisses(
    passiveState,
    "raceId" in opts.attacker ? opts.attacker : null,
    opts.defender.id,
    attackerRoll,
    opts.defender.current.hp,
    dStats.hp,
  )) {
    hit = false;
    notes.push("Escondido: ataque falhou (precisão — rolagem < 12 contra alvo escondido não revelado)");
  }

  // Oráculo — Presságio (PvE): com 3 stacks, o próximo ataque do
  // inimigo previsto contra o Oráculo é evitado automaticamente
  // (dano 0) e os stacks zeram. Só consome se o ataque acertaria —
  // erro do inimigo não gasta os stacks. Só vale para defensor
  // personagem (inimigos não têm classe). No contra-ataque, o alvo
  // é inimigo neste resolver, então a esquiva não se aplica aqui;
  // contra personagem ela vale no resolveAttack.
  if (hit && "raceId" in opts.defender) {
    const dodge = classOraculoTryDodge(passiveState, opts.defender, opts.attacker.id);
    if (dodge.dodged) {
      if (dodge.note) notes.push(dodge.note);
      logs.push(log("miss", `${opts.defender.name}: ${dodge.note}`));
      return {
        attackerRoll, defenderRoll, hit: false, critMult: 1, damage: 0, damageDie: 0, damageSides: 0,
        counterAvailable, stun: false, notes, log: logs, passiveState,
      };
    }
  }

  // Crítico de habilidade (Jota, 12/12/2026): skill ofensiva tem
  // teto 2x e skill com crítico próprio/multi-hit não critica.
  // Ataque básico continua ×2/×3.
  const crit = attackCrit(attackerRoll, opts.skill);
  const mult = hit ? crit.mult : 1;
  if (hit) {
    const note = critNote(crit, attackerRoll);
    if (note) notes.push(note);
  }
  const sides = Math.max(1, opts.kind === "magical" ? aStats.atkMgc : aStats.atk);
  // Dano de skill = máximo do atributo, sem rolagem (Jota,
  // 12/12/2026); ataque básico continua rolando o dado.
  const offensiveSkill = isOffensiveSkill(opts.skill);
  const damageDie = hit ? (offensiveSkill ? sides : rollDie(sides)) : 0;
  let damage = hit ? Math.round(damageDie * mult) : 0;
  if (hit && offensiveSkill) notes.push(skillDamageNote(opts.kind, sides));

  // Assassino — Ponto Fraco (PvE): +25% pelas costas ou em
  // Furtividade, mesmo gancho do PvP (antes não existia neste
  // resolver). Entra logo após o dano base, antes das reduções do
  // defensor — mesma ordem do resolveAttack. Só vale para atacante
  // personagem ("raceId"); inimigos não têm classe.
  if (hit && damage > 0 && "raceId" in opts.attacker) {
    const as = classAssassinDamageMult(
      opts.attacker,
      Boolean(opts.fromStealth),
      opts.fromBehind ??
        classAssassinFromBehind(passiveState, opts.defender.id, opts.attackerPos, opts.defenderPos),
    );
    if (as.mult !== 1) {
      damage = Math.round(damage * as.mult);
      if (as.note) { notes.push(as.note); logs.push(log("passive", `${opts.attacker.name}: ${as.note}`)); }
    }
  }

  // Xamã — Instinto Predador (PvE): espírito Fera (escolhido no início
  // desta batalha, no estado de combate) causa +30% de dano contra
  // inimigos com ≤50% HP (fração do HP máximo do defensor, antes do
  // golpe). Logo após o dano base, antes das reduções do defensor —
  // mesmo ponto do Assassino — para o gatilho das proteções (Guardião,
  // Proteção Divina) enxergar o dano já ampliado. Só vale para atacante
  // personagem ("raceId"); inimigos não têm classe nem espírito. Sem
  // escolha feita na batalha, nenhum bônus.
  if (hit && damage > 0 && "raceId" in opts.attacker) {
    const fera = classXamaFeraDamageMult(
      passiveState,
      opts.attacker,
      dStats.hp > 0 ? opts.defender.current.hp / dStats.hp : 1,
    );
    if (fera.mult !== 1) {
      damage = Math.round(damage * fera.mult);
      if (fera.note) { notes.push(fera.note); logs.push(log("passive", `${opts.attacker.name}: ${fera.note}`)); }
    }
  }

  // Batedor — Olhos do Predador (PvE): aliados causam +20% contra
  // alvo revelado pelo Batedor (2 turnos). Mesmo ponto do Assassino/
  // Xamã, antes das reduções do defensor. Só atacante personagem —
  // inimigo atacando personagem revelado não é aliado, sem bônus.
  if (hit && damage > 0 && "raceId" in opts.attacker) {
    const rev = classBatedorDamageMult(passiveState, opts.attacker, opts.defender.id);
    if (rev.mult !== 1) {
      damage = Math.round(damage * rev.mult);
      if (rev.note) { notes.push(rev.note); logs.push(log("passive", `${opts.attacker.name}: ${rev.note}`)); }
    }
  }

  // Cavaleiro Celeste — Ascensão (PvE): −30% de dano corpo a corpo
  // recebido enquanto aéreo. Não existia neste resolver — contra
  // inimigos o Celeste aéreo tomava o dano cheio. Mesmo gancho do PvP.
  // Só vale para defensor personagem ("raceId").
  if (hit && damage > 0 && "raceId" in opts.defender) {
    const celT = classCavaleiroCelesteDamageTakenMult(passiveState, opts.defender, opts.kind);
    if (celT !== 1) { damage = Math.round(damage * celT); notes.push("Celeste: -30% corpo a corpo"); }
  }

  // Tank — Muralha: primeiro gancho de classe no PvE. Quanto menos HP, menos
  // dano recebido (tier pelo HP atual do defensor antes do dano; dStats.hp é
  // o HP máximo). Só vale para defensor personagem ("raceId"); inimigos não
  // têm classe. Função pura, sem mutação de estado.
  if (hit && damage > 0 && "raceId" in opts.defender) {
    const tankT = classTankDamageTakenMult(opts.defender, dStats.hp);
    if (tankT !== 1) {
      damage = Math.round(damage * tankT);
      notes.push(tankT === 0.25 ? "Muralha: −75% dano recebido (HP < 25%)" : "Muralha: −50% dano recebido (HP < 50%)");
    }
  }

  // Bardo — Harmonia (PvE): +20% de resistência aos aliados (×0,8 no dano
  // recebido). Mesmo gancho do PvP. Só vale para defensor personagem
  // ("raceId"); inimigos não têm classe nem Harmonia.
  if (hit && damage > 0 && "raceId" in opts.defender && opts.bardoId) {
    const harT = classBardoHarmoniaDamageTakenMult(passiveState, opts.bardoId);
    if (harT !== 1) { damage = Math.round(damage * harT); notes.push("Harmonia: −20% dano recebido"); }
  }

  // Clérigo — Proteção Divina (PvE): mesmo gancho do PvP. Dano que deixaria
  // o aliado abençoado com ≤20% de HP é cortado pela metade e consome 1 stack
  // da bênção. Só vale para defensor personagem ("raceId"); inimigos não têm
  // classe nem bênção.
  if (hit && damage > 0 && "raceId" in opts.defender) {
    const prot = classClerigoProtecaoDivina(passiveState, opts.defender.id, opts.defender.current.hp, dStats.hp, damage);
    if (prot.mult !== 1) {
      damage = Math.round(damage * prot.mult);
      if (prot.note) notes.push(prot.note);
    }
  }

  // Xamã — Proteção Ancestral (PvE): espírito Guardião (escolhido no
  // início desta batalha) reduz em 40% o golpe que deixaria o Xamã com
  // ≤30% HP. Automático, sem limite de usos, mesmo padrão da Proteção
  // Divina logo acima (HP antes do dano, dano após as outras reduções).
  // Só vale para defensor personagem.
  if (hit && damage > 0 && "raceId" in opts.defender) {
    const guard = classXamaGuardiaoDamageTakenMult(passiveState, opts.defender, opts.defender.current.hp, dStats.hp, damage);
    if (guard.mult !== 1) {
      damage = Math.round(damage * guard.mult);
      if (guard.note) notes.push(guard.note);
    }
  }

  // Cryomante — Coração Glacial (PvE): mesmo gancho do PvP. As pilhas vivem
  // no passiveState que a loja passa — sem ele, o estado seria criado vazio
  // aqui e as pilhas descartadas (resolveEnemyAttack criava um estado vazio
  // por padrão e não o devolvia). Só vale para atacante personagem.
  let applyFreeze = false;
  if (hit && "raceId" in opts.attacker) {
    const cr = classCryomanteOnHit(passiveState, opts.attacker, opts.defender.id);
    notes.push(...(cr.notes||[]));
    if (cr.applyFreeze) { applyFreeze = true; notes.push("Cryomante: aplicar Freeze 1 turno"); }
  }

  // Druida — Comunhão Natural (PvE): ataques básicos e skills que acertam
  // dão +1 stack de Natureza; aos 3, a Comunhão dispara (a loja consome:
  // cura 10% do HP máx + 10% do MP máx e +2 INT por 2 turnos). "Natureza"
  // é só o nome do stack (decisão do Jota, 11/12/2026). Só vale para
  // atacante personagem ("raceId"); inimigos não têm classe.
  let druidaComunhao = false;
  if (hit && "raceId" in opts.attacker) {
    const dr = classDruidaOnHit(passiveState, opts.attacker);
    notes.push(...(dr.notes||[]));
    if (dr.comunhao) druidaComunhao = true;
  }

  // Dançarino — Dança da Morte (PvE): o rastreio de alvos e o +30% de dano
  // físico não existiam neste resolver — no PvE a Dança nunca ativava.
  // Mesmo gancho do PvP. Só vale para atacante personagem ("raceId");
  // inimigos não têm classe.
  if (hit && "raceId" in opts.attacker) {
    const da = classDancarinoOnHit(passiveState, opts.attacker, opts.defender.id, opts.kind);
    if (da.mult !== 1) damage = Math.round(damage * da.mult);
    if (da.note) notes.push(da.note);
  }

  // Dançarino — encadeamento (PvE): mesmo gancho do PvP. Após acertar
  // tendo se movido no turno, o próximo golpe pode ser desferido
  // imediatamente (o motor já permite; o encadeamento é anunciado no log
  // visível e o golpe encadeado carrega o +2 AGI do Passo de Dança).
  // Só dispara 1x por turno. Só vale para atacante personagem.
  if (hit && "raceId" in opts.attacker) {
    const dc = classDancarinoChain(passiveState, opts.attacker);
    if (dc.note) { notes.push(dc.note); logs.push(log("passive", `${opts.attacker.name}: ${dc.note}`)); }
  }

  // Cavaleiro — Investida Montada (PvE): o consumo (+50%) não existia neste
  // resolver — no PvE a Investida armada nunca disparava. Mesmo gancho do
  // PvP. O empurrão/colisão vai no resultado para a loja resolver no grid
  // (posições vivem na loja). Só vale para atacante personagem ("raceId");
  // inimigos não têm classe.
  let cavaleiroInvestida: { collisionDamage: number } | undefined;
  if (hit && "raceId" in opts.attacker) {
    const inv = classCavaleiroConsumeInvestida(passiveState, opts.attacker, aStats.atk);
    if (inv.mult !== 1) {
      damage = Math.round(damage * inv.mult);
      if (inv.note) notes.push(inv.note);
      cavaleiroInvestida = { collisionDamage: inv.collisionDamage };
    }
  }

  // Cavaleiro Celeste — Descida Celestial (PvE): +30% de dano e pousa
  // no chão (perde o +2 AGI e o −30% corpo a corpo). Ação livre 1x por
  // turno enquanto aéreo (decisão do Jota, 11/12/2026) — quem arma e
  // rola o ataque é a loja (descidaCelestial); aqui só consome no
  // acerto, mesmo padrão da Investida. Erro também pousa (loja).
  if (hit && "raceId" in opts.attacker) {
    const desc = classCavaleiroCelesteConsumeDescida(passiveState, opts.attacker);
    if (desc.mult !== 1) {
      damage = Math.round(damage * desc.mult);
      if (desc.note) { notes.push(desc.note); logs.push(log("passive", `${opts.attacker.name}: ${desc.note}`)); }
    }
  }

  // Lanceiro — Domínio da Lança (PvE): +50% no próximo ataque depois
  // que um inimigo entrou ou saiu do alcance da lança (2 casas,
  // Manhattan — decisão do Jota, 11/12/2026). Quem arma é o movimento
  // do inimigo na loja (moveCombatParticipant); aqui só consome no
  // acerto, mesmo padrão da Investida. Erro não consome. Só vale para
  // atacante personagem ("raceId"); inimigos não têm classe.
  if (hit && "raceId" in opts.attacker) {
    const dom = classLanceiroConsumeDominio(passiveState, opts.attacker);
    if (dom.mult !== 1) {
      damage = Math.round(damage * dom.mult);
      if (dom.note) { notes.push(dom.note); logs.push(log("passive", `${opts.attacker.name}: ${dom.note}`)); }
    }
  }

  // Gladiador — Arena Sangrenta (PvE): +20% de dano contra o
  // Adversário. Mesmo gancho do PvP — antes o +20% só valia no
  // resolveAttack, então contra inimigo (o caso normal da Arena) ele
  // nunca entrava. Só vale para atacante personagem ("raceId");
  // inimigos não têm classe. O roubo do efeito positivo de outro
  // inimigo (decisão do Jota, 11/12/2026) é da loja, em
  // applyCombatStatusEffect.
  if (hit && "raceId" in opts.attacker) {
    const gl = classGladiadorOnHit(passiveState, opts.attacker, opts.defender.id);
    if (gl.mult && gl.mult !== 1) {
      damage = Math.round(damage * gl.mult);
      if (gl.note) { notes.push(gl.note); logs.push(log("passive", `${opts.attacker.name}: ${gl.note}`)); }
    }
  }

  // Duelista — Domínio do Duelo (PvE): mesmo gancho do PvP — antes
  // ele só existia no resolveAttack, então contra inimigos os stacks
  // nunca contavam e o +25% nunca entrava. Cada acerto +1 stack;
  // aos 3, o golpe causa +25% e a abertura do Domínio fica pendente
  // no estado para a loja puxar os atingidos depois do dano; dentro
  // do Domínio, +25% contra os puxados. Só vale para atacante
  // personagem ("raceId"); inimigos não têm classe. O Clone não é
  // Duelista (classId marcador), então não acumula nem ganha +25%.
  if (hit && "raceId" in opts.attacker) {
    const du = classDuelistaOnHit(passiveState, opts.attacker, opts.defender.id);
    if (du.mult && du.mult !== 1) damage = Math.round(damage * du.mult);
    if (du.note) { notes.push(du.note); logs.push(log("passive", `${opts.attacker.name}: ${du.note}`)); }
  }

  // Ronin — Postura de Espera (PvE): mesmo consumo do PvP. A Postura
  // arma no início do turno (loja) e o próximo acerto causa +50%
  // (com crítico garantido contra alvo a ≤30% HP, conforme a nota do
  // corpo da passiva); antes ela só consumia no resolveAttack, então
  // contra inimigos armava mas nunca disparava. Erro não consome
  // (este bloco só roda quando hit). Só vale para atacante
  // personagem ("raceId"); inimigos não têm classe.
  if (hit && "raceId" in opts.attacker) {
    const rn = classRoninConsume(
      passiveState,
      opts.attacker,
      dStats.hp > 0 ? opts.defender.current.hp / dStats.hp : 1,
    );
    if (rn.mult !== 1) {
      damage = Math.round(damage * rn.mult);
      if (rn.note) { notes.push(rn.note); logs.push(log("passive", `${opts.attacker.name}: ${rn.note}`)); }
    }
  }

  // Ronin — Vingança dos 47 (PvE): +25% de dano contra o inimigo
  // responsável pela queda de um aliado (quem deu o golpe final —
  // decisão do Jota, 11/12/2026; a marca é posta pela loja no bloco
  // de abate e limpa quando o responsável é derrotado). Mesmo gancho
  // do PvP. Só vale para atacante personagem ("raceId"); inimigos não
  // têm classe. Não consome: vale em todo acerto contra ele.
  if (hit && "raceId" in opts.attacker) {
    const vg = classRoninVengeanceDamageMult(passiveState, opts.attacker, opts.defender.id);
    if (vg.mult !== 1) {
      damage = Math.round(damage * vg.mult);
      if (vg.note) { notes.push(vg.note); logs.push(log("passive", `${opts.attacker.name}: ${vg.note}`)); }
    }
  }

  // Runomante — Efeito da Morte (PvE): mesmo gancho do PvP. Aditivo, depois
  // da redução do Tank, então a redução não vale sobre essa parcela. Só vale
  // para atacante personagem ("raceId"); inimigos não têm classe.
  if (hit && "raceId" in opts.attacker) {
    const death = classRunomanteConsumeDeath(passiveState, opts.attacker, opts.defender.current.hp);
    if (death.bonus > 0) { damage += death.bonus; if (death.note) notes.push(death.note); }
  }

  // Monge — Disciplina (PvE): os acertos contam para as pilhas e o Estado
  // de Disciplina (+20% dano físico) vale aqui também — antes, a passiva
  // só funcionava no PvP. Só o multiplicador e a nota valem: o agi/def do
  // retorno chega tarde demais para o dano (B16) e o +1 AGI por stack do
  // agregador não roda neste resolver (gap pré-existente de todos os mods
  // de classe do atacante no PvE). Só vale para atacante personagem.
  if (hit && "raceId" in opts.attacker) {
    const mon = classMongeOnHit(passiveState, opts.attacker, opts.kind);
    if (mon.damageMult && mon.damageMult !== 1) damage = Math.round(damage * mon.damageMult);
    if (mon.note) notes.push(mon.note);
  }

  // Bardo — Harmonia (PvE): +20% de dano aos aliados. Mesmo gancho do PvP.
  // Só vale para atacante personagem ("raceId"); inimigos não têm classe.
  if (hit && "raceId" in opts.attacker && opts.bardoId) {
    const hb = classBardoHarmoniaDamageMult(passiveState, opts.bardoId);
    if (hb.mult !== 1) { damage = Math.round(damage * hb.mult); if (hb.note) notes.push(hb.note); }
  }

  // Monge — Meditação (PvE): mesmo gancho do PvP. +20% do ATK de dano
  // adicional no próximo ataque após meditar; consome o efeito. Aditivo,
  // depois da redução do Tank. Só consome em acerto.
  if (hit && "raceId" in opts.attacker) {
    const med = classMongeConsumeMeditacao(passiveState, opts.attacker, aStats.atk);
    if (med.bonus > 0) { damage += med.bonus; if (med.note) notes.push(med.note); }
  }

  // Mago — Octagrama Arcano (PvE): mesmo gancho do PvP. +50% de dano
  // mágico + efeito visual da afinidade do próprio Mago + MP restaurado
  // (a loja consome restoreMp e registra o visual no log). Antes, o
  // consumo não existia neste resolver — no PvE o Octagrama não
  // disparava. Só vale para atacante personagem ("raceId"); inimigos
  // não têm classe.
  let magoVisualEffects: string[] | undefined;
  let restoreMp = false;
  if (hit && "raceId" in opts.attacker) {
    const mago = classMagoConsumePrime(passiveState, opts.attacker, opts.kind);
    if (mago.mult !== 1) {
      damage = Math.round(damage * mago.mult);
      if (mago.note) notes.push(mago.note);
      if (mago.visualEffects) magoVisualEffects = mago.visualEffects;
      restoreMp = true;
    }
  }

  // Alquimista Sombrio — Corrosão Profana (PvE): ataque bem-sucedido
  // contra alvo envenenado por ele consome 1 da contagem (2) e a loja
  // aplica a Corrosão. Vale para qualquer atacante; erro não consome.
  let applyCorrosao = false;
  let corrosaoSourceId: string | undefined;
  if (hit) {
    const cor = classAlquimistaSombrioCorrosaoOnHit(passiveState, opts.defender.id);
    if (cor.applyCorrosao) {
      applyCorrosao = true;
      corrosaoSourceId = cor.sourceId;
      notes.push(...cor.notes);
      logs.push(log("passive", `${opts.defender.name}: ${cor.notes.join(" · ")}`));
    }
  }

  // Ilusionista — Inversão Sensorial + Mundo Invertido (PvE): o gancho
  // não existia neste resolver — contra inimigos a inversão nunca era
  // aplicada nem contada. Mesmo gancho do PvP: acerto aplica/renova a
  // inversão no defensor (a loja aplica o efeito e remove a do alvo
  // anterior); do 4º inimigo diferente em diante, a troca de atributos
  // vale enquanto a inversão durar. Erro não aplica nem conta. Só vale
  // para atacante personagem ("raceId"); inimigos não têm classe.
  let applyInversao = false;
  let mundoInvertido = false;
  let replacedInversaoTargetId: string | null = null;
  if (hit && "raceId" in opts.attacker) {
    const il = classIlusionistaOnHit(passiveState, opts.attacker, opts.defender.id);
    if (il.applyInversao) {
      applyInversao = true;
      mundoInvertido = il.mundoInvertido;
      replacedInversaoTargetId = il.replacedTargetId;
      if (il.note) { notes.push(il.note); logs.push(log("passive", `${opts.attacker.name}: ${il.note}`)); }
    }
  }

  if (hit) {
    logs.push(
      log(mult > 1 ? "crit" : "hit", `${opts.attacker.name} acerta ${opts.defender.name} por ${damage} de dano.`),
    );
  } else {
    logs.push(log("miss", `${opts.attacker.name} erra o ataque contra ${opts.defender.name}.`));
  }

  return {
    attackerRoll,
    defenderRoll,
    hit,
    critMult: mult,
    damage,
    damageDie,
    damageSides: sides,
    counterAvailable,
    stun: false,
    applyBlind: false,
    applyFreeze,
    applyCorrosao,
    corrosaoSourceId,
    applyInversao,
    mundoInvertido,
    replacedInversaoTargetId,
    magoVisualEffects,
    restoreMp,
    druidaComunhao,
    cavaleiroInvestida,
    notes,
    log: logs,
    passiveState,
  };
}

export function resolveAttack(opts: {
  attacker: Character;
  defender: Character;
  statusEffects?: StatusEffectInstance[];
  kind: CombatKind;
  /** Id do Bardo aliado vivo, quando houver (a Harmonia vive nele). */
  bardoId?: string | null;
  /** Skill usada (comum ou de kit); ofensiva causa dano máximo, sem
   * rolagem, e o crítico dela tem teto 2x (crítico próprio/multi-hit
   * não critica — nome/descrição/commandText alimentam a detecção). */
  skill?: SkillCritInfo | null;
  attackerRoll?: number;
  defenderRoll?: number;
  fromStealth?: boolean;
  /**
   * Assassino — Ponto Fraco (11/12/2026): posições no grid para a
   * checagem de "pelas costas" (casa oposta à direção do defensor,
   * lida do passiveState). `fromBehind` explícito sobrepõe a conta.
   * Sem posições nem flag, não há bônus pelas costas.
   */
  attackerPos?: { x: number; y: number } | null;
  defenderPos?: { x: number; y: number } | null;
  fromBehind?: boolean;
  allyNearby?: boolean;
  naturalTerrain?: boolean;
  passiveState?: PassiveCombatState;
}): CombatResolution {
  const notes: string[] = [];
  const logs: CombatLogEntry[] = [];
  const aRace = RACE_BY_ID[opts.attacker.raceId];
  const dRace = RACE_BY_ID[opts.defender.raceId];
  const aClass = CLASS_BY_ID[opts.attacker.classId];
  let aStats = applyCombatStatusStats(finalStats(opts.attacker), opts.attacker.id, opts.statusEffects);
  let dStats = applyCombatStatusStats(finalStats(opts.defender), opts.defender.id, opts.statusEffects);

  const passiveState = opts.passiveState ?? emptyPassiveState();

  const atkMods = raceStatMods(
    {
      self: opts.attacker,
      opponent: opts.defender,
      maxHp: aStats.hp,
      kind: opts.kind,
      allyNearby: opts.allyNearby,
      naturalTerrain: opts.naturalTerrain,
      fromStealth: opts.fromStealth,
      state: passiveState,
    },
    "attacker",
  );
  const defMods = raceStatMods(
    {
      self: opts.defender,
      opponent: opts.attacker,
      maxHp: dStats.hp,
      kind: opts.kind,
      state: passiveState,
    },
    "defender",
  );
  aStats = applyStatMods(aStats, atkMods);
  dStats = applyStatMods(dStats, defMods);
  // Guerreiro: +2 DEF da postura defensiva quando ele é o defensor.
  dStats = applyStatMods(dStats, classDefenderStatMods(passiveState, opts.defender));
  const classMods = classAttackerStatMods(passiveState, opts.attacker, aStats.hp, aStats);
  aStats = applyStatMods(aStats, classMods);
  aStats = applyStatMods(aStats, classLanceiroStatMods(opts.attacker));
  aStats = applyStatMods(aStats, classDruidaStatMods(opts.attacker, Boolean(opts.naturalTerrain)));
  aStats = applyStatMods(aStats, classGladiadorStatMods(passiveState, opts.attacker));
  {
    // Domador — Laço Bestial: +2 AGI enquanto a fera (HP próprio por
    // rank) estiver viva; Fúria de Domador +3 ATK/+3 AGI por 3 turnos
    // após a fera cair.
    const domMods = classDomadorStatMods(passiveState, opts.attacker);
    if (domMods.atk || domMods.agi) {
      aStats = applyStatMods(aStats, domMods);
      notes.push(domMods.atk ? "Fúria de Domador: ATK +3 · AGI +3" : "Laço Bestial: AGI +2 (fera viva)");
    }
  }
  if (classMods.atk) notes.push(`Classe: ATK +${classMods.atk}`);
  if (classMods.atkMgc) notes.push(`Classe: ATK MGC +${classMods.atkMgc}`);
  if (classMods.agi) notes.push(`Classe: AGI +${classMods.agi}`);
  if (classMods.int) notes.push(`Classe: INT +${classMods.int}`);
  if (atkMods.atk) notes.push(`${aRace?.passive.name}: ATK ${atkMods.atk > 0 ? "+" : ""}${atkMods.atk}`);
  if (atkMods.agi) notes.push(`${aRace?.passive.name}: AGI ${atkMods.agi > 0 ? "+" : ""}${atkMods.agi}`);
  if (opts.attacker.raceId === "oni" && (defMods.def ?? 0) < 0) {
    notes.push("Presença Demoníaca: DEF do alvo −2");
  }
  if (opts.defender.raceId === "anao" && (defMods.def ?? 0) > 0) {
    notes.push("Constituição Anã: +2 DEF");
  }

  const attackerRoll = opts.attackerRoll ?? rollDie(20);
  const defenderRoll = opts.defenderRoll ?? rollDie(20);
  // Confronto de acerto: D20 + ATK contra D20 + DEF (físico) ou
  // D20 + ATK MGC contra D20 + RES (mágico) — decisão do Jota,
  // 12/12/2026. aStats/dStats já estão finais aqui (mods de raça e
  // classe acima incluídos); as esquivas de raça abaixo podem anular
  // o ataque antes de o confronto valer.
  const conf = confrontation(
    opts.kind, aStats, dStats, attackerRoll, defenderRoll,
    opts.attacker.name, opts.defender.name,
  );
  logs.push(log("roll", conf.logText));

  // Contra-ataque (Jota, 12/12/2026): defensor > 13 e atacante < 8
  // nas rolagens puras. Computado aqui para valer também nos
  // retornos antecipados abaixo (esquivas de raça, Oráculo).
  const counterAvailable = counterAttackAvailable(attackerRoll, defenderRoll);
  if (counterAvailable) {
    const counter = counterAvailableLog(opts.defender.name, attackerRoll, defenderRoll);
    notes.push(counter.note);
    logs.push(log("counter", counter.text));
  }

  if (raceAvoidAttack(opts.defender.raceId)) {
    notes.push("Travessura: ataque evitado");
    logs.push(log("miss", `${opts.defender.name} evita completamente o ataque (Travessura).`));
    return {
      attackerRoll,
      defenderRoll,
      hit: false,
      critMult: 1,
      damage: 0,
      damageDie: 0,
      damageSides: 0,
      counterAvailable,
      stun: false,
      notes,
      log: logs,
      passiveState,
    };
  }

  if (raceIsUntargetable(passiveState, opts.defender.id)) {
    notes.push("Alvo intocável (Forma Umbral / Ilusão)");
    logs.push(log("miss", `${opts.defender.name} não pode ser atacado neste momento.`));
    return {
      attackerRoll,
      defenderRoll,
      hit: false,
      critMult: 1,
      damage: 0,
      damageDie: 0,
      damageSides: 0,
      counterAvailable,
      stun: false,
      notes,
      log: logs,
      passiveState,
    };
  }

  {
    const kit = raceKitsuneTryAvoidHit(passiveState, opts.defender);
    if (kit.avoid) {
      if (kit.note) notes.push(kit.note);
      logs.push(log("miss", `${opts.defender.name}: ${kit.note ?? "ataque anulado"}`));
      return {
        attackerRoll,
        defenderRoll,
        hit: false,
        critMult: 1,
        damage: 0,
        damageDie: 0,
        damageSides: 0,
        counterAvailable,
        stun: false,
        notes,
        log: logs,
        passiveState,
      };
    }
  }

  let hit = conf.hit;
  if (conf.tied) {
    notes.push(`Empate resolvido por atributos → ${hit ? "acerto" : "erro"}`);
  }
  const attackerBlind = (opts.statusEffects ?? []).some(
    (effect) => effect.targetId === opts.attacker.id && effect.id === "blind" && effect.stacks > 0,
  );
  if (attackerBlind && attackerRoll < 12) {
    hit = false;
    notes.push("Cegueira: ataque falhou (precisão)");
    // B10: erro do Arqueiro zera a Concentração (não vale para ataque evitado por raça).
    classArqueiroOnMiss(passiveState, opts.attacker);
  }

  // Escondido não revelado — penalidade de precisão (Batedor, nº 21,
  // 12/12/2026): mesmo gancho do PvE, depois do confronto para o
  // desempate não sobrescrever a falha. Rolagem < 12 falha (mesmo valor
  // da Cegueira); Batedor isento, revelado isento, Caçador com
  // Rastro ativo sobre o alvo isento.
  if (hit && combatHiddenPrecisionMisses(
    passiveState,
    opts.attacker,
    opts.defender.id,
    attackerRoll,
    opts.defender.current.hp,
    dStats.hp,
  )) {
    hit = false;
    notes.push("Escondido: ataque falhou (precisão — rolagem < 12 contra alvo escondido não revelado)");
  }

  // Oráculo — Presságio (PvP): mesmo gancho do PvE. Com 3 stacks, o
  // próximo ataque do inimigo previsto contra o Oráculo é evitado
  // automaticamente (dano 0) e os stacks zeram; só consome se o
  // ataque acertaria. Skill de kit com dano direto (damageEnemy) não
  // passa pelo resolver — limite documentado, mesmo padrão das
  // outras classes.
  if (hit) {
    const dodge = classOraculoTryDodge(passiveState, opts.defender, opts.attacker.id);
    if (dodge.dodged) {
      if (dodge.note) notes.push(dodge.note);
      logs.push(log("miss", `${opts.defender.name}: ${dodge.note}`));
      return {
        attackerRoll,
        defenderRoll,
        hit: false,
        critMult: 1,
        damage: 0,
        damageDie: 0,
        damageSides: 0,
        counterAvailable,
        stun: false,
        notes,
        log: logs,
        passiveState,
      };
    }
  }

  const extremist =
    aClass?.id === "bufao" && opts.attacker.current.hp <= aStats.hp * 0.25;
  // Crítico de habilidade (Jota, 12/12/2026): skill ofensiva tem
  // teto 2x e skill com crítico próprio/multi-hit não critica —
  // nem o EXTREMISTA fura o teto/bloqueio. Básico continua ×2/×3.
  const crit = attackCrit(attackerRoll, opts.skill, extremist);
  const mult = hit ? crit.mult : 1;
  if (hit) {
    const note = critNote(crit, attackerRoll, extremist);
    if (note) notes.push(note);
  }

  let sides =
    opts.kind === "magical" ? Math.max(1, aStats.atkMgc) : Math.max(1, aStats.atk);
  let damageDie = 0;
  let damage = 0;
  let stun = false;
  let applyBlind = false;
  let applyPoison = false;
  let applyStun = false;
  let applyFreeze = false;
  let magoVisualEffects: string[] | undefined;
  let restoreMp = false;
  let druidaComunhao = false;
  let cavaleiroInvestida: { collisionDamage: number } | undefined;
  let applyCorrosao = false;
  let corrosaoSourceId: string | undefined;
  let applyInversao = false;
  let mundoInvertido = false;
  let replacedInversaoTargetId: string | null = null;

  if (hit) {
    if (isOffensiveSkill(opts.skill)) {
      // Dano de skill = máximo do atributo, sem rolagem e sem o +2
      // antigo (Jota, 12/12/2026). O efeito da skill soma depois
      // (status/commandText/kit, na loja).
      damageDie = sides;
      damage = sides;
      notes.push(skillDamageNote(opts.kind, sides));
    } else {
      damageDie = rollDie(sides);
      damage = damageDie;
      notes.push(`Dado de dano D${sides} = ${damageDie}`);
    }
    damage *= mult;
    {
      const ron = raceDoppelRoninDamageMult(opts.attacker);
      if (ron.mult !== 1) { damage = Math.round(damage * ron.mult); if (ron.note) notes.push(ron.note); }
      const dMult = raceDesperationStatMult(passiveState, opts.attacker.id);
      if (dMult !== 1) { damage = Math.round(damage * dMult); notes.push("Desespero x"+dMult); }
    }

    {
      const as = classAssassinDamageMult(
        opts.attacker,
        Boolean(opts.fromStealth),
        opts.fromBehind ??
          classAssassinFromBehind(passiveState, opts.defender.id, opts.attackerPos, opts.defenderPos),
      );
      if (as.mult !== 1) {
        damage = Math.round(damage * as.mult);
        if (as.note) notes.push(as.note);
      }
      // Xamã — Instinto Predador (PvP): espírito Fera (escolhido no
      // início desta batalha) causa +30% de dano contra inimigos com
      // ≤50% HP. Antes das reduções do defensor, mesmo ponto do
      // Assassino, para o gatilho das proteções enxergar o dano já
      // ampliado. Sem escolha feita na batalha, nenhum bônus.
      const fera = classXamaFeraDamageMult(
        passiveState,
        opts.attacker,
        dStats.hp > 0 ? opts.defender.current.hp / dStats.hp : 1,
      );
      if (fera.mult !== 1) {
        damage = Math.round(damage * fera.mult);
        if (fera.note) notes.push(fera.note);
      }
      // Batedor — Olhos do Predador (PvP): +20% contra alvo revelado
      // pelo Batedor, mesmo gancho do PvE. Empilha com a Marca do
      // Caçador (multiplicadores independentes).
      const rev = classBatedorDamageMult(passiveState, opts.attacker, opts.defender.id);
      if (rev.mult !== 1) {
        damage = Math.round(damage * rev.mult);
        if (rev.note) notes.push(rev.note);
      }
      const mago = classMagoConsumePrime(passiveState, opts.attacker, opts.kind);
      if (mago.mult !== 1) {
        damage = Math.round(damage * mago.mult);
        if (mago.note) notes.push(mago.note);
        // Mago: ao consumir o Octagrama, só o efeito visual da afinidade
        // do próprio Mago vai no resultado (a loja registra no log
        // visível) e o MP é restaurado (loja consome restoreMp).
        if (mago.visualEffects) magoVisualEffects = mago.visualEffects;
        restoreMp = true;
      }
      // B15: só leitura aqui — o consumo do EXTREMISTA fica no ponto do dano.
      if (classBufaoAgiBonus(passiveState, opts.attacker, aStats.agi).extremist) {
        notes.push("EXTREMISTA: crítico expandido");
      }
    }
    if (dRace?.id === "goblin") {
      /* goblin is attacker bonus */
    }
    {
      const defHpRatio = dStats.hp > 0 ? opts.defender.current.hp / dStats.hp : 1;
      const opp = raceDamageDealtMult(opts.attacker, defHpRatio);
      if (opp.mult !== 1) {
        damage = Math.round(damage * opp.mult);
        if (opp.note) notes.push(opp.note);
      }
      {
        const celT = classCavaleiroCelesteDamageTakenMult(passiveState, opts.defender, opts.kind);
        if (celT !== 1) { damage = Math.round(damage * celT); notes.push("Celeste: -30% corpo a corpo"); }
      }
      {
        // Bardo: Harmonia dá +20% de resistência aos aliados (×0,8 no dano recebido).
        if (opts.bardoId) {
          const harT = classBardoHarmoniaDamageTakenMult(passiveState, opts.bardoId);
          if (harT !== 1) { damage = Math.round(damage * harT); notes.push("Harmonia: −20% dano recebido"); }
        }
      }
      {
        // Tank — Muralha: quanto menos HP, menos dano recebido. O tier é
        // pelo HP atual do defensor antes do dano (dStats.hp é o HP máximo).
        const tankT = classTankDamageTakenMult(opts.defender, dStats.hp);
        if (tankT !== 1) {
          damage = Math.round(damage * tankT);
          notes.push(tankT === 0.25 ? "Muralha: −75% dano recebido (HP < 25%)" : "Muralha: −50% dano recebido (HP < 50%)");
        }
      }
      {
        const targetHasPoison = (opts.statusEffects ?? []).some((e) => e.targetId === opts.defender.id && e.id === "poison" && e.stacks > 0);
        const alq = "raceId" in opts.attacker ? classAlquimistaOnHit(passiveState, opts.attacker as Character, opts.defender.id, targetHasPoison) : null;
        if (alq?.notes?.length) notes.push(...alq.notes);
        // Alquimista: a loja consome applyPoison/applyStun no defensor.
        if (alq?.applyPoison) applyPoison = true;
        if (alq?.applyStun) applyStun = true;
      }
      const taken = defMods.damageTakenMult ?? 1;
      if (taken !== 1) {
        damage = Math.round(damage * taken);
        notes.push("Escamas de Aço −10% físico");
      }
      {
        // Clérigo — Proteção Divina (automática): dano que deixaria o aliado
        // abençoado com ≤20% de HP é cortado pela metade e consome 1 stack da
        // bênção do Clérigo que o abençoou. Depois das outras reduções de dano
        // recebido (Celeste/Harmonia/Tank/Escamas); os bônus aditivos do
        // atacante (EXTREMISTA, Efeito da Morte, Meditação) somam depois e
        // não são cobertos — mesmo padrão da redução do Tank.
        if (damage > 0) {
          const prot = classClerigoProtecaoDivina(passiveState, opts.defender.id, opts.defender.current.hp, dStats.hp, damage);
          if (prot.mult !== 1) {
            damage = Math.round(damage * prot.mult);
            if (prot.note) notes.push(prot.note);
          }
        }
      }
      {
        // Xamã — Proteção Ancestral (PvP): espírito Guardião (escolhido
        // no início desta batalha) reduz em 40% o golpe que deixaria o
        // Xamã com ≤30% HP. Automático, sem limite de usos, depois das
        // outras reduções de dano recebido (mesmo padrão da Proteção
        // Divina logo acima); os bônus aditivos do atacante somam
        // depois e não são cobertos.
        if (damage > 0) {
          const guard = classXamaGuardiaoDamageTakenMult(passiveState, opts.defender, opts.defender.current.hp, dStats.hp, damage);
          if (guard.mult !== 1) {
            damage = Math.round(damage * guard.mult);
            if (guard.note) notes.push(guard.note);
          }
        }
      }
      const sealNote = raceOnHitSeal(passiveState, opts.attacker, opts.defender.id);
      if (sealNote) notes.push(sealNote);
      {
        {
          // Kitsune: 1 stack por turno de ataque — marca o turno; tick no nextTurn
          const k = passiveState.entries.find(
            (e) => e.characterId === opts.attacker.id && e.id === "race:kitsune:turn-flag",
          );
          if (!k) {
            passiveState.entries.push({
              id: "race:kitsune:turn-flag",
              characterId: opts.attacker.id,
              origin: "race",
              name: "Kitsune atacou",
              stacks: 1,
              maxStacks: 1,
              turnsRemaining: null,
              active: true,
              meta: { attacked: true },
            });
          } else {
            k.meta = { ...k.meta, attacked: true };
            k.active = true;
          }
        }
        // Lazuli (Dragonoide): marcas e Efeito da Morte são resolvidos no store
        // via combatStatusEffects (draconic-mark / dragon-fury) para evitar dano duplicado.
        const umb = raceUmbralOnHit(passiveState, opts.attacker, opts.defender.id);
        notes.push(...umb.notes);
        if (umb.applyBlind) {
          notes.push("Marca do Vazio: aplicar Cegueira (1 turno)");
          applyBlind = true;
        }
        if (!opts.skill) {
          const pug = classPugilistaOnBasicHit(passiveState, opts.attacker);
          if (pug.atk) aStats.atk += pug.atk;
          if (pug.agi) aStats.agi += pug.agi;
          if (pug.damageMult && pug.damageMult !== 1) {
            damage = Math.round(damage * pug.damageMult);
          }
          if (pug.note) notes.push(pug.note);
        }
        // B10 Pugilista: marca que atacou neste turno (mesmo padrão da
        // flag race:kitsune:turn-flag); a loja lê no início do turno.
        // Vale para ataque básico E skill — a regra é "não atacar durante
        // um turno", e uma skill ofensiva é um ataque (só a sequência de
        // golpes, classPugilistaOnBasicHit, continua sendo só de básicos).
        if (opts.attacker.classId === "pugilista") {
          const pf = passiveState.entries.find(
            (e) => e.characterId === opts.attacker.id && e.id === "class:pugilista:turn-flag",
          );
          if (!pf) {
            passiveState.entries.push({
              id: "class:pugilista:turn-flag",
              characterId: opts.attacker.id,
              origin: "class",
              name: "Pugilista atacou",
              stacks: 1,
              maxStacks: 1,
              turnsRemaining: null,
              active: true,
              meta: { attacked: true },
            });
          } else {
            pf.meta = { ...pf.meta, attacked: true };
            pf.active = true;
          }
        }
        const arq = classArqueiroOnHit(passiveState, opts.attacker);
        if (arq.damageMult !== 1) damage = Math.round(damage * arq.damageMult);
        if (arq.note) notes.push(arq.note);

        {
          const mon = classMongeOnHit(passiveState, opts.attacker, opts.kind);
          if (mon.agi) aStats.agi += mon.agi;
          if (mon.def) aStats.def = (aStats.def||0) + mon.def;
          // Estado de Disciplina: +20% no dano físico. (O agi/def do retorno
          // chega tarde demais para o dano — B16 — só o multiplicador vale aqui.)
          if (mon.damageMult && mon.damageMult !== 1) damage = Math.round(damage * mon.damageMult);
          if (mon.note) notes.push(mon.note);
        }
        {
          // Duelista — Domínio do Duelo (PvP): cada acerto +1 stack;
          // aos 3, +25% neste golpe e abertura do Domínio pendente
          // para a loja puxar os atingidos depois do dano; dentro do
          // Domínio, +25% contra os puxados (mesmo gancho do PvE).
          const du = classDuelistaOnHit(passiveState, opts.attacker, opts.defender.id);
          if (du.mult && du.mult !== 1) damage = Math.round(damage * du.mult);
          if (du.note) { notes.push(du.note); logs.push(log("passive", `${opts.attacker.name}: ${du.note}`)); }
        }
        {
          const gl = classGladiadorOnHit(passiveState, opts.attacker, opts.defender.id);
          if (gl.mult && gl.mult !== 1) damage = Math.round(damage * gl.mult);
          if (gl.note) notes.push(gl.note);
        }
        {
          const an = classAnatomistaOnHit(passiveState, opts.attacker, opts.defender.id);
          if (an.mult && an.mult !== 1) damage = Math.round(damage * an.mult);
          if (an.note) notes.push(an.note);
        }
        {
          const cr = classCryomanteOnHit(passiveState, opts.attacker, opts.defender.id);
          notes.push(...(cr.notes||[]));
          // Cryomante: a loja consome applyFreeze no defensor (mesmo padrão
          // do applyBlind/applyStun).
          if (cr.applyFreeze) { applyFreeze = true; notes.push("Cryomante: aplicar Freeze 1 turno"); }
        }
        {
          // Druida — Comunhão Natural (PvP): mesmo gancho do PvE. A loja
          // consome druidaComunhao (cura 10% HP/MP + +2 INT por 2 turnos).
          const dr = classDruidaOnHit(passiveState, opts.attacker);
          notes.push(...(dr.notes||[]));
          if (dr.comunhao) druidaComunhao = true;
        }
        {
          // Cavaleiro — Investida Montada: +50% e o empurrão/colisão vai
          // no resultado para a loja resolver no grid (posições vivem na
          // loja). Empurrão pra longe; obstáculo não conta como colisão,
          // só outro inimigo na casa de destino (decisão do Jota,
          // 11/12/2026).
          const inv = classCavaleiroConsumeInvestida(passiveState, opts.attacker, aStats.atk);
          if (inv.mult !== 1) {
            damage = Math.round(damage * inv.mult);
            if (inv.note) notes.push(inv.note);
            cavaleiroInvestida = { collisionDamage: inv.collisionDamage };
          }
        }
        {
          // Cavaleiro Celeste — Descida Celestial: +30% de dano e pousa
          // no chão (perde o +2 AGI e o −30% corpo a corpo). Ação livre
          // 1x por turno enquanto aéreo (decisão do Jota, 11/12/2026) —
          // quem arma e rola o ataque é a loja (descidaCelestial);
          // aqui só consome no acerto, mesmo padrão da Investida.
          // Erro também pousa (loja, depois da rolagem).
          const desc = classCavaleiroCelesteConsumeDescida(passiveState, opts.attacker);
          if (desc.mult !== 1) {
            damage = Math.round(damage * desc.mult);
            if (desc.note) { notes.push(desc.note); logs.push(log("passive", `${opts.attacker.name}: ${desc.note}`)); }
          }
        }


        {
          // Lanceiro — Domínio da Lança: +50% no próximo ataque depois
          // que um inimigo entrou ou saiu do alcance da lança (2 casas,
          // Manhattan — decisão do Jota, 11/12/2026). Quem arma é o
          // movimento do inimigo na loja (moveCombatParticipant); aqui
          // só consome no acerto, mesmo padrão da Investida. Erro não
          // consome (este bloco só roda quando hit).
          const dom = classLanceiroConsumeDominio(passiveState, opts.attacker);
          if (dom.mult !== 1) {
            damage = Math.round(damage * dom.mult);
            if (dom.note) { notes.push(dom.note); logs.push(log("passive", `${opts.attacker.name}: ${dom.note}`)); }
          }
        }

        {
          const rn = classRoninConsume(passiveState, opts.attacker, dStats.hp>0?opts.defender.current.hp/dStats.hp:1);
          if (rn.mult!==1) { damage=Math.round(damage*rn.mult); if(rn.note) notes.push(rn.note); }
        }
        {
          // Ronin — Vingança dos 47: +25% de dano contra o responsável
          // pela queda de um aliado (quem deu o golpe final — decisão
          // do Jota, 11/12/2026; marca posta pela loja no bloco de
          // abate, limpa quando o responsável é derrotado). Não
          // consome e acumula multiplicativamente com a Postura de
          // Espera acima quando os dois valem no mesmo golpe.
          const vg = classRoninVengeanceDamageMult(passiveState, opts.attacker, opts.defender.id);
          if (vg.mult!==1) { damage=Math.round(damage*vg.mult); if(vg.note) notes.push(vg.note); }
        }
        {
          const es = classEspadachimDamageMult(passiveState, opts.attacker, opts.kind);
          if (es.mult!==1) { damage=Math.round(damage*es.mult); if(es.note) notes.push(es.note); }
        }
        {
          // Ceifador: +50% de dano enquanto a Colheita estiver ativa.
          const cf = classCeifadorDamageMult(passiveState, opts.attacker);
          if (cf.mult!==1) { damage=Math.round(damage*cf.mult); if(cf.note) notes.push(cf.note); }
        }
        {
          // Bardo: Harmonia dá +20% de dano aos aliados.
          if (opts.bardoId) {
            const hb = classBardoHarmoniaDamageMult(passiveState, opts.bardoId);
            if (hb.mult!==1) { damage=Math.round(damage*hb.mult); if(hb.note) notes.push(hb.note); }
          }
        }
        {
          const da = classDancarinoOnHit(passiveState, opts.attacker, opts.defender.id, opts.kind);
          if (da.mult!==1) damage=Math.round(damage*da.mult);
          if (da.note) notes.push(da.note);
        }
        {
          // Dançarino — encadeamento (decisão do Jota, 11/12/2026): após
          // acertar tendo se movido no turno, o próximo golpe pode ser
          // desferido imediatamente. O motor não tem limite de 1
          // ataque/turno e atacar nunca trava o movimento — o
          // encadeamento é o próximo golpe com o +2 AGI do Passo de Dança,
          // anunciado no log visível (res.log); a nota também vai para
          // res.notes. Só dispara 1x por turno (flag `chained` no corpo).
          const dc = classDancarinoChain(passiveState, opts.attacker);
          if (dc.note) { notes.push(dc.note); logs.push(log("passive", `${opts.attacker.name}: ${dc.note}`)); }
        }
        {
          // Ilusionista — Inversão Sensorial + Mundo Invertido: o corpo
          // já contava os alvos, mas nada aplicava a inversão nem trocava
          // atributos. Agora o acerto devolve applyInversao para a loja
          // aplicar o efeito `inversao` (2 turnos, movimento espelhado;
          // remove a do alvo anterior dele) e, do 4º inimigo diferente
          // em diante, mundoInvertido liga a troca de atributos na
          // conta de combate enquanto a inversão durar.
          const il = classIlusionistaOnHit(passiveState, opts.attacker, opts.defender.id);
          if (il.applyInversao) {
            applyInversao = true;
            mundoInvertido = il.mundoInvertido;
            replacedInversaoTargetId = il.replacedTargetId;
            if (il.note) { notes.push(il.note); logs.push(log("passive", `${opts.attacker.name}: ${il.note}`)); }
          }
        }
        {
          // Alquimista Sombrio — Corrosão Profana: ataque bem-sucedido
          // contra alvo envenenado por ele consome 1 da contagem (2) e
          // a loja aplica a Corrosão. Vale para qualquer atacante (a
          // descrição diz "ataques contra ele"); erro não consome. O
          // golpe que envenena não consome: a arma acontece depois, na
          // loja, ao aplicar o veneno da skill.
          const cor = classAlquimistaSombrioCorrosaoOnHit(passiveState, opts.defender.id);
          if (cor.applyCorrosao) {
            applyCorrosao = true;
            corrosaoSourceId = cor.sourceId;
            notes.push(...cor.notes);
            logs.push(log("passive", `${opts.defender.name}: ${cor.notes.join(" · ")}`));
          }
        }

                const cac = classCacadorOnHit(passiveState, opts.attacker, opts.defender.id);
        if (cac.damageMult !== 1) damage = Math.round(damage * cac.damageMult);
        if (cac.note) notes.push(cac.note);
        if (classBufaoConsumeExtremist(passiveState, opts.attacker)) {
          // B15: EXTREMISTA causa 100% de ATK (descrição), não AGI.
          const extra = classBufaoExtremistBonusDamage(aStats.atk);
          damage += extra;
          notes.push(`EXTREMISTA: +${extra} dano (ATK)`);
        }
        {
          // Runomante: Efeito da Morte — 30% do HP atual do alvo no próximo
          // ataque ou habilidade, consome as 8 runas. Aditivo, depois dos
          // multiplicadores de dano recebido (Tank/Celeste/Harmonia), então
          // a redução do defensor não vale sobre essa parcela (mesmo padrão
          // do EXTREMISTA logo acima). Só consome em acerto.
          const death = classRunomanteConsumeDeath(passiveState, opts.attacker, opts.defender.current.hp);
          if (death.bonus > 0) { damage += death.bonus; if (death.note) notes.push(death.note); }
        }
        {
          // Monge — Meditação: +20% do ATK de dano adicional no próximo
          // ataque após meditar; consome o efeito. Aditivo, depois das
          // reduções de dano recebido (mesmo padrão do Efeito da Morte
          // acima). Só consome em acerto.
          const med = classMongeConsumeMeditacao(passiveState, opts.attacker, aStats.atk);
          if (med.bonus > 0) { damage += med.bonus; if (med.note) notes.push(med.note); }
        }
      }
    }
    // Magic Booster: bônus de ATK MGC via classAttackerStatMods (stacks)


    const stunChance = raceStunChance(opts.attacker.raceId);
    if (stunChance && Math.random() < stunChance) {
      stun = true;
      notes.push(`${aRace?.passive.name}: Stun`);
    }

    logs.push(
      log(
        mult > 1 ? "crit" : "hit",
        `${opts.attacker.name} acerta ${opts.defender.name} por ${damage} de dano${stun ? " e aplica Stun" : ""}.`,
      ),
    );
  } else {
    // B10: erro do Arqueiro zera a Concentração (não vale para ataque evitado por raça).
    classArqueiroOnMiss(passiveState, opts.attacker);
    logs.push(log("miss", `${opts.attacker.name} erra o ataque contra ${opts.defender.name}.`));
  }

  return {
    attackerRoll,
    defenderRoll,
    hit,
    critMult: mult,
    damage,
    damageDie,
    damageSides: sides,
    counterAvailable,
    stun,
    applyBlind,
    applyPoison,
    applyStun,
    applyFreeze,
    applyCorrosao,
    corrosaoSourceId,
    applyInversao,
    mundoInvertido,
    replacedInversaoTargetId,
    magoVisualEffects,
    restoreMp,
    druidaComunhao,
    cavaleiroInvestida,
    notes,
    log: logs,
    passiveState,
  };
}

export function applyDamage(
  ch: Character,
  amount: number,
  opts?: {
    roll?: () => number;
    /**
     * Paradoxo Temporal da Rita: quando um aliado sofreria dano letal,
     * o tempo volta e ele fica com 25% do HP (1x por batalha).
     * Só vale para dano de combate via applyDamage — morte por
     * sangramento/veneno/explosão no início do turno não passa por aqui
     * (nesses casos o mestre usa `tryRitaParadoxo` na loja).
     * A própria Rita não é salva pelo próprio Paradoxo.
     */
    paradoxo?: { state: PassiveCombatState; ritaId: string };
  },
): {
  ch: Character;
  survivedAt1: boolean;
  stunnedNotDead?: boolean;
  note?: string;
  paradoxoSaved?: boolean;
} {
  const hp = ch.current.hp - amount;
  const result = raceOnLethal(ch, hp, opts?.roll ?? Math.random);
  let finalHp = result.hp;
  let paradoxoSaved = false;
  let note = result.note;
  if (finalHp <= 0 && opts?.paradoxo && ch.id !== opts.paradoxo.ritaId) {
    const { state, ritaId } = opts.paradoxo;
    const entry = state.entries.find(
      (e) => e.characterId === ritaId && e.id === RITA_ENTRY_PARADOXO,
    );
    if (entry?.active && entry.meta?.armed && !entry.meta?.used) {
      const maxHp = finalStats(ch).hp;
      finalHp = Math.max(
        1,
        Math.floor((maxHp * RITA_PARADOX_REVIVE_HP_PCT) / 100),
      );
      entry.meta = { ...entry.meta, armed: false, used: true };
      paradoxoSaved = true;
      note = `Paradoxo Temporal — ${ch.name} seria derrotado, mas o tempo voltou: fica com ${finalHp} HP (25%)`;
    }
  }
  return {
    ch: { ...ch, current: { ...ch.current, hp: Math.max(0, finalHp) } },
    survivedAt1: result.survivedAt1,
    stunnedNotDead: result.stunnedNotDead,
    note,
    paradoxoSaved,
  };
}

export { emptyPassiveState };
export type { PassiveCombatState };
