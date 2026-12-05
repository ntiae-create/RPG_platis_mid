/**
 * Theo mnesia — kit exclusivo: só aplica se o nome do personagem casar com
 * "Theo mnesia" (a normalização mantém o espaço: "theo mnesia").
 * Modelo igual ao do Hilak (src/data/character-kits/hilak.ts).
 * Personagem: humano · mestre-de-marionetes · afinidade física.
 *
 * A classe no catálogo do jogo é "Mestre de Marionetes" (id
 * "mestre-de-marionetes", passiva Fios do Destino) — o kit casa só pelo
 * nome, então funciona do mesmo jeito.
 *
 * Limites do sistema de kits: o kit não recebe o HP dos inimigos, então não
 * consegue conferir sozinho se o alvo do Orcus está com pouca vida nem
 * mostrar o HP dos inimigos para o Fio da vida — o mestre arbitra os dois.
 * Não existe efeito de controle mental no jogo, então o Orcus marca o alvo
 * controlado no estado da batalha para o mestre arbitrar.
 */
import type { CharacterKit, KitResolveContext } from "./types";
import { finalStats } from "@/lib/stats";

export const theoKit: CharacterKit = {
  matchName: "theo mnesia",
  displayName: "Theo mnesia",
  personalPassive: {
    id: "theo-fio-da-vida",
    name: "Fio da vida",
    description:
      "Theo percebe quando um inimigo está com pouca vida.",
  },
  skills: [
    {
      id: "theo-dama-de-ferro",
      name: "Dama de ferro",
      type: "ataque-magico",
      affinity: "fisico",
      cost: { hp: 0, mp: 5, est: 0 },
      target: "unico",
      range: 7,
      duration: 3,
      cooldown: 2,
      description:
        "Prende o inimigo numa dama de ferro, infligindo dano mágico.",
    },
    {
      id: "theo-carrossel",
      name: "Carrossel",
      type: "buff",
      affinity: "fisico",
      cost: { hp: 0, mp: 12, est: 0 },
      target: "unico",
      range: 3,
      duration: 0,
      cooldown: 0,
      description:
        "Cria 12 marionetes — 11 clones e 1 verdadeira. O oponente escolhe uma: verdadeira = Theo perde a marionete até o próximo turno; falsa = cria uma segunda marionete. 1x por combate.",
    },
    {
      id: "theo-orcus",
      name: "Orcus",
      type: "ataque-magico",
      affinity: "fisico",
      cost: { hp: 0, mp: 8, est: 0 },
      target: "unico",
      range: 7,
      duration: 0,
      cooldown: 4,
      description:
        "Troca os fios da marionete por um alvo com pouca vida, controlando-o até Theo quiser.",
    },
  ],

  onCombatStart({ self, passiveState, log }) {
    // Arma o Fio da vida para a batalha. O kit não recebe o HP dos
    // inimigos, então a percepção em si é arbitrada pelo mestre.
    const existing = passiveState.entries.find(
      (e) => e.characterId === self.id && e.id === "char:theo:fio-da-vida",
    );
    if (!existing) {
      passiveState.entries.push({
        id: "char:theo:fio-da-vida",
        characterId: self.id,
        origin: "character",
        name: "Fio da vida",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: {},
      });
    } else {
      existing.active = true;
    }
    log(`${self.name}: Fio da vida ativo — Theo percebe os inimigos com pouca vida`);
  },

  resolveSkill(skillId, ctx: KitResolveContext) {
    const { attacker, enemyIds, applyStatus, damageEnemy, log, passiveState, rollDie } = ctx;

    if (skillId === "theo-dama-de-ferro") {
      const target = ctx.defenderId;
      if (!target || !enemyIds.includes(target)) {
        log(`${attacker.name}: Dama de ferro — escolha um inimigo como alvo`);
        return;
      }
      // "immobilize" impede ações; a duração de 3 turnos vem da ficha.
      // O valor do dano mágico não veio na ficha — usa o ataque mágico
      // básico do jogo (1dATK MGC).
      applyStatus("immobilize", target, {
        duration: 3,
        stacks: 1,
        sourceId: attacker.id,
      });
      const dano = rollDie(finalStats(attacker).atkMgc);
      damageEnemy(target, dano);
      log(`${attacker.name}: Dama de ferro — inimigo preso por 3 turnos e ${dano} de dano mágico`);
      return;
    }

    if (skillId === "theo-carrossel") {
      // 1x por combate: se já usou, o kit bloqueia — mas o custo já foi
      // descontado pela loja antes de chamar o kit (comportamento do jogo).
      const used = passiveState.entries.find(
        (e) => e.characterId === attacker.id && e.id === "char:theo:carrossel",
      );
      if (used) {
        log(`${attacker.name}: Carrossel — já usado neste combate (1x por combate)`);
        return;
      }
      // Sorteia a posição da marionete verdadeira (1–12). O oponente
      // escolhe uma: se for a verdadeira, Theo perde a marionete até o
      // próximo turno; se for falsa, cria uma segunda marionete. Criar e
      // remover marionetes é mecânica da classe — o mestre arbitra.
      const verdadeira = rollDie(12);
      passiveState.entries.push({
        id: "char:theo:carrossel",
        characterId: attacker.id,
        origin: "character",
        name: "Carrossel",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { trueSlot: verdadeira },
      });
      log(
        `${attacker.name}: Carrossel — 12 marionetes criadas (11 clones e 1 verdadeira, nº ${verdadeira}). O oponente escolhe uma`,
      );
      return;
    }

    if (skillId === "theo-orcus") {
      const target = ctx.defenderId;
      if (!target || !enemyIds.includes(target)) {
        log(`${attacker.name}: Orcus — escolha um inimigo como alvo`);
        return;
      }
      // O kit não recebe o HP do alvo, então não consegue conferir se ele
      // está com pouca vida — o mestre confirma. Não existe efeito de
      // controle no jogo: o kit marca o alvo controlado no estado da
      // batalha (sem duração — até Theo soltar) para o mestre arbitrar.
      passiveState.entries.push({
        id: "char:theo:orcus",
        characterId: target,
        origin: "character",
        name: "Orcus (controlado)",
        stacks: 1,
        maxStacks: 1,
        turnsRemaining: null,
        active: true,
        meta: { from: attacker.id },
      });
      log(
        `${attacker.name}: Orcus — fios trocados, alvo controlado até Theo quiser. Mestre: confirme que o alvo está com pouca vida`,
      );
      return;
    }
  },
};
