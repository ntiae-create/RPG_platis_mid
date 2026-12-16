import { getSessionUser } from "@/lib/auth/verify.server";
import { getSql } from "@/lib/db";

/**
 * Backup do save guardado na conta do jogador, no servidor do próprio jogo.
 *
 * O payload chega comprimido (gzip) em base64, gerado no cliente — o mesmo
 * formato das "partes" copiáveis, só que inteiro de uma vez pela rede.
 * Existe porque o save real pode passar de 300 mil caracteres (retratos
 * personalizados em data URI) e copiar isso em partes no celular é inviável,
 * e baixar arquivo não funciona no WebView do APK.
 *
 * Só o dono da conta lê/escreve o próprio backup (sessão Better Auth).
 */

const MAX_PAYLOAD_CHARS = 8_000_000; // ~6 MB de save comprimido, folga ampla

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function handleCloudBackup(request: Request): Promise<Response> {
  const user = await getSessionUser().catch(() => null);
  if (!user) {
    return json(
      { ok: false, error: "Entre na sua conta para usar o backup na conta." },
      401,
    );
  }

  const sql = await getSql();

  if (request.method === "POST") {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "Pedido inválido." }, 400);
    }
    const data = body as Record<string, unknown>;
    const payload = typeof data.payload === "string" ? data.payload : "";
    const kind = data.kind === "z" ? "z" : "g";
    const checksum = typeof data.checksum === "string" ? data.checksum : "";
    if (
      !payload ||
      payload.length > MAX_PAYLOAD_CHARS ||
      !/^[A-Za-z0-9+/=]+$/.test(payload) ||
      !/^[0-9a-f]{8}$/.test(checksum)
    ) {
      return json({ ok: false, error: "Backup inválido ou grande demais." }, 400);
    }
    await sql`
      insert into user_backups (user_id, payload, kind, checksum, size_chars, updated_at)
      values (${user.id}, ${payload}, ${kind}, ${checksum}, ${payload.length}, current_timestamp)
      on conflict (user_id) do update set
        payload = excluded.payload,
        kind = excluded.kind,
        checksum = excluded.checksum,
        size_chars = excluded.size_chars,
        updated_at = current_timestamp
    `;
    return json({ ok: true, sizeChars: payload.length });
  }

  if (request.method === "GET") {
    const rows = await sql<{
      payload: string;
      kind: string;
      checksum: string;
      size_chars: number;
      updated_at: string;
    }>`
      select payload, kind, checksum, size_chars, updated_at
      from user_backups
      where user_id = ${user.id}
    `;
    if (rows.length === 0) {
      return json(
        { ok: false, error: "Nenhum backup guardado nesta conta ainda." },
        404,
      );
    }
    const row = rows[0];
    return json({
      ok: true,
      payload: row.payload,
      kind: row.kind,
      checksum: row.checksum,
      sizeChars: row.size_chars,
      updatedAt: row.updated_at,
    });
  }

  return json({ ok: false, error: "Método não suportado." }, 405);
}
