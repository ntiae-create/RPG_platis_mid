import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  backupTextSizeKb,
  backupToCompactJsonString,
  backupToJsonString,
  backupToParts,
  backupToPayload,
  buildBackupObject,
  defaultBackupFilename,
  parseBackupText,
  readBackupParts,
  restoreFromBackupObject,
  restoreFromBackupParts,
  restoreFromBackupPayload,
  restoreFromBackupText,
  shareBackupFile,
  validateBackupPayload,
  type BackupParts,
} from "@/lib/local-backup";

type Props = {
  /** compact = linha única; panel = bloco com título; discreet = link recolhido */
  variant?: "compact" | "panel" | "discreet";
  className?: string;
};

const CONFIRM_TEXT =
  "Restaurar este backup?\n\n" +
  "Isso substitui o progresso local da mesa (personagens, combate, loja, etc.).\n" +
  "O salvamento atual será guardado como segurança no aparelho.\n" +
  "A página será recarregada após a restauração.";

export function BackupControls({ variant = "panel", className }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const exportTextRef = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportText, setExportText] = useState<string | null>(null);
  const [exportParts, setExportParts] = useState<BackupParts | null>(null);
  const [copiedParts, setCopiedParts] = useState<Set<number>>(new Set());
  const [importedPartsText, setImportedPartsText] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");

  async function onSaveToAccount() {
    setMessage(null);
    setBusy(true);
    try {
      const data = await backupToPayload(buildBackupObject());
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          payload: data.payload,
          kind: data.kind,
          checksum: data.checksum,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !body?.ok) {
        setMessage(
          body?.error ??
            "Não consegui guardar o backup na conta. Confira a internet e tente de novo.",
        );
        return;
      }
      setMessage(
        `Backup guardado na sua conta (${data.totalKb}), no servidor do jogo. ` +
          "No aparelho novo, entre com a mesma conta e toque em Restaurar da conta. " +
          "Só desinstale depois de ver esta mensagem.",
      );
    } catch {
      setMessage(
        "Não consegui guardar o backup na conta. Confira a internet e tente de novo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onRestoreFromAccount() {
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/backup");
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        payload?: string;
        kind?: string;
        checksum?: string;
        updatedAt?: string;
      } | null;
      if (!res.ok || !body?.ok || !body.payload || !body.checksum) {
        setMessage(
          body?.error ?? "Não consegui buscar o backup da conta.",
        );
        return;
      }
      const when = body.updatedAt
        ? new Date(body.updatedAt).toLocaleString("pt-BR")
        : "";
      if (
        !window.confirm(
          CONFIRM_TEXT + (when ? `\n\nBackup guardado em: ${when}` : ""),
        )
      ) {
        setMessage("Restauração cancelada.");
        return;
      }
      const result = await restoreFromBackupPayload(
        body.payload,
        body.kind ?? "g",
        body.checksum,
      );
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setMessage("Backup restaurado. Recarregando…");
      window.location.reload();
    } catch {
      setMessage("Não consegui buscar o backup da conta. Confira a internet.");
    } finally {
      setBusy(false);
    }
  }

  async function onExport() {
    setMessage(null);
    setBusy(true);
    try {
      const backup = buildBackupObject();
      const json = backupToJsonString(backup);
      const name = defaultBackupFilename();
      const result = await shareBackupFile(json, name);
      if (result === "shared") {
        setMessage("Backup compartilhado.");
      } else if (result === "downloaded") {
        setMessage(
          "Download iniciado: " +
            name +
            ". Se o arquivo não aparecer no aparelho (comum no app), use Exportar como texto.",
        );
      } else {
        setMessage(
          "Compartilhamento cancelado. Use Exportar de novo ou Exportar como texto.",
        );
      }
    } catch (e) {
      setMessage(
        e instanceof Error ? `Erro ao exportar: ${e.message}` : "Erro ao exportar.",
      );
    } finally {
      setBusy(false);
    }
  }

  function onExportText() {
    setMessage(null);
    setExportText(backupToCompactJsonString(buildBackupObject()));
  }

  async function onExportParts() {
    setMessage(null);
    setBusy(true);
    try {
      setExportParts(await backupToParts(buildBackupObject()));
      setCopiedParts(new Set());
    } catch (e) {
      setMessage(
        e instanceof Error ? `Erro ao exportar: ${e.message}` : "Erro ao exportar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onCopyPart(index: number) {
    if (!exportParts) return;
    try {
      await navigator.clipboard.writeText(exportParts.parts[index]);
    } catch {
      setMessage(
        "Não consegui copiar automaticamente. Segure o dedo no texto da parte e toque em Copiar.",
      );
      return;
    }
    setCopiedParts((prev) => new Set(prev).add(index));
    setMessage(
      `Parte ${index + 1} de ${exportParts.parts.length} copiada. Cole no WhatsApp pra você mesmo (ou e-mail/bloco de notas) e volte para a próxima.`,
    );
  }

  async function onCopyExportText() {
    if (!exportText) return;
    try {
      await navigator.clipboard.writeText(exportText);
      setMessage(
        `Backup copiado (${backupTextSizeKb(exportText)}). Cole num lugar seguro, ex.: WhatsApp pra você mesmo.`,
      );
      return;
    } catch {
      // sem área de transferência: seleciona para copiar na mão
    }
    const el = exportTextRef.current;
    if (el) {
      el.focus();
      el.select();
      try {
        if (document.execCommand("copy")) {
          setMessage(
            `Backup copiado (${backupTextSizeKb(exportText)}). Cole num lugar seguro, ex.: WhatsApp pra você mesmo.`,
          );
          return;
        }
      } catch {
        // cai para a seleção manual abaixo
      }
    }
    setMessage(
      "Texto selecionado: segure o dedo nele e toque em Copiar. Confira se copiou inteiro.",
    );
  }

  function onPickImport() {
    setMessage(null);
    inputRef.current?.click();
  }

  async function onFileSelected(file: File | null) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setMessage("Arquivo inválido: não é um JSON legível.");
        return;
      }

      const check = validateBackupPayload(parsed);
      if (!check.ok) {
        setMessage(check.error);
        return;
      }

      if (!window.confirm(CONFIRM_TEXT)) {
        setMessage("Importação cancelada.");
        return;
      }

      const result = restoreFromBackupObject(parsed);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }

      setMessage("Backup restaurado. Recarregando…");
      window.location.reload();
    } catch (e) {
      setMessage(
        e instanceof Error ? `Erro ao importar: ${e.message}` : "Erro ao importar.",
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function onRestorePastedText() {
    setMessage(null);
    const combined = [importedPartsText, importText]
      .filter((t) => t.trim())
      .join("\n");
    const partsStatus = readBackupParts(combined);
    if (partsStatus.state !== "none") {
      if (partsStatus.state === "partial") {
        setImportedPartsText(combined);
        setImportText("");
        setMessage(
          `Partes recebidas: ${partsStatus.received.join(", ")}. Faltam: ${partsStatus.missing.join(", ")} (de ${partsStatus.total}). Cole a próxima parte.`,
        );
        return;
      }
      if (partsStatus.state === "error") {
        setMessage(partsStatus.error);
        return;
      }
      if (!window.confirm(CONFIRM_TEXT)) {
        setMessage("Importação cancelada.");
        return;
      }
      const result = await restoreFromBackupParts(combined);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setMessage("Backup restaurado. Recarregando…");
      window.location.reload();
      return;
    }
    const check = parseBackupText(importText);
    if (!check.ok) {
      setMessage(check.error);
      return;
    }
    if (!window.confirm(CONFIRM_TEXT)) {
      setMessage("Importação cancelada.");
      return;
    }
    const result = restoreFromBackupText(importText);
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    setMessage("Backup restaurado. Recarregando…");
    window.location.reload();
  }

  const btnSize = variant === "compact" ? "sm" : "default";
  const textAreaClass =
    "mt-2 w-full rounded-md border border-line bg-raised/40 p-2 text-[10px] leading-tight break-all";

  const body = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => onFileSelected(e.target.files?.[0] ?? null)}
      />
      <div
        className={
          variant === "compact"
            ? "flex flex-wrap gap-2"
            : "flex flex-col gap-2 sm:flex-row sm:flex-wrap"
        }
      >
        <Button
          type="button"
          size={btnSize}
          variant="secondary"
          disabled={busy}
          onClick={() => void onSaveToAccount()}
        >
          Guardar backup na conta
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="outline"
          disabled={busy}
          onClick={() => void onRestoreFromAccount()}
        >
          Restaurar da conta
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="secondary"
          disabled={busy}
          onClick={() => void onExportParts()}
        >
          Exportar em partes
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="secondary"
          disabled={busy}
          onClick={() => void onExport()}
        >
          Exportar backup
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="secondary"
          disabled={busy}
          onClick={onExportText}
        >
          Exportar como texto
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="outline"
          disabled={busy}
          onClick={onPickImport}
        >
          Importar backup
        </Button>
        <Button
          type="button"
          size={btnSize}
          variant="outline"
          disabled={busy}
          onClick={() => {
            setMessage(null);
            setImportOpen((v) => !v);
          }}
        >
          Colar backup
        </Button>
      </div>

      {exportParts !== null && (
        <div className="mt-3">
          <p className="text-xs text-muted">
            Backup comprimido em {exportParts.parts.length}{" "}
            {exportParts.parts.length === 1 ? "parte" : "partes"} (
            {exportParts.totalKb} no total). Copie uma parte por vez e cole
            fora do app (WhatsApp pra você mesmo, e-mail ou bloco de notas).
            Copiadas: {copiedParts.size}/{exportParts.parts.length}.
          </p>
          <div className="mt-2 flex flex-col gap-2">
            {exportParts.parts.map((part, index) => (
              <div key={index}>
                <Button
                  type="button"
                  size={btnSize}
                  variant="secondary"
                  className="w-full sm:w-auto"
                  onClick={() => void onCopyPart(index)}
                >
                  {copiedParts.has(index) ? "✓ " : ""}Copiar parte {index + 1}/
                  {exportParts.parts.length}
                </Button>
                <textarea
                  readOnly
                  rows={3}
                  value={part}
                  onFocus={(e) => e.currentTarget.select()}
                  className={textAreaClass}
                  aria-label={`Parte ${index + 1} do backup`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {exportText !== null && (
        <div className="mt-3">
          <p className="text-xs text-muted">
            Backup em texto ({backupTextSizeKb(exportText)}). Copie e guarde
            fora do app.
          </p>
          <textarea
            ref={exportTextRef}
            readOnly
            rows={6}
            value={exportText}
            onFocus={(e) => e.currentTarget.select()}
            className={textAreaClass}
            aria-label="Texto do backup para copiar"
          />
          <Button
            type="button"
            size={btnSize}
            variant="secondary"
            className="mt-2 w-full sm:w-auto"
            onClick={() => void onCopyExportText()}
          >
            Copiar backup
          </Button>
        </div>
      )}

      {importOpen && (
        <div className="mt-3">
          <p className="text-xs text-muted">
            Cole aqui uma parte do backup (ou o texto inteiro antigo) e toque
            em Restaurar. Se faltar parte, ele avisa qual.
          </p>
          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Cole o texto do backup…"
            className={textAreaClass}
            aria-label="Colar texto do backup"
          />
          <Button
            type="button"
            size={btnSize}
            variant="secondary"
            className="mt-2 w-full sm:w-auto"
            disabled={busy || !importText.trim()}
            onClick={() => void onRestorePastedText()}
          >
            Restaurar texto colado
          </Button>
        </div>
      )}

      {message && (
        <p className="mt-2 text-xs text-muted" role="status">
          {message}
        </p>
      )}
    </>
  );

  if (variant === "compact") {
    return <div className={className}>{body}</div>;
  }

  if (variant === "discreet") {
    return (
      <details className={className}>
        <summary className="cursor-pointer text-xs text-muted underline-offset-4 hover:underline">
          Backup
        </summary>
        <div className="mt-2">{body}</div>
      </details>
    );
  }

  return (
    <div
      className={
        "rounded-md border border-line bg-raised/40 p-4 " + (className ?? "")
      }
    >
      <p className="font-medium">Backup local</p>
      <p className="mt-1 text-xs text-muted">
        Exporta o salvamento da mesa e os comandos de skill personalizados.
        Não altera login nem sessão. Para trocar de aparelho ou reinstalar,
        use Guardar backup na conta: o backup fica no servidor do jogo,
        ligado à sua conta, e volta com Restaurar da conta.
      </p>
      <div className="mt-3">{body}</div>
    </div>
  );
}
