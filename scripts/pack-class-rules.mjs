#!/usr/bin/env node
/**
 * Pack gerado -> payload (inverso de scripts/expand-class-rules.mjs).
 * Lê um arquivo gerado, comprime com deflate e grava base64 no payload.
 *
 * Uso:
 *   node scripts/pack-class-rules.mjs [pares...]
 * Sem argumentos, recompacta os 4 pares conhecidos:
 *   src/lib/passives/class-rules-a.ts -> scripts/passives-payload/class-rules-a.b64
 *   src/lib/passives/class-rules-b.ts -> scripts/passives-payload/class-rules-b.b64
 *   src/lib/passives/class-rules-c.ts -> scripts/passives-payload/class-rules-c.b64
 *   src/lib/stats.ts                  -> scripts/passives-payload/stats.ts.b64
 * Com argumentos, cada par é "gerado:payload".
 *
 * O nível de compressão padrão do zlib (6) é usado; a validação do ciclo é:
 * expandir o payload recompactado deve reproduzir o arquivo gerado byte a
 * byte (o payload em si pode diferir em bytes do original se o nível usado
 * na criação dele foi outro — o que importa é o conteúdo expandido).
 */
import { readFileSync, writeFileSync } from "fs";
import { deflateSync } from "zlib";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const payloadDir = join(root, "scripts/passives-payload");

const DEFAULT_PAIRS = [
  ["src/lib/passives/class-rules-a.ts", "class-rules-a.b64"],
  ["src/lib/passives/class-rules-b.ts", "class-rules-b.b64"],
  ["src/lib/passives/class-rules-c.ts", "class-rules-c.b64"],
  ["src/lib/stats.ts", "stats.ts.b64"],
];

const pairs = process.argv.length > 2
  ? process.argv.slice(2).map((a) => {
      const [src, dst] = a.split(":");
      if (!src || !dst) {
        console.error("par inválido (use gerado:payload):", a);
        process.exit(1);
      }
      return [src, dst];
    })
  : DEFAULT_PAIRS;

for (const [srcRel, payloadName] of pairs) {
  const src = readFileSync(join(root, srcRel), "utf8");
  const b64 = deflateSync(Buffer.from(src, "utf8")).toString("base64");
  writeFileSync(join(payloadDir, payloadName), b64 + "\n");
  console.log("[pack] wrote", payloadName, `(${b64.length} chars, src ${src.length} bytes)`);
}
