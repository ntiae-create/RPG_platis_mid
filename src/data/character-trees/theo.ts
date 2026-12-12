import { comboKey, type CharacterTree } from "./types";

/**
 * Árvore de Theo mnesia — Humano · Mestre de Marionetes · Físico.
 * Feita à mão, do zero, com três ramos — um para cada escolha:
 * - ramo Raça (3 estágios): Adaptatividade → atributo (+2) → Herança (+3)
 * - ramo Afinidade (3 estágios): Impacto (básico) → Esmagamento → Stun (auge)
 * - ramo Classe (3 estágios): Fios do Destino → atributo (+2) → Técnica (+3 INT)
 * Os três ramos se encontram na convergência Fio da vida
 * (passiva do kit) e terminam no Despertar com as 3 habilidades do kit.
 * O Despertar só abre quando os 3 ramos estão no máximo.
 */
export const THEO_TREE: CharacterTree = {
  id: comboKey("humano", "mestre-de-marionetes", "fisico"),
  characterName: "Theo mnesia",
  raceId: "humano",
  classId: "mestre-de-marionetes",
  affinityId: "fisico",
  title: "Theo mnesia — Humano · Mestre de Marionetes · Físico",
  status: "ready",
  tracks: [
    { id: "path-raca", label: "Ramo Humano", max: 100, unlocksAwaken: "awaken" },
    { id: "path-afinidade", label: "Ramo Físico", max: 100, unlocksAwaken: "awaken" },
    { id: "path-classe", label: "Ramo Mestre de Marionetes", max: 100, unlocksAwaken: "awaken" },
  ],
  nodes: [
    {
      id: "origin",
      label: "Raiz",
      description:
        "Origem de Theo mnesia — Humano, Mestre de Marionetes, Físico. Daqui partem três ramos: Raça, Afinidade e Classe.",
      kind: "origin",
      cost: 0,
      requires: [],
      x: 200,
      y: 20,
    },
    {
      id: "adaptatividade",
      label: "Adaptatividade",
      description:
        "Estágio 1 do ramo Humano. Passiva racial: ao sofrer um efeito negativo pela primeira vez, adapta-se a ele. Na próxima aplicação do mesmo efeito, sua duração é reduzida em 1 turno.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 60,
      y: 120,
      stage: 1,
    },
    {
      id: "adaptatividade-2",
      label: "Adaptatividade II",
      description:
        "Estágio 2 do ramo Humano: upgrade da raça. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["adaptatividade"],
      x: 60,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "heranca-humano",
      label: "Herança de Humano",
      description:
        "Estágio 3 do ramo Humano: upgrade da raça. Técnica racial derivada de Adaptatividade, +3 no atributo escolhido no estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["adaptatividade-2"],
      x: 60,
      y: 340,
      stage: 3,
      attrBonus: { attr: "chosen", value: 3 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "impacto",
      label: "Impacto",
      description: "Estágio 1 (básico) do ramo Físico: Impacto.",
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
      id: "esmagamento",
      label: "Esmagamento",
      description: "Estágio 2 do ramo Físico: Esmagamento — mais forte que o estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["impacto"],
      x: 200,
      y: 230,
      stage: 2,
      progressTrack: "path-afinidade",
      progressGrant: 25,
    },
    {
      id: "stun",
      label: "Stun",
      description: "Estágio 3 (auge) do ramo Físico: Stun — o efeito mais forte da afinidade.",
      kind: "skill",
      cost: 1,
      requires: ["esmagamento"],
      x: 200,
      y: 340,
      stage: 3,
      progressTrack: "path-afinidade",
      progressGrant: 50,
    },
    {
      id: "fios-destino",
      label: "Fios do Destino",
      description:
        "Estágio 1 do ramo Mestre de Marionetes. Passiva de classe: a Marionete é sua principal arma e tem HP próprio por rank (o mestre decide o rank; HP base = % do HP máximo do Mestre, arredondado pra cima). O dano sofrido pelo Mestre divide: ¾ nele e ¼ na Marionete.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 340,
      y: 120,
      stage: 1,
    },
    {
      id: "fios-destino-2",
      label: "Fios do Destino II",
      description:
        "Estágio 2 do ramo Mestre de Marionetes: upgrade da classe. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["fios-destino"],
      x: 340,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "tecnica-mestre-marionetes",
      label: "Técnica de Mestre de Marionetes",
      description:
        "Estágio 3 do ramo Mestre de Marionetes: upgrade da classe. Técnica de classe derivada de Fios do Destino, +3 INT.",
      kind: "skill",
      cost: 1,
      requires: ["fios-destino-2"],
      x: 340,
      y: 340,
      stage: 3,
      attrBonus: { attr: "int", value: 3 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "fio-da-vida",
      label: "Fio da vida",
      description:
        "Convergência dos ramos Raça, Afinidade e Classe. Theo percebe quando o inimigo está com pouca vida.",
      kind: "convergence",
      cost: 1,
      requires: ["heranca-humano", "stun", "tecnica-mestre-marionetes"],
      x: 200,
      y: 450,
    },
    {
      id: "awaken",
      label: "Despertar",
      description:
        "Escolha final ao completar a progressão. Selecione uma das três evoluções especiais de Theo mnesia.",
      kind: "awaken",
      cost: 1,
      requires: ["fio-da-vida"],
      x: 200,
      y: 560,
      awakenOptions: [
        {
          id: "dama-de-ferro",
          label: "Dama de ferro",
          description:
            "Evolução final: prende o inimigo numa dama de ferro por 3 turnos, infligindo dano mágico.",
        },
        {
          id: "carrossel",
          label: "Carrossel",
          description:
            "Evolução final: cria 12 marionetes — 11 clones e 1 verdadeira; o oponente escolhe uma.",
        },
        {
          id: "orcus",
          label: "Orcus",
          description:
            "Evolução final: troca os fios da marionete por um alvo com pouca vida e o controla.",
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
