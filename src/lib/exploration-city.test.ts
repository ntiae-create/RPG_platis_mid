import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ROOF_COLORS,
  STREET_SPACING,
  cityAtPoint,
  cityKindIcon,
  cityKindLabel,
  cityRadius,
  generateCityLayout,
  getExplorationPalette,
  globalStreets,
  hubLayouts,
  isGlobalStreetCell,
  nearestOnStreets,
  terrainFeatures,
} from "./exploration-city.ts";
import type { CityLayout, StreetDef } from "./exploration-city.ts";
import type { WorldCity } from "../data/world.ts";

const STORMHEIM: WorldCity = {
  id: "city-vindheim-1",
  continentId: "vindheim",
  name: "Stormheim",
  type: "capital",
  x: 993,
  y: 1492,
  population: 25000,
  description: "Stormheim é um assentamento de vindheim.",
};

const VARGARD: WorldCity = {
  id: "city-vindheim-2",
  continentId: "vindheim",
  name: "Vargard",
  type: "city",
  x: 997,
  y: 1493,
  population: 5000,
  description: "Vargard é um assentamento de vindheim.",
};

const HRAFNVIK: WorldCity = {
  id: "city-vindheim-5",
  continentId: "vindheim",
  name: "Hrafnvik",
  type: "village",
  x: 994,
  y: 1498,
  population: 800,
  description: "Hrafnvik é um assentamento de vindheim.",
};

const POSTO: WorldCity = {
  id: "city-vindheim-7",
  continentId: "vindheim",
  name: "Posto dos Ventos",
  type: "outpost",
  x: 1004,
  y: 1500,
  population: 250,
  description: "Posto dos Ventos é um assentamento de vindheim.",
};

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

describe("determinismo", () => {
  it("a mesma cidade sempre gera o mesmo traçado", () => {
    assert.deepEqual(generateCityLayout(STORMHEIM), generateCityLayout(STORMHEIM));
    assert.deepEqual(generateCityLayout(HRAFNVIK), generateCityLayout(HRAFNVIK));
  });

  it("cidades diferentes geram traçados diferentes", () => {
    const a = generateCityLayout(STORMHEIM);
    const b = generateCityLayout({
      ...STORMHEIM,
      id: "city-solheim-1",
      name: "Aurora",
    });
    assert.notDeepEqual(a, b);
  });
});

describe("raios e rótulos por tipo", () => {
  it("capital > cidade > vila > posto", () => {
    assert.ok(cityRadius("capital") > cityRadius("city"));
    assert.ok(cityRadius("city") > cityRadius("village"));
    assert.ok(cityRadius("village") > cityRadius("outpost"));
  });

  it("rótulos e ícones existem para os 4 tipos", () => {
    for (const kind of ["capital", "city", "village", "outpost"] as const) {
      assert.ok(cityKindLabel(kind).length > 0);
      assert.ok(cityKindIcon(kind).length > 0);
    }
    assert.equal(cityKindLabel("capital"), "Capital");
    assert.equal(cityKindLabel("outpost"), "Posto avançado");
  });
});

describe("capital (Stormheim)", () => {
  const layout = generateCityLayout(STORMHEIM);

  it("tem muralha com 4 portões", () => {
    assert.ok(layout.walls);
    assert.equal(layout.walls?.gates.length, 4);
    const labels = (layout.walls?.gates ?? []).map((g) => g.label);
    assert.ok(labels.includes("Portão Norte"));
    assert.ok(labels.includes("Portão Sul"));
    assert.ok(labels.includes("Portão Leste"));
    assert.ok(labels.includes("Portão Oeste"));
  });

  it("tem praça central e 2 avenidas com nome", () => {
    assert.equal(layout.plaza?.name, "Praça Central");
    const majors = layout.streets.filter((s) => s.major);
    assert.ok(majors.length >= 2);
    assert.ok(majors.every((s) => s.name && s.name.length > 0));
    assert.ok(majors.some((s) => s.name === "Avenida Real"));
  });

  it("tem 4 bairros com nome e rua em anel", () => {
    assert.equal(layout.districts.length, 4);
    assert.ok(layout.districts.every((d) => d.name.length > 0));
    assert.equal(new Set(layout.districts.map((d) => d.name)).size, 4);
    assert.ok(layout.rings.length >= 1);
    assert.ok(layout.rings[0]?.name.length > 0);
  });

  it("não tem paliçada e tem prédios dentro do raio", () => {
    assert.equal(layout.palisade, null);
    assert.ok(layout.buildings.length > 20);
    for (const b of layout.buildings) {
      assert.ok(dist(b.x, b.y, layout.cx, layout.cy) <= layout.radius);
      assert.ok(ROOF_COLORS[b.roof]);
    }
  });
});

