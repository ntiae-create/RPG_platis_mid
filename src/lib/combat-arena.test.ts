import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ARENA_COLS,
  ARENA_MAP_AREAS,
  ARENA_ROWS,
  ARENA_TILT_DEG,
  BASIC_ATTACK_RANGE,
  BOSS_PARTICIPANT_ID,
  DEFAULT_SKILL_RANGE_BY_TYPE,
  FLY_ELEVATION_PX,
  MOVE_PER_TURN,
  areaAt,
  areaCells,
  canHitTarget,
  canMoveParticipant,
  cellsWithin,
  clampArenaPos,
  isAirborne,
  isAuthorizedCombatMove,
  manhattan,
  meleeBlockedByAir,
  movementCost,
  resolveArenaSelfId,
  resolveCharacterIdByName,
  skillRangeInfo,
} from "./combat-arena.ts";

const CHARACTERS = {
  ayles: { name: "Ayles" },
  carrara: { name: "Carrara" },
  theo: { name: "Theo mnesia" },
} as Record<string, { name: string }>;

describe("arena 16x12", () => {
  it("tem 16 colunas e 12 linhas", () => {
    assert.equal(ARENA_COLS, 16);
    assert.equal(ARENA_ROWS, 12);
  });

  it("limite de movimento é 5 casas por turno", () => {
    assert.equal(MOVE_PER_TURN, 5);
  });

  it("distância é Manhattan", () => {
    assert.equal(manhattan({ x: 1, y: 2 }, { x: 4, y: 6 }), 7);
    assert.equal(manhattan({ x: 3, y: 3 }, { x: 3, y: 3 }), 0);
  });

  it("prende a posição dentro do grid", () => {
    assert.deepEqual(clampArenaPos(20, -3), { x: 15, y: 0 });
    assert.deepEqual(clampArenaPos(5, 5), { x: 5, y: 5 });
  });
});

describe("alcance (range)", () => {
  it("ataque básico tem alcance 1", () => {
    assert.equal(BASIC_ATTACK_RANGE, 1);
    const cells = cellsWithin({ x: 5, y: 5 }, BASIC_ATTACK_RANGE);
    assert.equal(cells.length, 4);
  });

  it("alcance 2 cobre 12 casas ao redor", () => {
    assert.equal(cellsWithin({ x: 5, y: 5 }, 2).length, 12);
  });

  it("não inclui a origem nem sai do grid", () => {
    const cells = cellsWithin({ x: 0, y: 0 }, 3);
    assert.ok(!cells.some((c) => c.x === 0 && c.y === 0));
    assert.ok(cells.every((c) => c.x >= 0 && c.y >= 0));
  });

  it("skill sem range usa o padrão do tipo", () => {
    // Sem tipo, 1. Com tipo, o padrão da tabela por tipo.
    assert.deepEqual(skillRangeInfo({}), {
      range: 1,
      target: "unico",
      radius: 0,
    });
    assert.equal(skillRangeInfo({ type: "ataque" }).range, 1);
    assert.equal(skillRangeInfo({ type: "ataque-magico" }).range, 6);
    assert.equal(skillRangeInfo({ type: "debuff" }).range, 6);
    assert.equal(skillRangeInfo({ type: "heal" }).range, 3);
    assert.equal(skillRangeInfo({ type: "buff" }).range, 3);
  });

  it("range salvo vence o padrão do tipo (Hilak)", () => {
    // Quebra das Chamas (debuff, range 12) e Chamas Críticas
    // (ataque-magico, range 6) usam o próprio range, não o padrão.
    assert.equal(
      skillRangeInfo({ type: "debuff", target: "area", range: 12 }).range,
      12,
    );
    assert.equal(
      skillRangeInfo({ type: "ataque-magico", target: "area", range: 6 }).range,
      6,
    );
    assert.equal(
      skillRangeInfo({ type: "heal", target: "area", range: 12 }).range,
      12,
    );
  });

  it("tabela de padrões por tipo é a documentada", () => {
    assert.deepEqual(DEFAULT_SKILL_RANGE_BY_TYPE, {
      ataque: 1,
      "ataque-magico": 6,
      debuff: 6,
      heal: 3,
      buff: 3,
    });
  });

  it("skill de área usa o range e o raio de areaSquares", () => {
    assert.deepEqual(
      skillRangeInfo({ range: 12, target: "area", areaSquares: 2 }),
      { range: 12, target: "area", radius: 2 },
    );
  });

  it("skill de área de kit (sem areaSquares) usa raio 1", () => {
    assert.deepEqual(skillRangeInfo({ range: 12, target: "area" }), {
      range: 12,
      target: "area",
      radius: 1,
    });
  });
});

