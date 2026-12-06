import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ARENA_COLS,
  ARENA_ROWS,
  BASIC_ATTACK_RANGE,
  MOVE_PER_TURN,
  areaCells,
  canMoveParticipant,
  cellsWithin,
  clampArenaPos,
  manhattan,
  movementCost,
  skillRangeInfo,
} from "./combat-arena.ts";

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

  it("skill sem range usa o padrão 1", () => {
    assert.deepEqual(skillRangeInfo({}), {
      range: 1,
      target: "unico",
      radius: 0,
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
