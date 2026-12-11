/**
 * Rita — personagem ESPECIAL (suporte temporal), não um kit comum.
 * Só aplica se o nome do personagem casar com "Rita".
 * Modelo igual ao do Hilak (src/data/character-kits/hilak.ts).
 *
 * Personagem: Chronums · Atemporal · afinidade luz.
 * - Raça Chronums e classe Atemporal são DELA e novas, fora do catálogo
 *   dos players (25 raças / 43 classes). As passivas são específicas
 *   dela — NÃO são as passivas de raça/classe dos players.
 * - Justiça (Chaos Zero Nightmare) não existe no Platis; Luz é o
 *   mapeamento. Nível intermediário, bem apelona mas com limites.
 *
 * Regras do Chamado Temporal (ver src/lib/special-characters/rita-summon.ts):
 * - Invocação 1x por batalha, no máximo 3 participações por dia.
 * - Cada participação dura 3 turnos; depois ela some.
 * - 1 skill por turno e cada skill só 1x por batalha (4 skills, 3 turnos
 *   por aparição: usa no máximo 3 — escolha tática).
 *
 * Limites do sistema de kits (mesmo padrão dos outros kits):
 * - O Paradoxo Temporal NÃO tem gancho automático de dano letal: não há
 *   evento de dano letal para kits em src/lib/store.ts, então o mestre
 *   aplica o salvamento na mão (igual ao revive da Ayles). A entrada
 *   abaixo deixa a passiva marcada para esse gancho futuro.
 * - O Decreto Futuro também não tem gancho de zerar recargas no kit:
 *   o kit marca o uso (1x por batalha) e registra no log para o mestre
 *   zerar as recargas na mão (igual ao escudo da Determinação do Randel).
 * - A Crônica só cresce quando um aliado usa uma habilidade: a loja
 *   chama `ritaOnAllySkillUsed` no bloco "Skill used" do store.
 * - A Ascensão Cronal desconta MP ANTES do desconto de custo da loja,
 *   via `ritaAscensaoDiscount` — o kit sozinho não devolve MP.
 */
import type { CharacterKit, KitResolveContext } from "./types";
import { finalStats } from "@/lib/stats";
import {
  RITA_CHRONICLE_MAX,
  RITA_ENTRY_CRONICA,
  RITA_ENTRY_PARADOXO,
  RITA_ENTRY_SKILL_TURN,
  ritaSkillUsedEntryId,
} from "@/lib/special-characters/rita-summon";

/** Alvo aliado do kit: o defensor escolhido, se for aliado; senão, a própria Rita. */
function allyTarget(ctx: KitResolveContext): string {
  if (ctx.defenderId && ctx.allyIds.includes(ctx.defenderId)) return ctx.defenderId;
  return ctx.attacker.id;
}

