/**
 * Testes do alcance do Randel (12/12/2026).
 *
 * Decisões do Jota: como o Randel vai ser o único healer, as skills dele
 * têm alcance da área de combate inteira; as recargas ficam Benção 3,
 * Água Benta 2, Determinação 4.
 *
 * Roda com o loader de alias (mesmo padrão dos outros testes):
 *   node --test --loader /tmp/alias-loader.mjs src/data/character-kits/randel.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randelKit } from "./randel.ts";
import {
  ARENA_COLS,
  ARENA_ROWS,
  canHitTarget,
  manhattan,
  skillRangeInfo,
} from "@/lib/combat-arena";

function skill(id: string) {
  const found = randelKit.skills.find((s) => s.id === id);
  assert.ok(found, `skill ${id} existe no kit do Randel`);
  return found;
}

test("recargas confirmadas: Benção 3, Água Benta 2, Determinação 4", () => {
  assert.equal(skill("randel-bencao").cooldown, 3);
  assert.equal(skill("randel-agua-benta").cooldown, 2);
  assert.equal(skill("randel-determinacao").cooldown, 4);
});

test("Água Benta e Determinação alcançam aliado nos cantos opostos da arena", () => {
  // Maior distância possível na arena 16x12: canto a canto (Manhattan).
  const corners = [
    { from: { x: 0, y: 0 }, to: { x: ARENA_COLS - 1, y: ARENA_ROWS - 1 } },
    { from: { x: ARENA_COLS - 1, y: 0 }, to: { x: 0, y: ARENA_ROWS - 1 } },
    { from: { x: 0, y: ARENA_ROWS - 1 }, to: { x: ARENA_COLS - 1, y: 0 } },
    { from: { x: ARENA_COLS - 1, y: ARENA_ROWS - 1 }, to: { x: 0, y: 0 } },
  ];
  for (const id of ["randel-agua-benta", "randel-determinacao", "randel-bencao"]) {
    const info = skillRangeInfo(skill(id));
    for (const { from, to } of corners) {
      const dist = manhattan(from, to);
      assert.ok(
        canHitTarget(info.range, dist, false),
        `${id} alcança ${dist} casas (alcance ${info.range})`,
      );
    }
  }
});

test("alcance cobre qualquer casa a partir de qualquer casa da arena", () => {
  for (const id of ["randel-bencao", "randel-agua-benta", "randel-determinacao"]) {
    const { range } = skillRangeInfo(skill(id));
    for (let x1 = 0; x1 < ARENA_COLS; x1 += 1) {
      for (let y1 = 0; y1 < ARENA_ROWS; y1 += 1) {
        for (let x2 = 0; x2 < ARENA_COLS; x2 += 1) {
          for (let y2 = 0; y2 < ARENA_ROWS; y2 += 1) {
            assert.ok(
              canHitTarget(range, manhattan({ x: x1, y: y1 }, { x: x2, y: y2 }), false),
              `${id}: (${x1},${y1}) -> (${x2},${y2}) dentro do alcance ${range}`,
            );
          }
        }
      }
    }
  }
});