describe("cidade (Vargard)", () => {
  const layout = generateCityLayout(VARGARD);

  it("tem praça do mercado, sem muralha e sem paliçada", () => {
    assert.equal(layout.plaza?.name, "Praça do Mercado");
    assert.equal(layout.walls, null);
    assert.equal(layout.palisade, null);
  });

  it("tem avenidas com nome e bairros com nome", () => {
    assert.ok(layout.streets.some((s) => s.name === "Avenida Central"));
    assert.ok(layout.districts.length >= 2);
    assert.ok(layout.districts.every((d) => d.name.length > 0));
  });

  it("tem prédios dentro do raio", () => {
    assert.ok(layout.buildings.length > 10);
    for (const b of layout.buildings) {
      assert.ok(dist(b.x, b.y, layout.cx, layout.cy) <= layout.radius);
    }
  });
});

describe("vila (Hrafnvik)", () => {
  const layout = generateCityLayout(HRAFNVIK);

  it("tem larguinho com o nome da vila e ruelas com nome", () => {
    assert.equal(layout.plaza?.name, "Largo de Hrafnvik");
    assert.ok(layout.streets.length >= 2);
    assert.ok(layout.streets.every((s) => s.name && s.name.length > 0));
    assert.equal(layout.walls, null);
    assert.equal(layout.palisade, null);
  });

  it("tem poucas casas, todas casas mesmo", () => {
    assert.ok(layout.buildings.length >= 5);
    assert.ok(layout.buildings.length <= 40);
    assert.ok(layout.buildings.every((b) => b.kind === "house"));
  });
});

describe("posto avançado (Posto dos Ventos)", () => {
  const layout = generateCityLayout(POSTO);

  it("tem paliçada com portão e pátio de armas", () => {
    assert.ok(layout.palisade);
    assert.equal(layout.palisade?.gate.label, "Portão");
    assert.equal(layout.plaza?.name, "Pátio de Armas");
    assert.equal(layout.walls, null);
  });

  it("tem poucas construções, incluindo quartel ou estábulo", () => {
    assert.ok(layout.buildings.length >= 3);
    assert.ok(layout.buildings.length <= 8);
    assert.ok(
      layout.buildings.some(
        (b) => b.kind === "barracks" || b.kind === "stable",
      ),
    );
  });
});

describe("aglomerado (hub)", () => {
  const layouts = hubLayouts([VARGARD, POSTO, STORMHEIM, HRAFNVIK]);

  it("ordena capital primeiro e nomes únicos", () => {
    assert.equal(layouts[0]?.kind, "capital");
    assert.equal(layouts.length, 4);
    assert.equal(new Set(layouts.map((l) => l.name)).size, 4);
  });

  it("cityAtPoint acha a capital no centro e nada longe", () => {
    const at = cityAtPoint(993, 1492, layouts);
    assert.equal(at?.name, "Stormheim");
    assert.equal(cityAtPoint(0, 0, layouts), null);
  });
});

describe("ruas do grid global", () => {
  it("espaçamento é 5, igual ao mapa antigo", () => {
    assert.equal(STREET_SPACING, 5);
  });

  it("só ruas em múltiplos de 5", () => {
    const streets = globalStreets(980, 1480, 1020, 1510);
    assert.ok(streets.length > 0);
    for (const s of streets) {
      assert.ok(s.x0 === s.x1 || s.y0 === s.y1);
      if (s.x0 === s.x1) assert.equal(s.x0 % 5, 0);
      if (s.y0 === s.y1) assert.equal(s.y0 % 5, 0);
    }
  });

  it("isGlobalStreetCell casa com os múltiplos de 5", () => {
    assert.ok(isGlobalStreetCell(1000, 1493));
    assert.ok(isGlobalStreetCell(993, 1500));
    assert.ok(!isGlobalStreetCell(993, 1493));
  });
});

