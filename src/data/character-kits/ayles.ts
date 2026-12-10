/**
 * Ayles — kit exclusivo: só aplica se o nome do personagem casar com "Ayles".
 * Modelo igual ao do Hilak (src/data/character-kits/hilak.ts).
 */
import type { CharacterKit, KitResolveContext } from "./types";
import { finalStats } from "@/lib/stats";

export const aylesKit: CharacterKit = {
  matchName: "ayles",
  displayName: "Ayles",
  personalPassive: {
    id: "ayles-quebra-espectativa",
    name: "Quebra de Espectativa",
    description:
      "Ativa após o personagem ser derrotado: revive com 50% da vida (uma vez por batalha).",
  },
  skills: [
    {
      id: "ayles-corte-aereo",
      name: "Corte Aéreo",
      type: "ataque",
      affinity: "vento",
      cost: { hp: 0, mp: 3, est: 5 },
      target: "area",
      range: 8,
      duration: 0,
      cooldown: 2,
      description:
        "Corte em linha reta de 8 quadrados na direção escolhida (frente, lado ou trás, sem curva): dano = ATK + ATK MGC + 1d12 aos inimigos na linha. Atinge também inimigos voadores.",
    },
    {
      id: "ayles-aprimoramento-mortal",
      name: "Aprimoramento Mortal",
      type: "buff",
      affinity: "fisico",
      cost: { hp: 2, mp: 0, est: 0 },
      target: "unico",
      range: 1,
      duration: 2,
      cooldown: 0,
      description:
        "Sacrifica 2 HP e aplica em si mesmo: +2 ATK e +2 ATK MGC por 2 turnos (Fortalecimento).",
    },
    {
      id: "ayles-folego-guerra",
      name: "Fôlego de Guerra",
      type: "heal",
      affinity: "vento",
      cost: { hp: 0, mp: 5, est: 10 },
      target: "unico",
      range: 1,
      duration: 0,
      cooldown: 0,
      description: "Recupera 50% do HP máximo (uma vez por batalha).",
    },
  ],

  onCombatStart({ self, passiveState, log }) {
    // Arma a passiva para a batalha. O revive automático ainda não é
    // disparado pelo sistema de kits: não há gancho de dano letal para
    // kits em src/lib/store.ts, então até esse gancho existir o mestre
    // aplica o revive manualmente quando o HP do Ayles chegar a 0.
    // A entrada abaixo deixa a passiva marcada para esse gancho futuro.
    const existing = passiveState.entries.find(
      (e) =>
        e.characterId === self.id && e.id === "char:ayles:quebra-espectativa",
    );
    if (!existing) {
      passiveState.entries.push({
        id: "char:ayles:quebra-espectativa",
        characterId: self.id,
        origin: "character",
        name: "Quebra de Espectativa",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { armed: true, used: false },
      });
    } else {
      existing.active = true;
      existing.meta = { ...existing.meta, armed: true, used: false };
    }
    log(`${self.name}: Quebra de Espectativa armada — revive com 50% da vida (1x por batalha)`);
  },

  resolveSkill(skillId, ctx: KitResolveContext) {
    const { attacker, enemyIds, applyStatus, damageEnemy, healAlly, log, rollDie, passiveState } = ctx;

    if (skillId === "ayles-corte-aereo") {
      // Linha reta de 8 quadrados na direção escolhida (frente, lado ou
      // trás, sem curva). O kit não enxerga posições nem direção no mapa,
      // então o alvo escolhido é o primeiro inimigo da linha: o kit causa
      // o dano nele e registra no log para o mestre aplicar o mesmo dano
      // aos demais inimigos na linha.
      const target = ctx.defenderId && enemyIds.includes(ctx.defenderId) ? ctx.defenderId : null;
      if (!target) {
        log(`${attacker.name}: Corte Aéreo — escolha a direção e um inimigo na linha como alvo`);
        return;
      }
      const stats = finalStats(attacker);
      const dado = rollDie(12);
      const dmg = Math.max(1, stats.atk + stats.atkMgc + dado);
      damageEnemy(target, dmg);
      log(
        `${attacker.name}: Corte Aéreo — ${dmg} de dano na linha (ATK ${stats.atk} + ATK MGC ${stats.atkMgc} + 1d12=${dado}). Mestre: aplique ${dmg} aos demais inimigos na linha de 8 quadrados`,
      );
      return;
    }

    if (skillId === "ayles-aprimoramento-mortal") {
      // O custo de 2 HP já foi descontado pela loja (store.ts) antes de
      // chegar aqui, pelo cost.hp da habilidade. O efeito usa o buff
      // "strengthening" do próprio jogo: +2 ATK e +2 ATK MGC por 2 turnos.
      applyStatus("strengthening", attacker.id, {
        duration: 2,
        stacks: 1,
        sourceId: attacker.id,
      });
      log(`${attacker.name}: Aprimoramento Mortal — sacrificou 2 HP, +2 ATK e +2 ATK MGC por 2 turnos`);
      return;
    }

    if (skillId === "ayles-folego-guerra") {
      // Uma vez por batalha: marca o uso no estado da batalha. Se já foi
      // usada, só avisa no log e não cura de novo. Atenção: o custo
      // (5 MP / 10 EST) já foi descontado pela loja antes de chegar aqui,
      // então um segundo uso na mesma batalha gasta o custo sem curar.
      const used = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === "char:ayles:folego-guerra-usado",
      );
      if (used) {
        log(`${attacker.name}: Fôlego de Guerra já foi usado nesta batalha`);
        return;
      }
      passiveState.entries.push({
        id: "char:ayles:folego-guerra-usado",
        characterId: attacker.id,
        origin: "character",
        name: "Fôlego de Guerra (usado)",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { used: true },
      });
      // healAlly com -1 = 50% do HP máximo (regra da loja, igual à Cura infernal do Hilak).
      healAlly(attacker.id, -1);
      log(`${attacker.name}: Fôlego de Guerra — recuperou 50% do HP máximo`);
      return;
    }
  },
};
