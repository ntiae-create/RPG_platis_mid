/**
 * Carrara — kit exclusivo: só aplica se o nome do personagem casar com "Carrara".
 * Modelo igual ao do Hilak (src/data/character-kits/hilak.ts).
 * Personagem: semi-besta · espadachim · afinidade trevas.
 *
 * Limites do sistema de kits (iguais aos do Ayles): o kit não recebe entrada
 * do jogador (não dá para escolher o número do Jogo do Dedão na hora do uso),
 * não enxerga posições no mapa (não dá para trocar de lugar no Plop nem
 * passar a Batata Quente ao alvo mais próximo) e não tem gancho de fim de
 * turno com dano. O que o kit faz está em resolveSkill; o resto fica
 * registrado no log para o mestre arbitrar.
 */
import type { CharacterKit, KitResolveContext } from "./types";
import { finalStats } from "@/lib/stats";

function rollNdS(rollDie: (n: number) => number, n: number, sides: number): number {
  let t = 0;
  for (let i = 0; i < n; i++) t += rollDie(sides);
  return t;
}

/** Alvo do kit: o defensor escolhido, se for inimigo; senão, o primeiro inimigo. */
function kitTarget(ctx: KitResolveContext): string | null {
  if (ctx.defenderId && ctx.enemyIds.includes(ctx.defenderId)) return ctx.defenderId;
  return ctx.enemyIds[0] ?? null;
}

