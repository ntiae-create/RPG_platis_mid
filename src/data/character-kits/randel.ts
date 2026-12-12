/**
 * Randel — kit exclusivo: só aplica se o nome do personagem casar com "Randel".
 * Modelo igual ao do Hilak (src/data/character-kits/hilak.ts).
 * Personagem: elfo · clérigo · afinidade luz.
 *
 * Custos: todos em MP. Alcance: arena de combate inteira nas três skills
 * (decisão do Jota em 12/12/2026 — o Randel é o único healer, então
 * alcança qualquer aliado; range 300 é o mesmo valor de arena toda da
 * Batata Quente do Carrara, a arena tem 16x12 e a maior distância
 * possível é 26 casas). Recargas confirmadas pelo Jota em 12/12/2026:
 * Benção 3, Água Benta 2, Determinação 4.
 *
 * Limites do sistema de kits: o kit não recebe os atributos dos outros
 * aliados (só os do próprio Randel), então o +1 no maior atributo da
 * Água Benta só é calculado sozinho quando o alvo é o próprio Randel; em
 * outro aliado, o kit cura e registra no log que o mestre aplica o +1.
 * O escudo da Determinação também não tem gancho de absorção de dano no
 * kit — o kit aplica +2 DEF/+2 RES e marca o escudo para o mestre arbitrar
 * a absorção e a cura de 50% do dano.
 */
import type { CharacterKit, KitResolveContext } from "./types";
import { finalStats } from "@/lib/stats";

/** Atributos que podem ser o maior de um personagem, com o efeito do jogo. */
const MAIOR_ATRIBUTO = [
  { key: "atk", effectId: "atk", label: "ATK" },
  { key: "atkMgc", effectId: "atk_mgc", label: "ATK MGC" },
  { key: "def", effectId: "def", label: "DEF" },
  { key: "res", effectId: "res", label: "RES" },
  { key: "agi", effectId: "agi", label: "AGI" },
  { key: "int", effectId: "int", label: "INT" },
] as const;

/** Alvo aliado do kit: o defensor escolhido, se for aliado; senão, o próprio Randel. */
function allyTarget(ctx: KitResolveContext): string {
  if (ctx.defenderId && ctx.allyIds.includes(ctx.defenderId)) return ctx.defenderId;
  return ctx.attacker.id;
}

