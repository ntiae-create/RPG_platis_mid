/**
 * Testes dos Bosses mundiais: gatilho de proximidade 20x20, área
 * de perigo e fim da Boss fight (12/12/2026).
 *
 * Relato do Jota: os Bosses mundiais não entram em combate. Desenho
 * dele: ao chegar numa área de proximidade de um Boss mundial,
 * entra na Boss fight com ele. A área começou 40x40 e o Jota
 * reduziu para 20x20 no mesmo dia ("40x40 é muita coisa"), com a
 * área pintada de vermelho translúcido no mapa (área de perigo) —
 * gatilho e desenho usam a mesma constante/limites da loja
 * (WORLD_BOSS_DANGER_RADIUS / worldBossDangerBounds).
 *
 * Diagnóstico: o gatilho já existia em moveSelf (±20 casas do Boss,
 * só na entrada da área, fora de combate), mas exigia
 * entity.layer === layer atual — as entidades de Boss nascem com
 * layer 0 e o movimento só acontece com continente aberto (layer
 * 1, ou 2/3 no zoom), então a condição nunca era verdadeira. A
 * renderização ignora a layer para Boss (o jogador via o token,
 * mas nada acontecia ao se aproximar).
 *
 * Além do gatilho, a Boss fight não tinha saída: vitória/derrota
 * não encerravam o combate e endCombat era bloqueado no modo
 * world-boss. Correção mínima: vitória (Boss a 0 HP), derrota
 * (todos os players a 0 HP) e encerramento manual do mestre
 * fecham a luta.
 *
 * Roda com `node --experimental-strip-types --test`, mesmo padrão
 * dos outros testes da loja.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  usePlatis,
  WORLD_BOSS_DANGER_RADIUS,
  worldBossDangerBounds,
  insideWorldBossDangerArea,
} from "./store.ts";
import { createCharacter, finalStats } from "./stats.ts";

const dice = [0.5, 0.51, 0.52, 0.53, 0.54];
let di = 0;
let queue: number[] | null = null;
Math.random = () => {
  if (queue && queue.length) return queue.shift()!;
  return dice[di++ % dice.length];
};

const api = () => usePlatis.getState();

function fresh(): void {
  di = 0;
  queue = null;
  api().resetAll();
  api().setRole("mestre");
}

function addChar(name: string): string {
  const ch = createCharacter({
    name, gender: "masculino", raceId: "humano", classId: "guerreiro", affinityId: "luz",
  });
  api().addCharacter({
    ...ch,
    allocated: { ...ch.allocated, agi: 50, atk: 20, hp: 300 },
    skills: [],
  });
  const t = api().characters[ch.id];
  api().patchCharacter(ch.id, { current: { ...t.current, hp: finalStats(t).hp } });
  return ch.id;
}

function bossEntity(bossId = "fenrir") {
  const entity = api().entities.find((e) => e.id === `boss-${bossId}`);
  assert.ok(entity, `entidade do Boss ${bossId} deveria existir`);
  return entity;
}

/** Coloca o personagem numa casa do continente do Boss e abre o continente. */
function place(id: string, x: number, y: number, layer = 1): void {
  const boss = bossEntity();
  api().openContinent(boss.continentId);
  if (layer !== 1) usePlatis.setState({ layer });
  api().patchCharacter(id, {
    position: { continentId: boss.continentId, layer, x, y },
  });
  usePlatis.setState({ selfId: id });
}

function inBossFight(): boolean {
  const s = api();
  return s.combatActive && s.combatMode === "world-boss" && Boolean(s.worldBossCombat);
}

test("entrar na área 20x20 do Boss dispara a Boss fight", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  // 11 casas a oeste: fora da área. Um passo para leste entra na
  // borda da área (10 casas do Boss).
  place(id, boss.x - 11, boss.y);
  assert.equal(inBossFight(), false);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true, "deveria ter entrado na Boss fight");
  assert.equal(api().worldBossCombat?.bossId, "fenrir");
  assert.equal(api().worldBossId, "fenrir");
  // A party inteira (slots vivos) entra na luta, mais o Boss.
  assert.ok(api().combatParticipants.includes(id));
  assert.ok(api().combatParticipants.includes("world-boss"));
});

