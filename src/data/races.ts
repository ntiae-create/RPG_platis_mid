import type { Gender, RaceDef, Stats } from "./types";

const s = (
  hp: number,
  mp: number,
  est: number,
  san: number,
  atk: number,
  atkMgc: number,
  def: number,
  res: number,
  agi: number,
  int: number,
): Stats => ({ hp, mp, est, san, atk, atkMgc, def, res, agi, int });

/**
 * =========================================================
 * RETRATOS DAS 25 RAÇAS
 * =========================================================
 *
 * Cada raça possui:
 *
 * 1. portrait
 *    → retrato padrão/legado da raça.
 *
 * 2. portraits.masculino
 *    → retrato masculino oficial.
 *
 * 3. portraits.feminino
 *    → retrato feminino oficial.
 *
 * Os caminhos apontam para os arquivos reais em public/portraits/
 * (fonte única de retrato — passada visual 12/12/2026). Raça/gênero
 * sem arte ainda (Fae, Kitsune masculino) aponta para o caminho
 * esperado e a UI mostra silhueta de reserva, nunca card preto.
 *
 * O personagem possui seu próprio campo "gender".
 * Portanto, o sistema pode selecionar automaticamente
 * o retrato correspondente à raça + gênero escolhido.
 */

/**
 * Retorna o retrato específico do gênero escolhido.
 *
 * Esta função é a ponte entre:
 *
 * Character.gender
 *       ↓
 * RACE_BY_ID
 *       ↓
 * RaceDef.portraits
 *       ↓
 * imagem correspondente
 */
export const getRacePortrait = (
  raceId: string,
  gender: Gender,
): string => {
  const race = RACE_BY_ID[raceId];

  if (!race) {
    return "/portraits/humano.jpg";
  }

  return race.portraits[gender];
};

/**
 * Retorna o retrato padrão da raça.
 *
 * Usado quando não houver gênero disponível
 * ou quando alguma parte antiga do sistema ainda
 * precisar utilizar somente o retrato padrão.
 */
export const getDefaultRacePortrait = (
  raceId: string,
): string => {
  return RACE_BY_ID[raceId]?.portrait ?? "/portraits/humano.jpg";
};

/**
 * =========================================================
 * MECÂNICA DE DESESPERO
 * =========================================================
 *
 * Doppelganger e Kitsune possuem uma passiva bônus de Desespero.
 *
 * Quando a condição de Desespero correspondente for ativada,
 * a raça libera 170% adicionais de sua capacidade.
 *
 * "Status atual + 170%" = 270% do status atual.
 *
 * Exemplo:
 * 10 ATK → 27 ATK
 * 40 HP  → 108 HP
 *
 * O multiplicador é aplicado sobre os status atuais, portanto
 * acompanha automaticamente o crescimento do personagem,
 * incluindo níveis altos e pontos distribuídos.
 */

export const DESPERATION_BONUS_PERCENT = 170;

export const DESPERATION_MULTIPLIER =
  1 + DESPERATION_BONUS_PERCENT / 100;

/**
 * Libera 170% adicionais dos status atuais.
 *
 * Arredondamento normal para manter os atributos inteiros.
 */
export const applyDesperationStats = (stats: Stats): Stats => ({
  hp: Math.round(stats.hp * DESPERATION_MULTIPLIER),
  mp: Math.round(stats.mp * DESPERATION_MULTIPLIER),
  est: Math.round(stats.est * DESPERATION_MULTIPLIER),
  san: Math.round(stats.san * DESPERATION_MULTIPLIER),
  atk: Math.round(stats.atk * DESPERATION_MULTIPLIER),
  atkMgc: Math.round(stats.atkMgc * DESPERATION_MULTIPLIER),
  def: Math.round(stats.def * DESPERATION_MULTIPLIER),
  res: Math.round(stats.res * DESPERATION_MULTIPLIER),
  agi: Math.round(stats.agi * DESPERATION_MULTIPLIER),
  int: Math.round(stats.int * DESPERATION_MULTIPLIER),
});

