-- 手羽先の注文（2026-12-04 じゅん決定）。加盟店（ゆうやさん）の注文はアプリからだけ受け、じゅんがエビス商事へ注文する
create table if not exists public.chicken_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ordered_by text not null default 'ゆうや',
  bags integer not null check (bags between 1 and 12),       -- 1袋＝2kg＝約30本
  pickup_date date not null,
  pickup_place text not null,
  purpose text not null default '通常' check (purpose in ('通常','本部イベント')),
  note text,
  status text not null default '依頼' check (status in ('依頼','注文済み','受け取り済み','取り消し')),
  ordered_at timestamptz,
  received_at timestamptz
);
create index if not exists chicken_orders_pickup_idx on public.chicken_orders (pickup_date desc);
alter table public.chicken_orders enable row level security;
drop policy if exists "chicken_orders_all_public" on public.chicken_orders;
create policy "chicken_orders_all_public" on public.chicken_orders for all using (true) with check (true);
comment on table public.chicken_orders is '手羽先の注文。加盟店の注文はアプリからだけ（/order）。じゅんがエビス商事へ注文し、管理者ページで注文済み・受け取り済みの印をつける。差額（1kg160円）の元になる。';
