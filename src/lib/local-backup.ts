/**
 * Backup / restauração do progresso local (Zustand + comandos custom).
 * Não toca autenticação, sessão nem outras chaves.
 */

export const GAME_SAVE_KEY = "rpg-platis-v1";
export const CUSTOM_COMMANDS_KEY = "platis-custom-skill-commands";
export const SAFETY_BACKUP_KEY = "rpg-platis-v1-backup-before-restore";

export const BACKUP_FORMAT = "rpg-platis-backup" as const;
export const BACKUP_FORMAT_VERSION = 1;

export type PlatisBackupFile = {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  exportedAt: string;
  gameSave: unknown;
  customSkillCommands: unknown | null;
};

export type BackupValidation =
  | { ok: true; data: PlatisBackupFile }
  | { ok: false; error: string };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Aceita o JSON persistido pelo Zustand (com state) ou um state raiz. */
export function isValidGameSave(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  if ("state" in value) {
    return isPlainObject(value.state);
  }
  return (
    "characters" in value ||
    "slots" in value ||
    "role" in value ||
    "version" in value
  );
}

export function validateBackupPayload(raw: unknown): BackupValidation {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "Arquivo inválido: JSON deve ser um objeto." };
  }
  if (raw.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      error: `Formato desconhecido (esperado "${BACKUP_FORMAT}").`,
    };
  }
  if (typeof raw.formatVersion !== "number" || raw.formatVersion < 1) {
    return { ok: false, error: "Versão do backup inválida." };
  }
  if (raw.formatVersion > BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      error: `Backup de versão mais nova (${raw.formatVersion}) que este app suporta (${BACKUP_FORMAT_VERSION}).`,
    };
  }
  if (!isValidGameSave(raw.gameSave)) {
    return {
      ok: false,
      error: "Campo gameSave ausente ou inválido (salvamento Zustand).",
    };
  }
  if (
    raw.customSkillCommands != null &&
    !Array.isArray(raw.customSkillCommands) &&
    !isPlainObject(raw.customSkillCommands)
  ) {
    return {
      ok: false,
      error: "Campo customSkillCommands inválido.",
    };
  }
  return {
    ok: true,
    data: {
      format: BACKUP_FORMAT,
      formatVersion: raw.formatVersion,
      exportedAt:
        typeof raw.exportedAt === "string"
          ? raw.exportedAt
          : new Date().toISOString(),
      gameSave: raw.gameSave,
      customSkillCommands: raw.customSkillCommands ?? null,
    },
  };
}

export function readLocalGameSave(): unknown | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(GAME_SAVE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function readCustomSkillCommands(): unknown | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(CUSTOM_COMMANDS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function buildBackupObject(): PlatisBackupFile {
  const gameSave = readLocalGameSave() ?? {
    state: {},
    version: 0,
  };
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    gameSave,
    customSkillCommands: readCustomSkillCommands(),
  };
}

export function backupToJsonString(backup: PlatisBackupFile): string {
  return JSON.stringify(backup, null, 2);
}

/** JSON compacto para copiar/colar (menor, sai do WebView pela área de transferência). */
export function backupToCompactJsonString(backup: PlatisBackupFile): string {
  return JSON.stringify(backup);
}

/** Tamanho aproximado do texto do backup, para conferir se copiou inteiro. */
export function backupTextSizeKb(text: string): string {
  const kb = new Blob([text]).size / 1024;
  return kb < 0.1 ? "menos de 0,1 KB" : `${kb.toFixed(1).replace(".", ",")} KB`;
}

/** Interpreta o texto colado do backup. Mesma validação do arquivo. */
export function parseBackupText(
  text: string,
): { ok: true; data: PlatisBackupFile } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: "Cole o texto do backup antes de restaurar." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error:
        "Texto inválido: não é um backup legível. Confira se copiou o texto inteiro.",
    };
  }
  return validateBackupPayload(parsed);
}

/** Restaura a partir do texto colado. Texto inválido não toca no estado. */
export function restoreFromBackupText(text: string): RestoreResult {
  const parsed = parseBackupText(text);
  if (!parsed.ok) return parsed;
  return restoreFromBackupObject(parsed.data);
}