export const randelKit: CharacterKit = {
  matchName: "randel",
  displayName: "Randel",
  personalPassive: {
    id: "randel-ligacao-clerial",
    name: "Ligação Clerial",
    description:
      "3 usos por batalha: a cura ganha +1 no 1º uso, +2 no 2º e +3 no 3º.",
  },
  skills: [
    {
      id: "randel-bencao",
      name: "Benção",
      type: "buff",
      affinity: "luz",
      cost: { hp: 0, mp: 5, est: 0 },
      target: "area",
      range: 300,
      duration: 2,
      cooldown: 3,
      description:
        "Remove todos os debuffs dos aliados e os deixa imunes a debuffs por 2 rodadas. Alcance: arena toda.",
    },
    {
      id: "randel-agua-benta",
      name: "Água Benta",
      type: "heal",
      affinity: "luz",
      cost: { hp: 0, mp: 8, est: 0 },
      target: "unico",
      range: 300,
      duration: 2,
      cooldown: 2,
      description:
        "Cura 8 de vida e dá +1 no maior atributo do aliado por 2 turnos. Alcance: arena toda.",
    },
    {
      id: "randel-determinacao",
      name: "Determinação",
      type: "buff",
      affinity: "luz",
      cost: { hp: 0, mp: 20, est: 0 },
      target: "unico",
      range: 300,
      duration: 2,
      cooldown: 4,
      description:
        "Cria um escudo de luz que absorve dano e transmite a cura de acordo com 50% do dano levado, suportando apenas 1 golpe. Alcance: arena toda.",
    },
  ],

  onCombatStart({ self, passiveState, log }) {
    // Arma a Ligação Clerial para a batalha (3 usos, contados na Água Benta).
    const existing = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === "char:randel:ligacao-clerial",
    );
    if (!existing) {
      passiveState.entries.push({
        id: "char:randel:ligacao-clerial",
        characterId: self.id,
        origin: "character",
        name: "Ligação Clerial",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { uses: 0 },
      });
    } else {
      existing.active = true;
      existing.meta = { ...existing.meta, uses: 0 };
    }
    log(`${self.name}: Ligação Clerial armada — +1/+2/+3 na cura (3 usos por batalha)`);
  },

  resolveSkill(skillId, ctx: KitResolveContext) {
    const { attacker, allyIds, applyStatus, healAlly, log, passiveState } = ctx;

    if (skillId === "randel-bencao") {
      // "clean" remove debuffs e dá imunidade a debuffs (mesmo efeito usado
      // pela passiva do Hilak); a duração de 2 rodadas vem do parâmetro.
      for (const id of allyIds) {
        applyStatus("clean", id, { duration: 2, stacks: 1, sourceId: attacker.id });
      }
      log(`${attacker.name}: Benção — debuffs removidos, aliados imunes a debuffs por 2 rodadas`);
      return;
    }

    if (skillId === "randel-agua-benta") {
      const target = allyTarget(ctx);
      // Ligação Clerial: 1º uso +1, 2º uso +2, 3º uso +3 na cura (3 usos
      // por batalha; depois disso, sem bônus).
      const entry = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === "char:randel:ligacao-clerial",
      );
      const usos = Number(entry?.meta?.uses ?? 0);
      const bonus = usos < 3 ? usos + 1 : 0;
      if (entry) {
        entry.meta = { ...entry.meta, uses: Math.min(3, usos + 1) };
        entry.stacks = Math.min(3, usos + 1);
      }
      healAlly(target, 8 + bonus);
      // +1 no maior atributo: os efeitos do jogo dão +2 (INT dá +5), então
      // o valor aplicado é o do sistema. O maior atributo só pode ser
      // calculado quando o alvo é o próprio Randel, porque o kit só recebe
      // os atributos dele — em outro aliado, o mestre aplica o +1 na mão.
      if (target === attacker.id) {
        const stats = finalStats(attacker);
        const maior = MAIOR_ATRIBUTO.reduce((a, b) =>
          stats[b.key] > stats[a.key] ? b : a,
        );
        applyStatus(maior.effectId, target, {
          duration: 2,
          stacks: 1,
          sourceId: attacker.id,
        });
        log(
          `${attacker.name}: Água Benta — curou ${8 + bonus} (8 + Ligação +${bonus}, uso ${Math.min(3, usos + 1)}/3) e +1 em ${maior.label} por 2 turnos`,
        );
      } else {
        log(
          `${attacker.name}: Água Benta — curou ${8 + bonus} (8 + Ligação +${bonus}, uso ${Math.min(3, usos + 1)}/3). Mestre: aplique +1 no maior atributo do aliado por 2 turnos`,
        );
      }
      return;
    }

    if (skillId === "randel-determinacao") {
      const target = allyTarget(ctx);
      // O escudo em si (absorver o golpe e curar 50% do dano levado) não tem
      // gancho no sistema de kits: não há evento de dano sofrido para kits.
      // O kit aplica o buff "defender" (+2 DEF e +2 RES por 2 turnos) como
      // escudo e marca o escudo no estado da batalha (1 golpe) para o
      // mestre arbitrar a absorção e a cura de 50%.
      applyStatus("defender", target, {
        duration: 2,
        stacks: 1,
        sourceId: attacker.id,
      });
      passiveState.entries.push({
        id: "char:randel:determinacao",
        characterId: target,
        origin: "character",
        name: "Determinação (escudo)",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: 2,
        active: true,
        meta: { hitsLeft: 1, from: attacker.id },
      });
      log(`${attacker.name}: Determinação — escudo de luz (1 golpe; cura 50% do dano levado)`);
      return;
    }
  },
};
