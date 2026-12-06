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
  terrainFeatures,
} from "./exploration-city.ts";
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