export const RACES: RaceDef[] = [
  // ========================================================
  // NORMAL — 19 RAÇAS
  // ========================================================

  {
    id: "humano",
    name: "Humano",
    tier: "basic",
    portrait: "/portraits/humano.jpg",
    portraits: {
      masculino: "/portraits/humano_masculino.jpg",
      feminino: "/portraits/humano_feminino.jpg",
    },
    unlock: "start",
    passive: {
      name: "Adaptatividade",
      description:
        "Ao sofrer um efeito negativo pela primeira vez, adapta-se a ele. Na próxima aplicação do mesmo efeito, sua duração é reduzida em 1 turno.",
    },
    base: s(32, 23, 40, 100, 4, 4, 8, 8, 8, 15),
  },

  {
    id: "meio-elfo",
    name: "Meio-elfo",
    tier: "basic",
    portrait: "/portraits/meio-elfo.jpg",
    portraits: {
      masculino: "/portraits/meio-elfo.jpg",
      feminino: "/portraits/meio-elfo.jpg",
    },
    unlock: "start",
    passive: {
      name: "Atordoamento Élfico",
      description:
        "Ataques e habilidades possuem 20% de chance de causar Stun no alvo.",
    },
    base: s(30, 30, 35, 100, 5, 8, 5, 9, 8, 15),
  },

  {
    id: "elfo",
    name: "Elfo",
    tier: "basic",
    portrait: "/portraits/elfo.jpg",
    portraits: {
      masculino: "/portraits/elfo.jpg",
      feminino: "/portraits/elfo_feminino.jpg",
    },
    unlock: "start",
    passive: {
      name: "Atordoamento Ancestral",
      description:
        "Ataques e habilidades possuem 40% de chance de causar Stun no alvo.",
    },
    base: s(29, 33, 35, 100, 5, 8, 5, 9, 9, 16),
  },

  {
    id: "semi-besta",
    name: "Semi-besta",
    tier: "basic",
    portrait: "/portraits/semi-besta.jpg",
    portraits: {
      masculino: "/portraits/semi-besta.jpg",
      feminino: "/portraits/semi-besta_feminina.jpg",
    },
    unlock: "start",
    passive: {
      name: "Frenesi Controlado",
      description:
        "Ao ficar com 50% ou menos de HP, recebe +2 AGI até o fim do combate.",
    },
    base: s(37, 18, 45, 90, 9, 3, 7, 6, 12, 13),
  },

  {
    id: "besta",
    name: "Besta",
    tier: "basic",
    portrait: "/portraits/besta_masculina.jpg",
    portraits: {
      masculino: "/portraits/besta_masculina.jpg",
      feminino: "/portraits/besta_feminina.jpg",
    },
    unlock: "start",
    passive: {
      name: "Frenesi",
      description:
        "Ao ficar com 50% ou menos de HP, recebe +3 ATK até o fim do combate.",
    },
    base: s(42, 16, 50, 80, 12, 2, 8, 6, 10, 8),
  },

  {
    id: "lizard",
    name: "Lizard",
    tier: "rare",
    portrait: "/portraits/lizard_masculino.jpg",
    portraits: {
      masculino: "/portraits/lizard_masculino.jpg",
      feminino: "/portraits/lizard_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Escamas de Aço",
      description:
        "Recebe 10% menos dano físico.",
    },
    base: s(40, 20, 42, 90, 9, 5, 12, 10, 8, 10),
  },

  {
    id: "aqua",
    name: "Aqua",
    tier: "rare",
    portrait: "/portraits/aqua_masculino.jpg",
    portraits: {
      masculino: "/portraits/aqua_masculino.jpg",
      feminino: "/portraits/aqua_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Selos do Além",
      description:
        "Ataques possuem 20% de chance de aplicar um Selo do Além, reduzindo em 10% a recuperação de HP do alvo durante 2 turnos.",
    },
    base: s(28, 36, 32, 100, 5, 9, 6, 13, 9, 19),
  },

  {
    id: "morto-vivo",
    name: "Morto-vivo",
    tier: "rare",
    portrait: "/portraits/morto-vivo_masculino.jpg",
    portraits: {
      masculino: "/portraits/morto-vivo_masculino.jpg",
      feminino: "/portraits/morto-vivo_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Criação Indesejada",
      description:
        "Ao receber dano que o levaria a 0 HP, possui 20% de chance de permanecer com 1 HP.",
    },
    base: s(38, 22, 30, 60, 6, 6, 8, 8, 5, 12),
  },

  {
    id: "demonio",
    name: "Demônio",
    tier: "rare",
    portrait: "/portraits/demonio_masculino.jpg",
    portraits: {
      masculino: "/portraits/demonio_masculino.jpg",
      feminino: "/portraits/demonio_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Injustiça Benigna",
      description:
        "Possui 20% de chance de ignorar completamente um efeito negativo recebido.",
    },
    base: s(40, 30, 40, 120, 13, 8, 8, 10, 9, 22),
  },

  {
    id: "divino",
    name: "Divino",
    tier: "rare",
    portrait: "/portraits/divino_masculino.jpg",
    portraits: {
      masculino: "/portraits/divino_masculino.jpg",
      feminino: "/portraits/divino_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Justiça Maldita",
      description:
        "Possui 20% de chance de refletir um efeito negativo recebido de volta ao inimigo que o aplicou.",
    },
    base: s(30, 40, 40, 120, 8, 13, 8, 10, 9, 22),
  },

  {
    id: "driade",
    name: "Dríade",
    tier: "rare",
    portrait: "/portraits/driade_masculino.jpg",
    portraits: {
      masculino: "/portraits/driade_masculino.jpg",
      feminino: "/portraits/driade_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Floresta da Vida",
      description:
        "Enquanto estiver em terreno natural, recupera 2% do HP máximo por turno.",
    },
    base: s(30, 45, 38, 160, 4, 11, 7, 9, 9, 17),
  },

  {
    id: "lupino",
    name: "Lupino",
    tier: "rare",
    portrait: "/portraits/lupino_maaculino.jpg",
    portraits: {
      masculino: "/portraits/lupino_maaculino.jpg",
      feminino: "/portraits/lupino_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Instinto de Matilha",
      description:
        "Quando houver pelo menos 1 aliado próximo, recebe +2 AGI.",
    },
    base: s(40, 25, 45, 130, 13, 6, 8, 8, 13, 15),
  },

  {
    id: "anao",
    name: "Anão",
    tier: "rare",
    portrait: "/portraits/anao_masculino.jpg",
    portraits: {
      masculino: "/portraits/anao_masculino.jpg",
      feminino: "/portraits/anao_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Constituição Anã",
      description:
        "Ao receber um ataque que reduziria seu HP para 50% ou menos, recebe +2 DEF até o fim do combate.",
    },
    base: s(40, 16, 38, 95, 7, 3, 15, 12, 4, 20),
  },

  {
    id: "orc",
    name: "Orc",
    tier: "rare",
    portrait: "/portraits/orc_masculino.jpg",
    portraits: {
      masculino: "/portraits/orc_masculino.jpg",
      feminino: "/portraits/orc_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Fúria Orc",
      description:
        "FERA COVARDE — Ao entrar na batalha, todo personagem com nível inferior ou igual ao do Orc perde -1 de todos os atributos.",
    },
    base: s(44, 14, 46, 75, 10, 2, 10, 8, 6, 6),
  },

  {
    id: "goblin",
    name: "Goblin",
    tier: "rare",
    portrait: "/portraits/goblin_masculino.jpg",
    portraits: {
      masculino: "/portraits/goblin_masculino.jpg",
      feminino: "/portraits/goblin_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Oportunista",
      description:
        "Ao atacar um inimigo com 50% ou menos de HP, causa +20% de dano.",
    },
    base: s(26, 20, 40, 80, 6, 4, 4, 5, 9, 16),
  },

  {
    id: "oni",
    name: "Oni",
    tier: "rare",
    portrait: "/portraits/oni_masculino.jpg",
    portraits: {
      masculino: "/portraits/oni_masculino.jpg",
      feminino: "/portraits/oni_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Presença Demoníaca",
      description:
        "Inimigos próximos ao Oni sofrem -2 DEF enquanto ele estiver em combate.",
    },
    base: s(45, 20, 50, 110, 14, 5, 10, 8, 12, 14),
  },

  {
    id: "gigante",
    name: "Gigante",
    tier: "rare",
    portrait: "/portraits/gigante_masculino.jpg",
    portraits: {
      masculino: "/portraits/gigante_masculino.jpg",
      feminino: "/portraits/gigante_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Força Colossal",
      description:
        "Ataques básicos possuem 20% de chance de causar Stun.",
    },
    base: s(50, 25, 55, 110, 15, 5, 17, 17, 4, 10),
  },

  {
    id: "quimera",
    name: "Quimera",
    tier: "rare",
    portrait: "/portraits/quimera_masculino.jpg",
    portraits: {
      masculino: "/portraits/quimera_masculino.jpg",
      feminino: "/portraits/quimera_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Mutação",
      description:
        "No início da batalha, recebe +2 em um atributo aleatório.",
    },
    base: s(40, 30, 45, 80, 10, 10, 10, 10, 10, 10),
  },

  {
    id: "homunculo",
    name: "Homúnculo",
    tier: "rare",
    portrait: "/portraits/homunculo_feminino.jpg",
    portraits: {
      masculino: "/portraits/homúnculo_masculino.jpg",
      feminino: "/portraits/homunculo_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Corpo Artificial",
      description:
        "Ao ser derrotado, o Homúnculo não morre nem concede XP. Fica em Stun. Ao ser tocado por qualquer personagem, é reativado e retorna ao combate.",
    },
    base: s(30, 30, 60, 200, 5, 8, 8, 8, 6, 16),
  },

  // ========================================================
  // LEGENDARY — 2 RAÇAS
  // ========================================================

  {
    id: "dragonoide",
    name: "Dragonoide",
    tier: "legendary",
    portrait: "/portraits/dragonoide.jpg",
    portraits: {
      masculino: "/portraits/dragonoide.jpg",
      feminino: "/portraits/dragonoide_feminina.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Lazuli",
      description:
        "Sempre que acertar um inimigo, aplica 1 Marca Dracônica nesse alvo, até o máximo de 5 marcas. Ao atingir 5 marcas no mesmo alvo, todas são consumidas e o Dragonoide ativa o Efeito da Morte, causando dano adicional igual à soma do dano final de todos os ataques que geraram essas marcas, incluindo críticos e modificadores. Em seguida, ativa a Fúria do Dragão: recebe +2 em todos os atributos até o fim da batalha e ganha afinidade Fogo temporariamente. Se já possuir outra afinidade, mantém ambas ao mesmo tempo.",
    },
    base: s(75, 54, 72, 194, 21, 16, 20, 17, 18, 30),
  },

  {
    id: "umbral",
    name: "Umbral",
    tier: "legendary",
    portrait: "/portraits/umbral_masculino.jpg",
    portraits: {
      masculino: "/portraits/umbral_masculino.jpg",
      feminino: "/portraits/umbral_feminina.jpg",
    },
    unlock: "mission",
    extraPassives: [
      {
        name: "Corpo Umbral",
        description:
          "Ao entrar em uma área escura, a Umbral fica invisível por 1 turno.",
      },
      {
        name: "Forma da Marca do Vazio",
        description:
          "Ao chegar a 50% ou menos de HP, assume sua forma de sombra por 2 turnos, ficando incapaz de ser atacada.",
      },
    ],
    passive: {
      name: "Marca do Vazio",
      description:
        "Seus ataques aplicam 1 Marca Umbral no alvo. Ao atingir 3 Marcas, elas são consumidas e o alvo fica Cego por 1 turno.",
    },
    base: s(66, 80, 69, 210, 17, 21, 15, 16, 20, 32),
  },

  // ========================================================
  // EXTREME — 2 RAÇAS
  // ========================================================

  {
    id: "vampiro",
    name: "Vampiro",
    tier: "extreme",
    portrait: "/portraits/vampiro_masculino.jpg",
    portraits: {
      masculino: "/portraits/vampiro_masculino.jpg",
      feminino: "/portraits/vampiro_feminino.jpg",
    },
    unlock: "mission",
    passive: {
      name: "Blood Hugh",
      description:
        "O Vampiro possui 3 Blood para acumular. Cada uma de suas 3 habilidades base possui um efeito Blood, concedendo 1 Blood ao ser utilizada. Ao alcançar 3 Blood, atinge seu estado máximo de regeneração, mantendo o Roubo de Vida máximo pelo restante da partida. Enquanto estiver nesse estado, ataques básicos que causarem Sangramento recuperam 50% do dano causado em HP.",
    },
    base: s(72, 71, 66, 205, 19, 19, 15, 17, 19, 42),
  },

  {
    id: "fae",
    name: "Fae",
    tier: "extreme",
    portrait: "/portraits/fae_masculino.jpg",
    portraits: {
      masculino: "/portraits/fae_masculino.jpg",
      feminino: "/portraits/fae_feminino.jpg",
    },
    unlock: "mission",
    extraPassives: [
      {
        name: "Sorte Feérica",
        description:
          "Possui 20% de chance de transformar um efeito negativo recebido em um efeito positivo equivalente.",
      },
      {
        name: "Travessura",
        description:
          "Ao sofrer dano, possui 20% de chance de evitar completamente o ataque.",
      },
    ],
    passive: {
      name: "Frenesi Maluco",
      description:
        "Ao entrar na batalha, entra imediatamente em Frenesi, mas mantém controle total de suas ações. Recebe +2 AGI e +2 ATK.",
    },
    base: s(60, 89, 80, 203, 17, 17, 15, 19, 21, 43),
  },

  // ========================================================
  // EXTRA — 2 RAÇAS
  // ========================================================

  {
    id: "doppelganger",
    name: "Doppelganger",
    tier: "extra",
    portrait: "/portraits/doppelganger_masculino.jpg",
    portraits: {
      masculino: "/portraits/doppelganger_masculino.jpg",
      feminino: "/portraits/doppelganger_feminino.jpg",
    },
    unlock: "master",

    passive: {
      name: "Assimilação",
      description:
        "Recebe 1 Stack de Assimilação por turno. Ao alcançar 5 Stacks, pode assimilar, uma vez por batalha, um personagem, jogador ou monstro válido. Pode assimilar seres de até 10 níveis acima de seu próprio nível. Durante a assimilação, assume os valores atuais, classe, habilidades e passivas do ser assimilado. A transformação termina quando HP, MP ou EST chega a 0, retornando à forma original com os atributos e recursos que possuía no momento da transformação. Não pode assimilar equipamentos ou inventário. Bosses especiais podem ser imunes.",
    },

    extraPassives: [
      {
        name: "Maldito Espelho",
        description:
          "Ao assimilar alguém, o Doppelganger segue a mesma linha de combate do ser assimilado, imitando seus golpes e ações. Enquanto reproduz uma ação, não recebe o dano correspondente, mas pode reproduzi-la contra o alvo. Ao atingir 20% do HP máximo original do Doppelganger, ativa o Efeito da Morte.",
      },
      {
        name: "Liberação de Desespero",
        description:
          "Quando a condição de desespero é ativada, libera 170% adicionais de sua capacidade. Todos os status atuais passam a 270% do valor original enquanto o estado permanecer ativo.",
      },
      {
        name: "Alma Ronin",
        description:
          "Quando o Doppelganger estiver utilizando a classe Ronin, manifesta um espírito Ronin que luta ao seu lado. O espírito reproduz os ataques do Doppelganger, permitindo ataques simultâneos e aumentando o dano causado para 2x. A combinação também mantém a capacidade defensiva proporcionada pelo Maldito Espelho.",
      },
    ],

    base: s(110, 110, 110, 250, 25, 20, 21, 21, 22, 50),
  },

  {
    id: "kitsune",
    name: "Kitsune",
    tier: "extra",
    portrait: "/portraits/kitsune_feminina.jpg",
    portraits: {
      masculino: "/portraits/kitsune_masculino.jpg",
      feminino: "/portraits/kitsune_feminina.jpg",
    },
    unlock: "master",

    passive: {
      name: "Mestre Ilusionista, Cartas do Além",
      description:
        "Stack de Ilusão: recebe 1 Stack de Ilusão por turno de ataques. Ao alcançar 3 Stacks, cria uma Ilusão e reinicia os Stacks. Ilusão: enquanto a Ilusão estiver ativa, a Kitsune não pode ser atacada. Quando a Ilusão for atacada, ela desaparece e a Kitsune começa a acumular Stacks do Além. Stack do Além: recebe 1 Stack do Além por turno de ataques. Ao alcançar 3 Stacks, torna-se imune aos próximos 2 ataques e os Stacks são reiniciados.",
    },

    extraPassives: [
      {
        name: "Encontre o Joker",
        description:
          "Se a Kitsune pertencer à classe Bufão, os Clones também acumulam Stacks de Ilusão e Stacks do Além. 0 clones: 1 Kitsune; 1 clone: 2 unidades; 2 clones: 3 unidades; 3 clones: 4 unidades. Cada unidade pode gerar suas próprias ilusões e efeitos de Stack do Além.",
      },
      {
        name: "Liberação de Desespero",
        description:
          "Quando seus companheiros entram em estado crítico, libera 170% adicionais de sua capacidade. Todos os status atuais passam a 270% do valor original enquanto o estado permanecer ativo.",
      },
      {
        name: "Raposa do Caos, Caudas Vingativas",
        description:
          "A cada ataque recebido, a Kitsune manifesta 1 Cauda e acumula o dano sofrido. Ao manifestar a 9ª Cauda, libera todo o dano acumulado em 9 ataques, distribuídos entre os inimigos presentes. Se houver menos de 9 inimigos, os ataques restantes são distribuídos novamente entre os inimigos disponíveis. Após a liberação, as 9 Caudas desaparecem e o dano acumulado é zerado.",
      },
    ],

    base: s(110, 110, 110, 250, 20, 25, 21, 20, 23, 50),
  },
];

/**
 * =========================================================
 * ACESSO RÁPIDO
 * =========================================================
 */

export const RACE_BY_ID = Object.fromEntries(
  RACES.map((r) => [r.id, r]),
) as Record<string, RaceDef>;

export const BASIC_RACE_IDS = RACES
  .filter((r) => r.tier === "basic")
  .map((r) => r.id);

export const TIER_LABEL: Record<RaceDef["tier"], string> = {
  basic: "Basic",
  rare: "Rare",
  legendary: "Legendary",
  extreme: "Extreme",
  extra: "Extra",
};