export const ritaKit: CharacterKit = {
  matchName: "rita",
  displayName: "Rita",
  personalPassive: {
    id: "rita-cronica-temporal",
    name: "Crônica Temporal",
    description:
      "Quando um aliado usa uma habilidade, Rita ganha 1 pilha de Crônica (máx. 6). No fim do turno, cada pilha vira 1 de Ascensão Cronal, que Rita gasta no lugar de 1 MP.",
  },
  skills: [
    {
      id: "rita-aceleracao-temporal",
      name: "Aceleração Temporal",
      type: "buff",
      affinity: "luz",
      cost: { hp: 0, mp: 3, est: 1 },
      target: "unico",
      range: 6,
      duration: 2,
      cooldown: 1,
      description:
        "+2 ATK e +2 ATK MGC a um aliado por 2 turnos (Fortalecimento).",
    },
    {
      id: "rita-rebobinar",
      name: "Rebobinar",
      type: "heal",
      affinity: "luz",
      cost: { hp: 0, mp: 6, est: 1 },
      target: "unico",
      range: 6,
      duration: 0,
      cooldown: 2,
      description: "Cura 15 HP de um aliado e limpa 1 debuff.",
    },
    {
      id: "rita-colapso-eixo-temporal",
      name: "Colapso do Eixo Temporal",
      type: "ataque-magico",
      affinity: "luz",
      cost: { hp: 0, mp: 10, est: 2 },
      target: "area",
      range: 6,
      duration: 0,
      cooldown: 3,
      description:
        "Dano em área: ATK MGC + 1d12 + 3 por pilha de Crônica consumida (consome todas as pilhas).",
    },
    {
      id: "rita-decreto-futuro",
      name: "Decreto Futuro",
      type: "buff",
      affinity: "luz",
      cost: { hp: 0, mp: 12, est: 2 },
      target: "area",
      range: 12,
      duration: 0,
      cooldown: 0,
      description:
        "Zera a recarga de todas as habilidades dos aliados (1x por batalha).",
    },
  ],

  onCombatStart({ self, passiveState, log }) {
    // Arma a Crônica Temporal para a batalha (pilhas em `stacks`, máx. 6;
    // a Ascensão Cronal fica em `meta.ascensao`).
    const cronica = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === RITA_ENTRY_CRONICA,
    );
    if (!cronica) {
      passiveState.entries.push({
        id: RITA_ENTRY_CRONICA,
        characterId: self.id,
        origin: "character",
        name: "Crônica Temporal",
        stacks: 0,
        maxStacks: RITA_CHRONICLE_MAX,
        turnsRemaining: null,
        active: true,
        meta: { ascensao: 0 },
      });
    } else {
      cronica.active = true;
      cronica.stacks = 0;
      cronica.meta = { ...cronica.meta, ascensao: 0 };
    }
    // Arma o Paradoxo Temporal (1x por batalha, aplicado pelo mestre).
    const paradoxo = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === RITA_ENTRY_PARADOXO,
    );
    if (!paradoxo) {
      passiveState.entries.push({
        id: RITA_ENTRY_PARADOXO,
        characterId: self.id,
        origin: "character",
        name: "Paradoxo Temporal",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { armed: true, used: false },
      });
    } else {
      paradoxo.active = true;
      paradoxo.meta = { ...paradoxo.meta, armed: true, used: false };
    }
    log(
      `${self.name}: Crônica Temporal armada — aliados usando habilidades geram Crônica (máx. 6), que vira Ascensão Cronal no fim do turno`,
    );
    log(
      `${self.name}: Paradoxo Temporal armado — 1x por batalha, um aliado que seria derrotado fica com 25% do HP (mestre aplica na mão)`,
    );
  },

  onPassiveTurn({ self, passiveState, log }) {
    // No início do turno da Rita (fim do turno anterior), cada pilha de
    // Crônica vira 1 de Ascensão Cronal. O marcador de "1 skill por turno"
    // já foi desativado antes, pelo tick de durações da loja.
    const cronica = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === RITA_ENTRY_CRONICA,
    );
    if (!cronica || !cronica.active) return;
    const pilhas = cronica.stacks;
    if (pilhas <= 0) return;
    const ascensao = Number(cronica.meta?.ascensao ?? 0) + pilhas;
    cronica.stacks = 0;
    cronica.meta = { ...cronica.meta, ascensao };
    log(
      `${self.name}: Crônica Temporal — ${pilhas} pilha(s) de Crônica viraram Ascensão Cronal (total: ${ascensao})`,
    );
  },

  resolveSkill(skillId, ctx: KitResolveContext) {
    const { attacker, allyIds, enemyIds, applyStatus, damageEnemy, healAlly, log, rollDie, passiveState } = ctx;

    // Regra da personagem especial: 1 skill por turno. O marcador é criado
    // com turnsRemaining 1 e a loja o desativa no início do próximo turno
    // da Rita (tickPassiveDurations). Se ainda estiver ativo, a skill foi
    // bloqueada — o custo já foi descontado pela loja antes de chegar aqui,
    // mesmo comportamento aceito no Fôlego de Guerra da Ayles.
    const usadaNesteTurno = passiveState.entries.find(
      (e) =>
        e.characterId === attacker.id &&
        e.id === RITA_ENTRY_SKILL_TURN &&
        e.active,
    );
    if (usadaNesteTurno) {
      log(`${attacker.name}: Rita já usou uma skill neste turno (1 skill por turno)`);
      return;
    }
    // Regra da personagem especial: cada skill só 1x por batalha.
    const usadaNestaBatalha = passiveState.entries.find(
      (e) =>
        e.characterId === attacker.id &&
        e.id === ritaSkillUsedEntryId(skillId) &&
        e.active,
    );
    if (usadaNestaBatalha) {
      const skill = ritaKit.skills.find((s) => s.id === skillId);
      log(`${attacker.name}: ${skill?.name ?? skillId} já foi usada nesta batalha (1x por batalha)`);
      return;
    }
    passiveState.entries.push({
      id: RITA_ENTRY_SKILL_TURN,
      characterId: attacker.id,
      origin: "character",
      name: "Rita — skill usada neste turno",
      stacks: 1,
      maxStacks: 1,
      turnsRemaining: 1,
      active: true,
      meta: {},
    });
    passiveState.entries.push({
      id: ritaSkillUsedEntryId(skillId),
      characterId: attacker.id,
      origin: "character",
      name: `Rita — ${skillId} usada`,
      stacks: 1,
      maxStacks: 1,
      turnsRemaining: null,
      active: true,
      meta: { used: true },
    });

    if (skillId === "rita-aceleracao-temporal") {
      const target = allyTarget(ctx);
      // O buff "strengthening" do próprio jogo: +2 ATK e +2 ATK MGC por 2 turnos.
      applyStatus("strengthening", target, {
        duration: 2,
        stacks: 1,
        sourceId: attacker.id,
      });
      log(`${attacker.name}: Aceleração Temporal — +2 ATK e +2 ATK MGC por 2 turnos`);
      return;
    }

    if (skillId === "rita-rebobinar") {
      const target = allyTarget(ctx);
      healAlly(target, 15);
      // "clean" remove debuffs gerais e dá imunidade a debuffs por 1 turno.
      applyStatus("clean", target, {
        duration: 1,
        stacks: 1,
        sourceId: attacker.id,
      });
      log(`${attacker.name}: Rebobinar — curou 15 HP e limpou debuffs`);
      return;
    }

    if (skillId === "rita-colapso-eixo-temporal") {
      const cronica = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === RITA_ENTRY_CRONICA,
      );
      const pilhas = cronica?.stacks ?? 0;
      const stats = finalStats(attacker);
      const dado = rollDie(12);
      const dmg = Math.max(1, stats.atkMgc + dado + 3 * pilhas);
      for (const eid of enemyIds) {
        damageEnemy(eid, dmg);
      }
      // Consome todas as pilhas de Crônica.
      if (cronica) cronica.stacks = 0;
      log(
        `${attacker.name}: Colapso do Eixo Temporal — ${dmg} de dano em área (ATK MGC ${stats.atkMgc} + 1d12=${dado} + 3 × ${pilhas} Crônica)`,
      );
      return;
    }

    if (skillId === "rita-decreto-futuro") {
      // Zerar recargas não tem gancho no sistema de kits: não há acesso
      // às recargas dos aliados no contexto do kit. O uso (1x por batalha)
      // já foi marcado acima; o mestre zera as recargas na mão.
      void allyIds;
      log(
        `${attacker.name}: Decreto Futuro — Mestre: zere a recarga de todas as habilidades dos aliados (1x por batalha)`,
      );
      return;
    }
  },
};
