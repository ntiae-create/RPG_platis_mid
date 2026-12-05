import { comboKey, type CharacterTree } from "./types";

/**
 * Árvore de Randel — Elfo · Clérigo · Luz.
 * Feita à mão, do zero, com três ramos — um para cada escolha:
 * - ramo Raça (3 estágios): Atordoamento Ancestral → atributo (+2) → Herança (+3)
 * - ramo Afinidade (3 estágios): Clarão (básico) → Purificação → Proteção (auge)
 * - ramo Classe (3 estágios): Bênção Sagrada → atributo (+2) → Técnica (+3 RES)
 * Os três ramos se encontram na convergência Ligação Clerial
 * (passiva do kit) e terminam no Despertar com as 3 habilidades do kit.
 * O Despertar só abre quando os 3 ramos estão no máximo.
 */
export const RANDEL_TREE: CharacterTree = {
  id: comboKey("elfo", "clerigo", "luz"),
  characterName: "Randel",
  raceId: "elfo",
  classId: "clerigo",
  affinityId: "luz",
  title: "Randel — Elfo · Clérigo · Luz",
  status: "ready",
  tracks: [
    { id: "path-raca", label: "Ramo Elfo", max: 100, unlocksAwaken: "awaken" },
    { id: "path-afinidade", label: "Ramo Luz", max: 100, unlocksAwaken: "awaken" },
    { id: "path-classe", label: "Ramo Clérigo", max: 100, unlocksAwaken: "awaken" },
  ],
  nodes: [
    {
      id: "origin",
      label: "Raiz",
      description:
        "Origem de Randel — Elfo, Clérigo, Luz. Daqui partem três ramos: Raça, Afinidade e Classe.",
      kind: "origin",
      cost: 0,
      requires: [],
      x: 200,
      y: 20,
    },
    {
      id: "atordoamento-ancestral",
      label: "Atordoamento Ancestral",
      description:
        "Estágio 1 do ramo Elfo. Passiva racial: ataques e habilidades possuem 40% de chance de causar Stun no alvo.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 60,
      y: 120,
      stage: 1,
    },
    {
      id: "atordoamento-ancestral-2",
      label: "Atordoamento Ancestral II",
      description:
        "Estágio 2 do ramo Elfo: upgrade da raça. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["atordoamento-ancestral"],
      x: 60,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "heranca-elfo",
      label: "Herança de Elfo",
      description:
        "Estágio 3 do ramo Elfo: upgrade da raça. Técnica racial derivada de Atordoamento Ancestral, +3 no atributo escolhido no estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["atordoamento-ancestral-2"],
      x: 60,
      y: 340,
      stage: 3,
      attrBonus: { attr: "chosen", value: 3 },
      progressTrack: "path-raca",
      progressGrant: 50,
    },
    {
      id: "clarao",
      label: "Clarão",
      description: "Estágio 1 (básico) do ramo Luz: Clarão.",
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
      id: "purificacao",
      label: "Purificação",
      description: "Estágio 2 do ramo Luz: Purificação — mais forte que o estágio anterior.",
      kind: "skill",
      cost: 1,
      requires: ["clarao"],
      x: 200,
      y: 230,
      stage: 2,
      progressTrack: "path-afinidade",
      progressGrant: 25,
    },
    {
      id: "protecao",
      label: "Proteção",
      description: "Estágio 3 (auge) do ramo Luz: Proteção — o efeito mais forte da afinidade.",
      kind: "skill",
      cost: 1,
      requires: ["purificacao"],
      x: 200,
      y: 340,
      stage: 3,
      progressTrack: "path-afinidade",
      progressGrant: 50,
    },
    {
      id: "bencao-sagrada",
      label: "Bênção Sagrada",
      description:
        "Estágio 1 do ramo Clérigo. Passiva de classe: uma habilidade de cura ou suporte concede 1 stack por 2 turnos. Cada stack concede +1 DEF e +1 RES. Ao alcançar 3 stacks, consome todos e cura 10% do HP máximo.",
      kind: "skill",
      cost: 1,
      requires: ["origin"],
      x: 340,
      y: 120,
      stage: 1,
    },
    {
      id: "bencao-sagrada-2",
      label: "Bênção Sagrada II",
      description:
        "Estágio 2 do ramo Clérigo: upgrade da classe. Escolha o atributo e ganhe +2 nele.",
      kind: "attr",
      cost: 1,
      requires: ["bencao-sagrada"],
      x: 340,
      y: 230,
      stage: 2,
      attrChoice: true,
      attrBonus: { attr: "chosen", value: 2 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "tecnica-clerigo",
      label: "Técnica de Clérigo",
      description:
        "Estágio 3 do ramo Clérigo: upgrade da classe. Técnica de classe derivada de Bênção Sagrada, +3 RES.",
      kind: "skill",
      cost: 1,
      requires: ["bencao-sagrada-2"],
      x: 340,
      y: 340,
      stage: 3,
      attrBonus: { attr: "res", value: 3 },
      progressTrack: "path-classe",
      progressGrant: 50,
    },
    {
      id: "ligacao-clerial",
      label: "Ligação Clerial",
      description:
        "Convergência dos ramos Raça, Afinidade e Classe. 3 usos por batalha: a cura ganha +1 no 1º uso, +2 no 2º e +3 no 3º.",
      kind: "convergence",
      cost: 1,
      requires: ["heranca-elfo", "protecao", "tecnica-clerigo"],
      x: 200,
      y: 450,
    },
    {
      id: "awaken",
      label: "Despertar",
      description:
        "Escolha final ao completar a progressão. Selecione uma das três evoluções especiais de Randel.",
      kind: "awaken",
      cost: 1,
      requires: ["ligacao-clerial"],
      x: 200,
      y: 560,
      awakenOptions: [
        {
          id: "bencao",
          label: "Benção",
          description:
            "Evolução final: remove todos os debuffs dos aliados e deixa todo mundo imune por 2 rodadas.",
        },
        {
          id: "agua-benta",
          label: "Água Benta",
          description:
            "Evolução final: cura 8 de vida e dá +1 no maior atributo do aliado por 2 turnos.",
        },
        {
          id: "determinacao",
          label: "Determinação",
          description:
            "Evolução final: escudo de luz que absorve dano e devolve a cura de acordo com o dano levado.",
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