describe("área de efeito", () => {
  it("raio 1 cobre o centro + 4 vizinhos", () => {
    assert.equal(areaCells({ x: 5, y: 5 }, 1).length, 5);
  });

  it("raio 0 é só a casa do alvo", () => {
    assert.deepEqual(areaCells({ x: 5, y: 5 }, 0), [{ x: 5, y: 5 }]);
  });

  it("não sai do grid na borda", () => {
    const cells = areaCells({ x: 0, y: 0 }, 2);
    assert.ok(cells.every((c) => c.x >= 0 && c.y >= 0));
    assert.equal(cells.length, 6);
  });
});

describe("quem move o quê", () => {
  it("mestre move qualquer participante", () => {
    assert.equal(canMoveParticipant("mestre", "eu", "outro"), true);
    assert.equal(canMoveParticipant("mestre", null, "inimigo-1"), true);
  });

  it("jogador move só o próprio personagem", () => {
    assert.equal(canMoveParticipant("jogador", "eu", "eu"), true);
    assert.equal(canMoveParticipant("jogador", "eu", "outro"), false);
    assert.equal(canMoveParticipant("jogador", "eu", "inimigo-1"), false);
  });

  it("sem selfId o jogador não move ninguém", () => {
    assert.equal(canMoveParticipant("jogador", null, "eu"), false);
    assert.equal(canMoveParticipant(null, "eu", "eu"), false);
  });
});

describe("vínculo por nome", () => {
  it("casa nome sem maiúscula, acento ou espaços nas pontas", () => {
    assert.equal(resolveCharacterIdByName(CHARACTERS, "Ayles"), "ayles");
    assert.equal(resolveCharacterIdByName(CHARACTERS, "ayles"), "ayles");
    assert.equal(resolveCharacterIdByName(CHARACTERS, "Áyles"), "ayles");
    assert.equal(resolveCharacterIdByName(CHARACTERS, "  Ayles  "), "ayles");
    assert.equal(resolveCharacterIdByName(CHARACTERS, "Theo mnesia"), "theo");
    assert.equal(resolveCharacterIdByName(CHARACTERS, "theo mnesia"), "theo");
  });

  it("nome que não existe não resolve para ninguém", () => {
    assert.equal(resolveCharacterIdByName(CHARACTERS, "Hilak"), null);
    assert.equal(resolveCharacterIdByName(CHARACTERS, ""), null);
    assert.equal(resolveCharacterIdByName(CHARACTERS, "   "), null);
  });

  it("jogador sem nome declarado usa o próprio personagem (selfId)", () => {
    assert.equal(
      resolveArenaSelfId("jogador", null, CHARACTERS, "carrara"),
      "carrara",
    );
  });

  it("nome declarado vence o selfId", () => {
    assert.equal(
      resolveArenaSelfId("jogador", "Ayles", CHARACTERS, "carrara"),
      "ayles",
    );
  });

  it("nome declarado que não existe não move ninguém", () => {
    assert.equal(
      resolveArenaSelfId("jogador", "Hilak", CHARACTERS, "carrara"),
      null,
    );
  });

  it("sem personagem próprio e sem nome declarado, não move ninguém", () => {
    assert.equal(resolveArenaSelfId("jogador", null, CHARACTERS, null), null);
  });

  it("mestre não precisa de vínculo por nome", () => {
    assert.equal(
      resolveArenaSelfId("mestre", "Ayles", CHARACTERS, "carrara"),
      null,
    );
  });
});

describe("autoridade do combat-move (mestre)", () => {
  it("aceita quando o nome declarado é o do personagem movido", () => {
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "Ayles", "ayles"), true);
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "ayles", "ayles"), true);
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "Áyles", "ayles"), true);
  });

  it("recusa quando o nome é de outro personagem", () => {
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "Ayles", "carrara"), false);
    assert.equal(
      isAuthorizedCombatMove(CHARACTERS, "Carrara", "ayles"),
      false,
    );
  });

  it("recusa sem nome ou com nome inexistente", () => {
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "", "ayles"), false);
    assert.equal(isAuthorizedCombatMove(CHARACTERS, null, "ayles"), false);
    assert.equal(isAuthorizedCombatMove(CHARACTERS, "Hilak", "ayles"), false);
  });
});