/**
 * Backup em partes copiáveis: JSON comprimido (gzip) em base64, dividido em
 * pedaços numerados com código de conferência. É o caminho que funciona no
 * WebView do APK: baixar arquivo não salva nada e o texto inteiro é grande
 * demais para copiar de uma vez no celular.
 */

// 30 mil caracteres por parte: cabe numa mensagem de WhatsApp/e-mail e
// reduz um save grande de dezenas de partes para poucas. A conferência
// recusa parte cortada, então parte maior não arrisca perda silenciosa.
export const BACKUP_PART_CHUNK = 30000;
const PART_HEADER = /PLATIS-BACKUP\s+([0-9a-f]{8})\s+(\d+)\/(\d+)\s+([gz])/g;

function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function gzipText(text: string): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([text])
      .stream()
      .pipeThrough(new CompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function gunzipText(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export type BackupParts = {
  /** Código de conferência do backup inteiro. */
  id: string;
  /** Textos prontos para copiar, um por parte, já com cabeçalho. */
  parts: string[];
  /** Tamanho total aproximado, para conferir. */
  totalKb: string;
};

/** Divide o backup em partes numeradas copiáveis (comprimido quando dá). */
export async function backupToParts(
  backup: PlatisBackupFile,
  chunkSize: number = BACKUP_PART_CHUNK,
): Promise<BackupParts> {
  const json = backupToCompactJsonString(backup);
  const gz = await gzipText(json);
  const payload = gz
    ? bytesToBase64(gz)
    : bytesToBase64(new TextEncoder().encode(json));
  const kind = gz ? "g" : "z";
  const id = fnv1a(payload);
  const total = Math.max(1, Math.ceil(payload.length / chunkSize));
  const parts: string[] = [];
  for (let i = 0; i < total; i++) {
    const chunk = payload.slice(i * chunkSize, (i + 1) * chunkSize);
    parts.push(`PLATIS-BACKUP ${id} ${i + 1}/${total} ${kind}\n${chunk}`);
  }
  return { id, parts, totalKb: backupTextSizeKb(payload) };
}

export type BackupPartsStatus =
  | { state: "none" }
  | {
      state: "partial";
      id: string;
      total: number;
      received: number[];
      missing: number[];
    }
  | { state: "complete"; id: string; total: number; payload: string; kind: string }
  | { state: "error"; error: string };

/** Lê partes coladas (uma ou várias de uma vez, em qualquer ordem). */
export function readBackupParts(text: string): BackupPartsStatus {
  const found = new Map<number, string>();
  let id: string | null = null;
  let total = 0;
  let kind = "g";
  const headers = [...text.matchAll(PART_HEADER)];
  headers.forEach((match, position) => {
    const [, partId, indexRaw, totalRaw, partKind] = match;
    const start = (match.index ?? 0) + match[0].length;
    const end =
      position + 1 < headers.length
        ? (headers[position + 1].index ?? text.length)
        : text.length;
    // Só caracteres de base64: quebras de linha/espaços da colagem somem.
    const chunk = text.slice(start, end).replace(/[^A-Za-z0-9+/=]/g, "");
    if (id === null) {
      id = partId;
      total = Number(totalRaw);
      kind = partKind;
    }
    if (partId !== id || Number(totalRaw) !== total) return;
    found.set(Number(indexRaw), chunk);
  });
  if (id === null || total === 0) return { state: "none" };
  const received = [...found.keys()].sort((a, b) => a - b);
  const missing: number[] = [];
  for (let i = 1; i <= total; i++) if (!found.has(i)) missing.push(i);
  if (missing.length > 0) {
    return { state: "partial", id, total, received, missing };
  }
  const payload = received.map((i) => found.get(i)!).join("");
  if (fnv1a(payload) !== id) {
    return {
      state: "error",
      error:
        "As partes não conferem (alguma foi colada cortada ou trocada). Cole de novo a parte com problema.",
    };
  }
  return { state: "complete", id, total, payload, kind };
}

/** Restaura a partir das partes coladas. Incompleto/inválido não toca no estado. */
export async function restoreFromBackupParts(
  text: string,
): Promise<RestoreResult> {
  const status = readBackupParts(text);
  if (status.state === "none") {
    return { ok: false, error: "Nenhuma parte de backup encontrada no texto colado." };
  }
  if (status.state === "partial") {
    return {
      ok: false,
      error: `Faltam as partes ${status.missing.join(", ")} de ${status.total}.`,
    };
  }
  if (status.state === "error") return { ok: false, error: status.error };
  try {
    const bytes = base64ToBytes(status.payload);
    const json =
      status.kind === "g"
        ? await gunzipText(bytes)
        : new TextDecoder().decode(bytes);
    return restoreFromBackupText(json);
  } catch {
    return {
      ok: false,
      error: "Não consegui ler o backup das partes. Confira se colou tudo inteiro.",
    };
  }
}

export type BackupPayload = {
  /** Backup comprimido (gzip) em base64, inteiro, sem dividir em partes. */
  payload: string;
  kind: "g" | "z";
  /** Código de conferência do payload. */
  checksum: string;
  totalKb: string;
};

/**
 * Payload inteiro para guardar na conta (servidor do jogo). Mesmo formato
 * das partes, sem fatiar: quem transporta é a rede, não a área de
 * transferência — save com retratos personalizados passa de 300 mil
 * caracteres e copiar isso na mão é inviável.
 */
export async function backupToPayload(
  backup: PlatisBackupFile,
): Promise<BackupPayload> {
  const json = backupToCompactJsonString(backup);
  const gz = await gzipText(json);
  const payload = gz
    ? bytesToBase64(gz)
    : bytesToBase64(new TextEncoder().encode(json));
  return {
    payload,
    kind: gz ? "g" : "z",
    checksum: fnv1a(payload),
    totalKb: backupTextSizeKb(payload),
  };
}

/** Restaura a partir do payload da conta. Conferência errada não toca no estado. */
export async function restoreFromBackupPayload(
  payload: string,
  kind: string,
  checksum: string,
): Promise<RestoreResult> {
  if (!payload || fnv1a(payload) !== checksum) {
    return {
      ok: false,
      error: "O backup da conta não confere. Guarde o backup de novo no aparelho antigo.",
    };
  }
  try {
    const bytes = base64ToBytes(payload);
    const json =
      kind === "g"
        ? await gunzipText(bytes)
        : new TextDecoder().decode(bytes);
    return restoreFromBackupText(json);
  } catch {
    return {
      ok: false,
      error: "Não consegui ler o backup da conta.",
    };
  }
}

export function downloadBackupFile(json: string, filename: string): void {
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Compartilha o arquivo no Android/Web Share API quando disponível. */
export async function shareBackupFile(
  json: string,
  filename: string,
): Promise<"shared" | "downloaded" | "unsupported"> {
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const file = new File([blob], filename, { type: "application/json" });

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };

  if (typeof nav.share === "function") {
    try {
      const data: ShareData = { files: [file], title: "Backup RPG Platis" };
      if (typeof nav.canShare !== "function" || nav.canShare(data)) {
        await nav.share(data);
        return "shared";
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "unsupported";
      }
    }
  }

  downloadBackupFile(json, filename);
  return "downloaded";
}

export type RestoreResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Valida e grava o backup. Preserva o save atual em SAFETY_BACKUP_KEY.
 * Não altera chaves de autenticação/sessão.
 */
export function restoreFromBackupObject(raw: unknown): RestoreResult {
  const validated = validateBackupPayload(raw);
  if (!validated.ok) return validated;

  if (typeof localStorage === "undefined") {
    return { ok: false, error: "localStorage indisponível neste ambiente." };
  }

  try {
    const current = localStorage.getItem(GAME_SAVE_KEY);
    const currentCommands = localStorage.getItem(CUSTOM_COMMANDS_KEY);
    localStorage.setItem(
      SAFETY_BACKUP_KEY,
      JSON.stringify({
        at: new Date().toISOString(),
        gameSave: current,
        customSkillCommands: currentCommands,
      }),
    );

    localStorage.setItem(
      GAME_SAVE_KEY,
      JSON.stringify(validated.data.gameSave),
    );

    if (validated.data.customSkillCommands == null) {
      localStorage.removeItem(CUSTOM_COMMANDS_KEY);
    } else {
      localStorage.setItem(
        CUSTOM_COMMANDS_KEY,
        JSON.stringify(validated.data.customSkillCommands),
      );
    }

    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error:
        e instanceof Error
          ? `Falha ao gravar backup: ${e.message}`
          : "Falha ao gravar backup no localStorage.",
    };
  }
}

export function defaultBackupFilename(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `platis-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}