export const carraraKit: CharacterKit = {
  matchName: "carrara",
  displayName: "Carrara",
  personalPassive: {
    id: "carrara-defensor-justica",
    name: "Defensor da Justiça",
    description:
      "Ao entrar em batalha, todos os aliados ganham +2 DEF por 3 turnos.",
  },
  skills: [
    {
      id: "carrara-jogo-dedao",
      name: "Jogo do Dedão",
      type: "ataque",
      affinity: "trevas",
      cost: { hp: 0, mp: 0, est: 7 },
      target: "unico",
      range: 3,
      duration: 1,
      cooldown: 2,
      description:
        "O jogador escolhe um número de 1 a 4 e o d4 é girado 3 vezes (3 golpes): se cair o número escolhido, ele erra o golpe. Errando 1, ainda tem 2; errando 2, ainda tem 1; errando os 3, não causa dano.",
    },
    {
      id: "carrara-plop",
      name: "Plop",
      type: "ataque-magico",
      affinity: "trevas",
      cost: { hp: 0, mp: 3, est: 0 },
      target: "unico",
      range: 5,
      duration: 0,
      cooldown: 0,
      description:
        "Troca de lugar com qualquer pessoa da arena — aliado ou inimigo. Pode ser usado até 3 vezes; depois não pode mais ser usado durante o combate.",
    },
    {
      id: "carrara-batata-quente",
      name: "Batata Quente",
      type: "ataque-magico",
      affinity: "trevas",
      cost: { hp: 0, mp: 11, est: 0 },
      target: "area",
      range: 300,
      duration: 9,
      cooldown: 0,
      description:
        "A batata começa no alvo escolhido e vai passando entre cada inimigo, sem voltar ao alvo anterior: decidida por um d15, usa 4d5. Na rodada 9 de ativação, explode causando dano = turno ×3 (só 1x por batalha).",
    },
  ],

  onCombatStart({ self, allyIds, passiveState, applyStatus, log }) {
    const targets = allyIds.includes(self.id) ? allyIds : [...allyIds, self.id];
    for (const id of targets) {
      applyStatus("def", id, { duration: 3, stacks: 1, sourceId: self.id });
    }
    const existing = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === "char:carrara:defensor-justica",
    );
    if (!existing) {
      passiveState.entries.push({
        id: "char:carrara:defensor-justica",
        characterId: self.id,
        origin: "character",
        name: "Defensor da Justiça",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: 3,
        active: true,
        meta: { def: 2 },
      });
    } else {
      existing.active = true;
      existing.turnsRemaining = 3;
      existing.meta = { ...existing.meta, def: 2 };
    }
    log(`${self.name}: Defensor da Justiça — aliados ganham +2 DEF por 3 turnos`);
  },

  resolveSkill(skillId, ctx: KitResolveContext) {
    const { attacker, enemyIds, applyStatus, damageEnemy, log, rollDie, passiveState } = ctx;

    if (skillId === "carrara-jogo-dedao") {
      const target = kitTarget(ctx);
      if (!target) {
        log(`${attacker.name}: Jogo do Dedão — sem alvo inimigo`);
        return;
      }
      // O kit não tem campo para o jogador escolher o número na hora do uso,
      // então o número do dedão é sorteado (1d4) e mostrado no log. Cada
      // ataque rola 1d4: se cair o número, erra; senão, acerta com o dano de
      // um ataque básico (1dATK, como o jogo calcula).
      const numero = rollDie(4);
      const atk = Math.max(1, finalStats(attacker).atk);
      let acertos = 0;
      let danoTotal = 0;
      for (let i = 0; i < 3; i++) {
        const dado = rollDie(4);
        if (dado === numero) continue;
        const dmg = Math.max(1, rollDie(atk));
        damageEnemy(target, dmg);
        acertos += 1;
        danoTotal += dmg;
      }
      log(
        `${attacker.name}: Jogo do Dedão — número do dedão: ${numero} · ${acertos}/3 acertos, ${danoTotal} de dano`,
      );
      return;
    }

    if (skillId === "carrara-plop") {
      // Até 3 usos por combate, contados no estado da batalha. Se já usou 3,
      // só avisa no log. Atenção: o custo (3 MP) já foi descontado pela loja
      // antes de chegar aqui, então um 4º uso na mesma batalha gasta o custo.
      const entry = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === "char:carrara:plop-usos",
      );
      const usos = Number(entry?.meta?.uses ?? 0);
      if (usos >= 3) {
        log(`${attacker.name}: Plop já foi usado 3 vezes neste combate`);
        return;
      }
      if (!entry) {
        passiveState.entries.push({
          id: "char:carrara:plop-usos",
          characterId: attacker.id,
          origin: "character",
          name: "Plop (usos)",
          stacks: 1,
          maxStacks: 1,
          turnsRemaining: null,
          active: true,
          meta: { uses: 1 },
        });
      } else {
        entry.stacks = usos + 1;
        entry.meta = { ...entry.meta, uses: usos + 1 };
      }
      // A troca de lugar em si NÃO é aplicada pelo kit: o kit não enxerga
      // as posições no mapa (combatPositions). O mestre move os dois tokens
      // na mão; o log abaixo registra a troca e a contagem de usos.
      log(`${attacker.name}: Plop — trocou de lugar com o alvo escolhido (uso ${usos + 1}/3)`);
      return;
    }

    if (skillId === "carrara-batata-quente") {
      // Só 1x por batalha, marcada no estado da batalha.
      const used = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === "char:carrara:batata-quente-usada",
      );
      if (used) {
        log(`${attacker.name}: Batata Quente já foi usada nesta batalha`);
        return;
      }
      const target = kitTarget(ctx);
      if (!target) {
        log(`${attacker.name}: Batata Quente — sem alvo inimigo`);
        return;
      }
      passiveState.entries.push({
        id: "char:carrara:batata-quente-usada",
        characterId: attacker.id,
        origin: "character",
        name: "Batata Quente (usada)",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { used: true },
      });
      const d15 = rollDie(15);
      const soma4d5 = rollNdS(rollDie, 4, 5);
      // A batata fica no alvo inicial com o status Explosão por 9 turnos
      // (dano 9 × 3 = 27 na explosão). A passagem entre cada inimigo, sem
      // voltar ao anterior, não é aplicada pelo kit — o kit não enxerga
      // distâncias no mapa; o mestre passa a batata na mão e o dano
      // acumulativo pelas casas fica por conta dele.
      applyStatus("explosion", target, {
        duration: 9,
        stacks: 1,
        power: 27,
        sourceId: attacker.id,
      });
      log(
        `${attacker.name}: Batata Quente — d15=${d15}, 4d5=${soma4d5}, explode em 9 turnos (dano 9×3=27)`,
      );
      return;
    }
  },
};
