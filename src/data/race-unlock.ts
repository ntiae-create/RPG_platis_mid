import type { InventoryItem, RaceTier } from "./types";
import { RACES, RACE_BY_ID } from "./races";

/**
 * =========================================================
 * DESBLOQUEIO E MUDANÇA DE RAÇAS (desenho do Jota, 12/12/2026)
 * =========================================================
 *
 * - 25 raças em tiers. As 5 iniciais (basic) são livres na
 *   criação; as outras 20 começam bloqueadas. Pode pular tier:
 *   o tier descreve a força/funcionamento da raça, não é escada.
 * - Cada raça bloqueada pede 3 itens específicos dela. Juntou
 *   os 3, a raça desbloqueia na conta do player e o personagem
 *   pode mudar para ela, consumindo os 3 itens.
 * - Mudança de raça: nível volta para 1, status e passiva viram
 *   os da raça nova; classe, afinidade, habilidades e o resto
 *   ficam. Sem troca livre: escolheu a raça, mantém até
 *   conseguir outra mudança (outros 3 itens da raça alvo).
 * - Retorno a uma raça inicial também é mudança e pede 3 itens
 *   dela — por isso as iniciais também têm 3 itens definidos
 *   (não são de desbloqueio: elas já nascem desbloqueadas).
 * - Raça desbloqueada na conta fica disponível para criar
 *   personagem novo já com ela.
 *
 * Os nomes dos 60 itens de desbloqueio são os oficiais do Jota
 * (12/12/2026), com a primeira letra maiúscula no padrão dos
 * outros itens do jogo ("Poção menor", "Pó de prata"). Os 15
 * itens de retorno das iniciais seguem como proposta temática —
 * o Jota ainda não mandou os nomes deles.
 */

/** Rótulos dos tiers no desenho do Jota. */
export const RACE_TIER_LABEL: Record<RaceTier, string> = {
  basic: "Inicial",
  rare: "Intermediária",
  legendary: "Legendary",
  extreme: "Extreme",
  extra: "Extra",
};

/** As 5 raças iniciais, livres na criação. */
export const INITIAL_RACE_IDS: string[] = RACES.filter(
  (r) => r.tier === "basic",
).map((r) => r.id);

export function isInitialRace(raceId: string): boolean {
  return RACE_BY_ID[raceId]?.tier === "basic";
}

/**
 * Nomes dos 3 itens de cada raça.
 * As 20 bloqueadas: itens de desbloqueio/mudança, nomes oficiais
 * do Jota (12/12/2026) — vários são condições/eventos no nome
 * (afinidade, lua cheia, rituais, missão extra...), mas seguem
 * sendo itens normais no inventário, entregues pelo mestre:
 * "como são tudo itens, não tem problema" (Jota).
 * As 5 iniciais: itens de retorno, nomes ainda propostos.
 */
const RACE_ITEM_NAMES: Record<string, [string, string, string]> = {
  // Iniciais — itens de retorno (nomes propostos, aguardando o Jota)
  humano: ["Semente da Origem", "Brasão do Primeiro Lar", "Coração Comum"],
  "meio-elfo": ["Folha de Duas Linhagens", "Lágrima da Aurora", "Ponte de Prata"],
  elfo: ["Folha da Árvore Anciã", "Gota de Orvalho Eterno", "Canção Sem Fim"],
  "semi-besta": ["Presa Quebrada", "Pelagem da Primeira Caça", "Uivo Contido"],
  besta: ["Garra do Alfa", "Coração Selvagem", "Presa Ancestral"],

  // Intermediárias — nomes do Jota
  anao: ["Martelo de artesão", "Essência de anão", "Anel criado por um anão"],
  goblin: ["Orelha de goblin", "Ossos de goblin", "Olho de um rei goblin"],
  orc: ["Essência de orc", "Olho de Orc", "Coração de um orc filhote"],
  aqua: ["Águas cristalinas", "Asas de Aqua", "Afinidade água"],
  lizard: ["Escama de lizard", "Rabo de lizard", "Núcleo de um pântano"],
  "morto-vivo": ["Osso de humano", "Carne podre", "Magia de necromante"],
  demonio: ["Objeto amaldiçoado", "Ritual demoníaco", "Afinidade trevas"],
  divino: ["Objeto abençoado", "Ritual do solstício", "Afinidade luz"],
  driade: ["Núcleo de terra", "Núcleo de água", "Coração da floresta"],
  lupino: ["Sangue de besta", "Horário de 00:00", "Lua cheia"],
  oni: ['Ritual "venda de alma"', "Máscara mortífera", "Dentes de almanaque"],
  gigante: ["Coração de gigante", "Olho de gigante", "Afinidade terra"],
  quimera: [
    "Coração de leão da luz solar",
    "Pele de cobra prateada",
    "Chifre de abatake",
  ],
  homunculo: ["Cientista maluco", "Aceitar condições", "Virar cobaia"],

  // Legendary — nomes do Jota
  dragonoide: ["Coração de dragão", "Chamas do alvorecer", "Lazu"],
  umbral: ["Malignus", "Sombra interna", "Coração sombrio"],

  // Extreme — nomes do Jota
  vampiro: ["Coração de vampiro", "Sangue sagrado", "Poeira estelar"],
  fae: ["Asas de fada", "Contrato de ascensão", "Orbe da vida"],

  // Extra — nomes do Jota
  kitsune: ["Cauda de Kitsune", "Selo K", "Conclusão de Missão Extra"],
  doppelganger: ["Máscara de doppelganger", "Selo D", "Conclusão de missão Extra"],
};

