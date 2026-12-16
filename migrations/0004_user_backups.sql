-- =========================================================
-- PLATIS — BACKUP DO SAVE NA CONTA
-- Um backup por usuário (o mais recente), payload comprimido
-- em base64 gerado no cliente. Serve para trocar de aparelho
-- / reinstalar o APK sem copiar texto na mão.
-- =========================================================

create table if not exists user_backups (
  user_id text primary key references "user" ("id") on delete cascade,
  payload text not null,
  kind text not null default 'g' check (kind in ('g', 'z')),
  checksum text not null,
  size_chars integer not null check (size_chars > 0),
  updated_at timestamptz not null default current_timestamp
);
