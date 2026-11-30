-- 「手羽屋業務連絡」Bot あての依頼（@手羽屋業務連絡 …）を Claude が受け持つための棚（2026-11-30）
-- 書き込むのは LINE の受け口（service_role）と、定期で動く Claude だけ。ブラウザからは読ませない（ポリシー無し）
create table if not exists public.claude_requests (
  id uuid primary key default gen_random_uuid(),
  group_id text not null,
  line_message_id text unique,
  user_id text,
  display_name text,
  text text not null,
  -- new=まだ見ていない / waiting=依頼した人の返事待ち / doing=作業中 / done=済み / declined=やらない
  status text not null default 'new' check (status in ('new','waiting','doing','done','declined')),
  answer text,              -- グループに届ける返事（Claude が書く）
  answered_at timestamptz,
  answer_delivered_at timestamptz,
  note text,                -- Claude の作業メモ（PR番号など。グループには出さない）
  created_at timestamptz not null default now()
);
create index if not exists claude_requests_status_idx on public.claude_requests (status, created_at);
alter table public.claude_requests enable row level security;
comment on table public.claude_requests is 'スタッフLINEグループで Bot（手羽屋業務連絡）あてに来た依頼。定期の Claude が対応し、answer に返事を書くと次の発言時に reply で届く（/api/line/claude-answers で push も可）。';