describe("custo de movimento", () => {
  it("é a distância de Manhattan", () => {
    assert.equal(movementCost({ x: 1, y: 2 }, { x: 4, y: 2 }), 3);
    assert.equal(movementCost({ x: 1, y: 2 }, { x: 1, y: 2 }), 0);
  });

  it("5 casas é o máximo de um turno: 6 casas não cabe", () => {
    const cost = movementCost({ x: 1, y: 2 }, { x: 7, y: 2 });
    assert.ok(cost > MOVE_PER_TURN);
  });
});

describe("vista 2.5D", () => {
  it("inclinação é um ângulo válido e a elevação de voo é positiva", () => {
    assert.ok(ARENA_TILT_DEG > 0 && ARENA_TILT_DEG < 90);
    assert.ok(FLY_ELEVATION_PX > 0);
  });

  it("o boss usa um id próprio de participante na arena", () => {
    assert.equal(BOSS_PARTICIPANT_ID, "world-boss");
  });
});

describe("voo (airborne)", () => {
  it("lê o mapa combatAirborne por participante", () => {
    const airborne = { "world-boss": true, ayles: false };
    assert.equal(isAirborne(airborne, "world-boss"), true);
    assert.equal(isAirborne(airborne, "ayles"), false);
    assert.equal(isAirborne(airborne, "carrara"), false);
    assert.equal(isAirborne({}, "world-boss"), false);
  });

  it("corpo a corpo não acerta quem está no ar (regra do Hræsvelgr)", () => {
    assert.equal(meleeBlockedByAir(true), true);
    assert.equal(meleeBlockedByAir(false), false);
  });

  it("ataque básico (alcance 1) não alcança o voador, nem de perto", () => {
    assert.equal(canHitTarget(1, 1, true), false);
    assert.equal(canHitTarget(1, 0, true), false);
  });

  it("skill à distância alcança o voador se estiver no alcance", () => {
    // Chamas Críticas (ataque-mágico, alcance 6) a 6 casas: alcança.
    assert.equal(canHitTarget(6, 6, true), true);
    // A 7 casas: fora de alcance, como no chão.
    assert.equal(canHitTarget(6, 7, true), false);
    // Debuff de alcance 12 (Quebra das Chamas) a 12 casas: alcança.
    assert.equal(canHitTarget(12, 12, true), true);
  });

  it("no chão vale só a distância, como antes", () => {
    assert.equal(canHitTarget(1, 1, false), true);
    assert.equal(canHitTarget(1, 2, false), false);
    assert.equal(canHitTarget(6, 6, false), true);
  });
});

describe("áreas nomeadas do mapa (só visual)", () => {
  it("são 6 áreas, com id, nome e emoji", () => {
    assert.equal(ARENA_MAP_AREAS.length, 6);
    const ids = new Set(ARENA_MAP_AREAS.map((a) => a.id));
    assert.equal(ids.size, 6);
    for (const area of ARENA_MAP_AREAS) {
      assert.ok(area.name.length > 0);
      assert.ok(area.emoji.length > 0);
      assert.ok(area.w > 0 && area.h > 0);
      assert.ok(area.x >= 0 && area.y >= 0);
      assert.ok(area.x + area.w <= ARENA_COLS);
      assert.ok(area.y + area.h <= ARENA_ROWS);
    }
  });

  it("cobrem o grid inteiro, cada casa em exatamente 1 área", () => {
    const covered = new Map<string, number>();
    for (let y = 0; y < ARENA_ROWS; y += 1) {
      for (let x = 0; x < ARENA_COLS; x += 1) {
        const area = areaAt(x, y);
        assert.ok(area, `casa ${x},${y} sem área`);
        covered.set(`${x},${y}`, (covered.get(`${x},${y}`) ?? 0) + 1);
      }
    }
    assert.equal(covered.size, ARENA_COLS * ARENA_ROWS);
    assert.ok([...covered.values()].every((n) => n === 1));
  });

  it("cada área resolve nas casas certas", () => {
    assert.equal(areaAt(0, 0)?.id, "bosque");
    assert.equal(areaAt(7, 3)?.id, "bosque");
    assert.equal(areaAt(15, 0)?.id, "ruinas");
    assert.equal(areaAt(2, 5)?.id, "lago");
    assert.equal(areaAt(8, 5)?.id, "circulo");
    assert.equal(areaAt(4, 4)?.id, "circulo");
    assert.equal(areaAt(13, 5)?.id, "colina");
    assert.equal(areaAt(8, 10)?.id, "campo");
    assert.equal(areaAt(0, 11)?.id, "campo");
  });

  it("fora do grid não há área", () => {
    assert.equal(areaAt(-1, 0), null);
    assert.equal(areaAt(16, 0), null);
    assert.equal(areaAt(0, 12), null);
  });
});