/**
 * Notas de descrição de itens específicos (explicações do Jota
 * que não fazem parte do nome), por id do item.
 */
const RACE_ITEM_DESC_NOTES: Record<string, string> = {
  // "águas cristalinas (moradia dos Aqua)"
  "race-item-aqua-1": "Moradia dos Aqua.",
  // "lazu (da passiva lazuli)"
  "race-item-dragonoide-3": "Da passiva lazuli.",
};

const RARITY_BY_TIER: Record<RaceTier, InventoryItem["rarity"]> = {
  basic: "R",
  rare: "SR",
  legendary: "SSR",
  extreme: "UR",
  extra: "LR",
};

/** ID estável do item n (1–3) da raça. */
export function raceItemId(raceId: string, n: number): string {
  return `race-item-${raceId}-${n}`;
}

/** Os 3 itens da raça (desbloqueio, ou retorno nas iniciais). */
export function raceItems(raceId: string): InventoryItem[] {
  const race = RACE_BY_ID[raceId];
  const names = RACE_ITEM_NAMES[raceId];
  if (!race || !names) return [];
  const initial = race.tier === "basic";
  return names.map((name, i) => {
    const id = raceItemId(raceId, i + 1);
    const note = RACE_ITEM_DESC_NOTES[id];
    const baseDesc = initial
      ? `Item de retorno: um dos 3 itens para mudar de raça para ${race.name}.`
      : `Item de desbloqueio: um dos 3 itens para desbloquear e mudar para a raça ${race.name}.`;
    return {
      id,
      name,
      rarity: RARITY_BY_TIER[race.tier],
      category: "desbloqueio de raça",
      effect: `race-change:${raceId}`,
      desc: note ? `${note} ${baseDesc}` : baseDesc,
      price: 0,
      qty: 1,
    };
  });
}

/** Todos os itens de raça (75: 60 de desbloqueio + 15 de retorno). */
export const ALL_RACE_ITEMS: InventoryItem[] = RACES.flatMap((r) =>
  raceItems(r.id),
);

export type RaceItemProgress = {
  /** Quantos dos 3 itens distintos o inventário tem (0–3). */
  have: number;
  /** Itens que faltam. */
  missing: InventoryItem[];
  /** Tem os 3: pode desbloquear/mudar. */
  complete: boolean;
};

/** Progresso dos 3 itens da raça num inventário. */
export function raceItemProgress(
  inventory: InventoryItem[],
  raceId: string,
): RaceItemProgress {
  const items = raceItems(raceId);
  const missing = items.filter(
    (item) =>
      !inventory.some((inv) => inv.id === item.id && inv.qty >= 1),
  );
  return {
    have: items.length - missing.length,
    missing,
    complete: items.length === 3 && missing.length === 0,
  };
}

/**
 * Raça disponível para criar personagem: inicial ou desbloqueada
 * na conta do player.
 */
export function raceAvailableForCreation(
  raceId: string,
  accountUnlockedRaces: string[],
): boolean {
  return isInitialRace(raceId) || accountUnlockedRaces.includes(raceId);
}

/**
 * Raças para as quais o player pode mudar AGORA (tem os 3 itens
 * completos). Desenho do Jota (12/12/2026): o player não vê
 * lista de raças nem itens faltantes — só aparece o botão de
 * mudar quando os 3 itens já estão na mochila.
 */
export function completeRaceChanges(
  inventory: InventoryItem[],
  currentRaceId: string,
): string[] {
  return RACES.filter(
    (race) =>
      race.id !== currentRaceId &&
      raceItemProgress(inventory, race.id).complete,
  ).map((race) => race.id);
}
