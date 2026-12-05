import { comboKey, type CharacterTree } from "./types";

/**
 * Árvore de Carrara — Semi-besta · Espadachim · Trevas.
 * Feita à mão, do zero, com três ramos — um para cada escolha:
 * - ramo Raça (3 estágios): Frenesi Controlado → atributo (+2) → Herança (+3)
 * - ramo Afinidade (3 estágios): Escuridão (básico) → Maldição → Drenagem (auge)
 * - ramo Classe (3 estágios): Espadachim Silencioso → atributo (+2) → Técnica (+3 ATK)
 * Os três ramos se encontram na convergência Defensor da Justiça
 * (passiva do kit) e terminam no Despertar com as 3 habilidades do kit.
 * O Despertar só abre quando os 3 ramos estão no máximo.
 */
export const CARRARA_TREE: CharacterTree = {
  id: comboKey("semi-besta", "espadachim", "trevas"),
  characterName: "Carrara",
  raceId: "semi-besta",
  classId: "espadachim",
  affinityId: "trevas",
  title: "Carrara — Semi-besta · Espadachim · Trevas",
  status: "ready",
  tracks: [
    { id: "path-raca", label: "Ramo Semi-besta", max: 100, unlocksAwaken: "awaken" },
    { id: "path-afinidade", label: "Ramo Trevas", max: 100, unlocksAwaken: "awaken" },
    { id: "path-classe", label: "Ramo Espadachim", max: 100, unlocksAwaken: "awaken" },
  ],
  nodes: [
    {
      id: "origin",
      label: "Raiz",
      description:
        "Origem de Carrara — Semi-besta, Espadachim, Trevas. Daqui partem três ramos: Raça, Afinidade e Classe.",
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
      id: "escuridao",
      label: "Escuridão",
      description: "Estágio 1 (básico) do ramo Trevas: Escuridão.",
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
      id: "maldicao",
      label: "Maldição",
      description: "Estágio 2 do ramo Trevas: Maldição — mais forte que o estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["escuridao"],
      x: 200,
      y: 230,
      stage: 2,
      progressTrack: "path-afinidade",
      progressGrant: 25,
    },
    {
      id: "drenagem",
      label: "Drenagem",
      description: "Estágio 3 (auge) do ramo Trevas: Drenagem — o efeito mais forte da afinidade.",
      kind: "skill",
      cost: 1,
      requires: ["maldicao"],
      x: 200,
      y: 340,
      stage: 3,
      progressTrack: "path-afinidade",
      progressGrant: 50,
    },
    {
      id: "espadachim-silencioso",
      label: "Espadachim Silencioso",
      description:
        "Estágio 1 do ramo Espadachim. Passiva de classe: cada turno em combate concede +1 ATK. Ao alcançar 5 turnos, sua espada desperta, concedendo +25% de dano físico.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 340,
      y: 120,
      stage: 1,
    },
    {
      id: "espadachim-silencioso-2",
      label: "Espadachim Silencioso II",
      description:
        "Estágio 2 do ramo Espadachim: upgrade da classe. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["espadachim-silencioso"],
      x: 340,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "tecnica-espadachim",
      label: "Técnica de Espadachim",
      description:
        "Estágio 3 do ramo Espadachim: upgrade da classe. Técnica de classe derivada de Espadachim Silencioso, +3 ATK.",
      kind: "skill",
      cost: 1,
      requires: ["espadachim-silencioso-2"],
      x: 340,
      y: 340,
      stage: 3,
      attrBonus: { attr: "atk", value: 3 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "defensor-justica",
      label: "Defensor da Justiça",
      description:
        "Convergência dos ramos Raça, Afinidade e Classe. Ao entrar em batalha, todos os aliados ganham +2 DEF por 3 turnos.",
      kind: "convergence",
      cost: 1,
      requires: ["heranca-semi-besta", "drenagem", "tecnica-espadachim"],
      x: 200,
      y: 450,
    },
    {
      id: "awaken",
      label: "Despertar",
      description:
        "Escolha final ao completar a progressão. Selecione uma das três evoluções especiais de Carrara.",
      kind: "awaken",
      cost: 1,
      requires: ["defensor-justica"],
      x: 200,
      y: 560,
      awakenOptions: [
        {
          id: "jogo-dedao",
          label: "Jogo do Dedão",
          description:
            "Evolução final: 3 ataques; cada ataque erra se o d4 cair no número do dedão.",
        },
        {
          id: "plop",
          label: "Plop",
          description:
            "Evolução final: troca de lugar com o alvo, até 3x por combate.",
        },
        {
          id: "batata-quente",
          label: "Batata Quente",
          description:
            "Evolução final: a batata passa de alvo em alvo por 9 turnos e explode com dano acumulado.",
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
