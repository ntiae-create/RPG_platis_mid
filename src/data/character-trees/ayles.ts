import { comboKey, type CharacterTree } from "./types";

/**
 * Árvore de Ayles — Semi-besta · Berserk · Mágico.
 * Feita à mão, do zero, com três ramos — um para cada escolha:
 * - ramo Raça (3 estágios): Frenesi Controlado → atributo (+2) → Herança (+3)
 * - ramo Afinidade (3 estágios): Centelha (básico) → Distorção → Infect (auge)
 * - ramo Classe (3 estágios): Fúria Crescente → atributo (+2) → Técnica (+3 ATK)
 * Os três ramos se encontram na convergência Quebra de Espectativa
 * (passiva do kit) e terminam no Despertar com as 3 habilidades do kit.
 * O Despertar só abre quando os 3 ramos estão no máximo.
 */
export const AYLES_TREE: CharacterTree = {
  id: comboKey("semi-besta", "berserk", "magico"),
  characterName: "Ayles",
  raceId: "semi-besta",
  classId: "berserk",
  affinityId: "magico",
  title: "Ayles — Semi-besta · Berserk · Mágico",
  status: "ready",
  tracks: [
    { id: "path-raca", label: "Ramo Semi-besta", max: 100, unlocksAwaken: "awaken" },
    { id: "path-afinidade", label: "Ramo Mágico", max: 100, unlocksAwaken: "awaken" },
    { id: "path-classe", label: "Ramo Berserk", max: 100, unlocksAwaken: "awaken" },
  ],
  nodes: [
    {
      id: "origin",
      label: "Raiz",
      description:
        "Origem de Ayles — Semi-besta, Berserk, Mágico. Daqui partem três ramos: Raça, Afinidade e Classe.",
      kind: "origin",
      cost: 0,
      requires: [],
      x: 200,
      y: 20,
    },
    {
      id: "frenesi-controlado",
      label: "Frenesi Controlado",
      description:
        "Estágio 1 do ramo Semi-besta. Passiva racial: ao ficar com 50% ou menos de HP, recebe +2 AGI até o fim do combate.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 60,
      y: 120,
      stage: 1,
    },
    {
      id: "frenesi-controlado-2",
      label: "Frenesi Controlado II",
      description:
        "Estágio 2 do ramo Semi-besta: upgrade da raça. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["frenesi-controlado"],
      x: 60,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "heranca-semi-besta",
      label: "Herança de Semi-besta",
      description:
        "Estágio 3 do ramo Semi-besta: upgrade da raça. Técnica racial derivada de Frenesi Controlado, +3 no atributo escolhido no estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["frenesi-controlado-2"],
      x: 60,
      y: 340,
      stage: 3,
      attrBonus: { attr: "chosen", value: 3 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "centelha",
      label: "Centelha",
      description: "Estágio 1 (básico) do ramo Mágico: Centelha.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 200,
      y: 120,
      stage: 1,
      progressTrack: "path-afinidade",
      progressGrant: 25,
    },
    {
      id: "distorcao",
      label: "Distorção",
      description: "Estágio 2 do ramo Mágico: Distorção — mais forte que o estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["centelha"],
      x: 200,
      y: 230,
      stage: 2,
      progressTrack: "path-afinidade",
      progressGrant: 25,
    },
    {
      id: "infect",
      label: "Infect",
      description: "Estágio 3 (auge) do ramo Mágico: Infect — o efeito mais forte da afinidade.",
      kind: "skill",
      cost: 1,
      requires: ["distorcao"],
      x: 200,
      y: 340,
      stage: 3,
      progressTrack: "path-afinidade",
      progressGrant: 50,
    },
    {
      id: "furia-crescente",
      label: "Fúria Crescente",
      description:
        "Estágio 1 do ramo Berserk. Passiva de classe: a cada 10% de HP perdido, recebe +1 ATK. Ao chegar a 50% de HP, entra em Fúria Máxima, acumulando +5 ATK. O bônus não aumenta abaixo de 50% de HP.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 340,
      y: 120,
      stage: 1,
    },
    {
      id: "furia-crescente-2",
      label: "Fúria Crescente II",
      description:
        "Estágio 2 do ramo Berserk: upgrade da classe. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["furia-crescente"],
      x: 340,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "tecnica-berserk",
      label: "Técnica de Berserk",
      description:
        "Estágio 3 do ramo Berserk: upgrade da classe. Técnica de classe derivada de Fúria Crescente, +3 ATK.",
      kind: "skill",
      cost: 1,
      requires: ["furia-crescente-2"],
      x: 340,
      y: 340,
      stage: 3,
      attrBonus: { attr: "atk", value: 3 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "quebra-espectativa",
      label: "Quebra de Espectativa",
      description:
        "Convergência dos ramos Raça, Afinidade e Classe. Ao morrer, revive com 50% da vida (uma vez por batalha).",
      kind: "convergence",
      cost: 1,
      requires: ["heranca-semi-besta", "infect", "tecnica-berserk"],
      x: 200,
      y: 450,
    },
    {
      id: "awaken",
      label: "Despertar",
      description:
        "Escolha final ao completar a progressão. Selecione uma das três evoluções especiais de Ayles.",
      kind: "awaken",
      cost: 1,
      requires: ["quebra-espectativa"],
      x: 200,
      y: 560,
      awakenOptions: [
        {
          id: "corte-aereo",
          label: "Corte Aéreo",
          description:
            "Evolução final: dano em área de ATK + ATK MGC + 1d12, alcance 6.",
        },
        {
          id: "aprimoramento-mortal",
          label: "Aprimoramento Mortal",
          description:
            "Evolução final: sacrifica 2 HP e ganha +2 ATK e +2 ATK MGC por 2 turnos.",
        },
        {
          id: "folego-guerra",
          label: "Fôlego de Guerra",
          description:
            "Evolução final: recupera 50% do HP, 5 MP e 10 EST, 1x por batalha.",
        },
      ],
    },
    {
      id: "passive-future",
      label: "Passivas",
      description: "Ramificação futura de passivas escolhidas pelo jogador. Ainda não disponível.",
      kind: "passive_future",
      cost: 1,
      requires: ["awaken"],
      x: 200,
      y: 670,
      futureOnly: true,
    },
  ],
};