describe("terreno fora das cidades", () => {
  const layouts = hubLayouts([STORMHEIM, VARGARD, HRAFNVIK, POSTO]);

  it("é determinístico e fica fora dos traçados", () => {
    const a = terrainFeatures(960, 1460, 1040, 1530, 42, layouts);
    const b = terrainFeatures(960, 1460, 1040, 1530, 42, layouts);
    assert.deepEqual(a, b);
    assert.ok(a.length > 0);
    assert.ok(a.length <= 160);
    for (const f of a) {
      assert.ok(["field", "trees", "rocks", "bush", "water"].includes(f.kind));
      assert.ok(
        !layouts.some((l) => dist(f.x, f.y, l.cx, l.cy) <= l.radius + 1),
      );
    }
  });

  it("paleta muda com o bioma", () => {
    const fogo = getExplorationPalette("Cadeia vulcânica", "fogo");
    const agua = getExplorationPalette("Arquipélago", "agua");
    assert.notEqual(fogo.base, agua.base);
    assert.ok(fogo.base.includes("24") || fogo.base.startsWith("#24"));
  });
});

describe("ruas redesenhadas (v2)", () => {
  const capital = generateCityLayout(STORMHEIM);
  const city = generateCityLayout(VARGARD);
  const village = generateCityLayout(HRAFNVIK);

  function segAngleDeg(ax: number, ay: number, bx: number, by: number): number {
    return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  }

  function angleDiffMod180(a: number, b: number): number {
    let d = Math.abs(a - b) % 180;
    if (d > 90) d = 180 - d;
    return d;
  }

  function distToSegment(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): { d: number; t: number } {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return { d: Math.hypot(px - (ax + dx * t), py - (ay + dy * t)), t };
  }

  function eachSegment(
    streets: StreetDef[],
    fn: (a: { x: number; y: number }, b: { x: number; y: number }) => void,
  ): void {
    for (const s of streets) {
      const pts = s.points;
      const count = s.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < count; i++) {
        fn(pts[i] as { x: number; y: number }, pts[(i + 1) % pts.length] as {
          x: number;
          y: number;
        });
      }
    }
  }

  it("hierarquia: avenida mais larga que rua, rua mais larga que viela", () => {
    for (const l of [capital, city]) {
      const av = l.streets.filter((s) => s.kind === "avenue");
      const st = l.streets.filter((s) => s.kind === "street");
      const al = l.streets.filter((s) => s.kind === "alley");
      assert.ok(av.length >= 2, `${l.name}: sem avenidas`);
      assert.ok(st.length >= 1, `${l.name}: sem ruas`);
      assert.ok(al.length >= 1, `${l.name}: sem vielas`);
      assert.ok(av.every((s) => s.major));
      assert.ok(al.every((s) => !s.major));
      assert.ok(
        Math.min(...av.map((s) => s.width)) >
          Math.max(...st.map((s) => s.width)),
      );
      assert.ok(
        Math.min(...st.map((s) => s.width)) >
          Math.max(...al.map((s) => s.width)),
      );
    }
  });

  it("avenidas são curvas, não retas", () => {
    for (const l of [capital, city]) {
      for (const s of l.streets.filter((x) => x.kind === "avenue")) {
        assert.ok(s.points.length >= 3, `${s.name}: sem meios curvos`);
        const a = s.points[0] as { x: number; y: number };
        const b = s.points[s.points.length - 1] as { x: number; y: number };
        const chord = Math.hypot(b.x - a.x, b.y - a.y);
        for (const m of s.points.slice(1, -1)) {
          // Distância do meio à reta da corda.
          const dev =
            Math.abs(
              (b.y - a.y) * m.x -
                (b.x - a.x) * m.y +
                b.x * a.y -
                b.y * a.x,
            ) / chord;
          assert.ok(
            dev >= 0.4,
            `${s.name}: meio quase reto (desvio ${dev.toFixed(2)})`,
          );
        }
      }
    }
  });

  it("não é grade perfeita: boa parte dos trechos é diagonal", () => {
    let total = 0;
    let axis = 0;
    eachSegment(capital.streets, (a, b) => {
      total++;
      const ang = Math.abs(segAngleDeg(a.x, a.y, b.x, b.y)) % 90;
      const toAxis = Math.min(ang, 90 - ang);
      if (toAxis <= 5) axis++;
    });
    assert.ok(total > 10);
    assert.ok(
      axis / total < 0.5,
      `${axis}/${total} trechos alinhados aos eixos`,
    );
  });

  it("ruas secundárias terminam na praça ou na muralha/borda", () => {
    const sec = capital.streets.filter((s) => s.id.includes("-sec-"));
    assert.equal(sec.length, 6);
    const okCapital = sec.filter((s) => {
      const end = s.points[s.points.length - 1] as { x: number; y: number };
      const d = dist(end.x, end.y, capital.cx, capital.cy);
      return d <= (capital.plaza?.r ?? 0) + 2.0 || d >= 12 - 2.0;
    });
    assert.ok(okCapital.length >= 4, `só ${okCapital.length}/6 terminam bem`);
    const secCity = city.streets.filter((s) => s.id.includes("-sec-"));
    assert.equal(secCity.length, 5);
    const okCity = secCity.filter((s) => {
      const end = s.points[s.points.length - 1] as { x: number; y: number };
      const d = dist(end.x, end.y, city.cx, city.cy);
      return d <= (city.plaza?.r ?? 0) + 2.0 || d >= 10 - 2.0;
    });
    assert.ok(okCity.length >= 3, `só ${okCity.length}/5 terminam bem`);
  });

  it("prédios ficam de frente para a rua, com a porta para a via", () => {
    for (const l of [capital, city, village]) {
      assert.ok(l.buildings.length > 0, `${l.name}: sem prédios`);
      for (const b of l.buildings) {
        let good = false;
        eachSegment(l.streets, (a, c) => {
          if (good) return;
          const q = distToSegment(b.x, b.y, a.x, a.y, c.x, c.y);
          if (q.d > 2.2) return;
          if (
            angleDiffMod180(b.angle, segAngleDeg(a.x, a.y, c.x, c.y)) > 35
          )
            return;
          const px = a.x + (c.x - a.x) * q.t;
          const py = a.y + (c.y - a.y) * q.t;
          const dx = px - b.x;
          const dy = py - b.y;
          const len = Math.hypot(dx, dy) || 1;
          const ar = (b.angle * Math.PI) / 180;
          const doorX = -Math.sin(ar);
          const doorY = Math.cos(ar);
          const dot = (dx / len) * doorX + (dy / len) * doorY;
          if (dot > 0.3) good = true;
        });
        assert.ok(
          good,
          `prédio em ${b.x},${b.y} de ${l.name} não está de frente para nenhuma rua`,
        );
      }
    }
  });

  it("árvores ao longo das avenidas da capital", () => {
    assert.ok(capital.trees.length >= 6, `só ${capital.trees.length} árvores`);
    const avenues = capital.streets.filter((s) => s.kind === "avenue");
    for (const t of capital.trees) {
      const near = nearestOnStreets(t.x, t.y, avenues);
      assert.ok(near && near.d <= 1.8, `árvore em ${t.x},${t.y} longe da avenida`);
    }
  });

  it("anel da capital é fechado e ondulado", () => {
    const ring = capital.streets.find((s) => s.id.endsWith("-anel"));
    assert.ok(ring?.closed);
    assert.ok((ring?.points.length ?? 0) >= 8);
    const rs = (ring?.points ?? []).map((p) =>
      dist(p.x, p.y, capital.cx, capital.cy),
    );
    assert.ok(Math.max(...rs) - Math.min(...rs) > 0.5, "anel perfeito demais");
  });
});