test("fora da área 20x20 não dispara (11 casas: dentro do 40x40 antigo)", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  place(id, boss.x - 13, boss.y);
  api().moveSelf(1, 0); // boss.x - 12
  assert.equal(inBossFight(), false);
  api().moveSelf(1, 0); // boss.x - 11, ainda fora
  assert.equal(inBossFight(), false);
  assert.equal(api().combatActive, false);
});

test("não re-dispara em loop dentro da área; sair e reentrar dispara de novo", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  place(id, boss.x - 11, boss.y);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);

  // Mestre encerra a luta com o player ainda dentro da área:
  // andar lá dentro não re-dispara.
  api().endCombat();
  assert.equal(api().combatActive, false);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), false, "dentro da área não re-dispara");

  // Teleporte para fora não dispara; reentrar andando dispara.
  place(id, boss.x - 11, boss.y);
  assert.equal(inBossFight(), false);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true, "reentrar na área dispara de novo");
});

test("Boss de save antigo (layer 0) e zoom (layer 2) também disparam", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  // Save antigo: entidade do Boss gravada com layer 0.
  usePlatis.setState({
    entities: api().entities.map((e) =>
      e.kind === "boss" ? { ...e, layer: 0 } : e,
    ),
  });
  place(id, boss.x - 11, boss.y, 2);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);
});

test("jogador (não só o mestre) entrando na área dispara a Boss fight", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  api().setRole("jogador");
  place(id, boss.x - 11, boss.y);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);
});

test("save sem entidades de Boss ganha os Bosses ao adicionar personagem", () => {
  fresh();
  // Save antigo: entities já tinha conteúdo, mas nenhum Boss.
  usePlatis.setState({
    entities: [{
      id: "npc-velho", kind: "monster", name: "Slime",
      continentId: "jarnvidr", layer: 1, x: 10, y: 10,
    } as never],
  });
  addChar("Explorador");
  assert.ok(api().entities.some((e) => e.id === "boss-fenrir"));
  assert.ok(api().entities.filter((e) => e.kind === "boss").length >= 12);
});

test("vitória: Boss a 0 HP encerra a Boss fight", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  place(id, boss.x - 11, boss.y);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);

  const combat = api().worldBossCombat!;
  usePlatis.setState({
    worldBossCombat: { ...combat, current: { ...combat.current, hp: 1 } },
  });
  // D20 atacante 20, defensor 2, dano máximo: acerta e mata.
  queue = [0.95, 0.05, 0.99];
  api().worldBossAttack(id);
  assert.equal(api().combatActive, false, "vitória deveria encerrar o combate");
  assert.equal(api().combatMode, "normal");
  assert.equal(api().worldBossCombat, null);
});

test("derrota: todos os players a 0 HP encerra a Boss fight", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  place(id, boss.x - 11, boss.y);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);

  const ch = api().characters[id];
  api().patchCharacter(id, { current: { ...ch.current, hp: 0 } });
  api().nextWorldBossTurn();
  assert.equal(api().combatActive, false, "derrota deveria encerrar o combate");
  assert.equal(api().combatMode, "normal");
  assert.equal(api().worldBossCombat, null);
});

test("mestre encerra a Boss fight manualmente (endCombat)", () => {
  fresh();
  const id = addChar("Explorador");
  const boss = bossEntity();
  place(id, boss.x - 11, boss.y);
  api().moveSelf(1, 0);
  assert.equal(inBossFight(), true);

  api().endCombat();
  assert.equal(api().combatActive, false);
  assert.equal(api().combatMode, "normal");
  assert.equal(api().worldBossCombat, null);
  assert.deepEqual(api().combatParticipants, []);
});

test("limites da área de perigo: 20x20, borda dentro, desenho = gatilho", () => {
  // A mesma constante/limites alimentam o gatilho (moveSelf) e o
  // retângulo vermelho do mapa (continent-grid).
  assert.equal(WORLD_BOSS_DANGER_RADIUS, 10);
  const b = worldBossDangerBounds(500, 700);
  assert.deepEqual(b, { minX: 490, maxX: 510, minY: 690, maxY: 710 });
  // Borda (10 casas) conta como dentro, nos quatro lados e cantos.
  assert.equal(insideWorldBossDangerArea(500, 700, 490, 700), true);
  assert.equal(insideWorldBossDangerArea(500, 700, 510, 710), true);
  // 11 casas: fora — era dentro na área antiga de 40x40.
  assert.equal(insideWorldBossDangerArea(500, 700, 489, 700), false);
  assert.equal(insideWorldBossDangerArea(500, 700, 500, 711), false);
});
