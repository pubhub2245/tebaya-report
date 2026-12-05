/**
 * 手羽先の注文（2026-12-04 じゅん決定）。
 *
 * ■ やさしい説明
 *   ゆうやさん（加盟店）の手羽先の注文は、このアプリからだけ受ける。
 *   ゆうやさんがアプリで注文 → スタッフのLINEに知らせが出る → じゅんがエビス商事に電話で注文する。
 *   エビス商事には「手羽屋の注文は本部（じゅん）からだけ受けてください」と伝える。
 *   こうすると、仕入れた量がすべてアプリに残り、月末の手羽先の差額（1kg 160円）も
 *   この記録から出せる。売上と見比べて、仕入れに対して売れた本数が少なすぎないかも分かる。
 *
 * ★ 計算はこの1か所だけ（tests/chickenOrder.test.ts）。
 */

/** 1袋＝2kg＝30本（エビス商事の袋） */
export const KG_PER_BAG = 2;
export const PIECES_PER_KG = 15;
/** 1回の注文は12袋まで（調理マニュアル） */
export const MAX_BAGS = 12;
/** 加盟店に譲る値段と仕入れ値の差（1kgあたり・税込・契約第5条） */
export const MARGIN_PER_KG = 160;

export const PICKUP_PLACES = ["ぼっけもん（直売所）", "豊満の工場"] as const;
export type PickupPlace = (typeof PICKUP_PLACES)[number];

export const ORDER_STATUSES = ["依頼", "注文済み", "受け取り済み", "取り消し"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type ChickenOrderInput = {
  bags: number;
  pickup_date: string; // YYYY-MM-DD
  pickup_place: string;
  purpose?: string; // 通常 / 本部イベント
  note?: string;
};

export type ChickenOrderRow = ChickenOrderInput & {
  id: string;
  created_at: string;
  status: OrderStatus;
  ordered_by: string;
};

/** 注文の中身を確かめる。問題があれば理由（やさしい日本語）を返す */
export function validateOrder(o: ChickenOrderInput, today: string): string | null {
  if (!Number.isInteger(o.bags) || o.bags < 1) return "袋の数を選んでください";
  if (o.bags > MAX_BAGS) return `1回の注文は${MAX_BAGS}袋までです`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.pickup_date)) return "受け取る日を選んでください";
  if (o.pickup_date < today) return "受け取る日が過ぎています";
  if (!(PICKUP_PLACES as readonly string[]).includes(o.pickup_place)) return "受け取る場所を選んでください";
  if (o.purpose && o.purpose !== "通常" && o.purpose !== "本部イベント") return "使いみちが分かりません";
  return null;
}

export function kgOf(bags: number): number {
  return bags * KG_PER_BAG;
}

/** 「12/5（金）」のような短い日付 */
export function shortDate(ymd: string): string {
  const [y, m, day] = ymd.split("-").map(Number);
  const w = ["日", "月", "火", "水", "木", "金", "土"][new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  return `${Number(m)}/${Number(day)}（${w}）`;
}

/** スタッフLINEに出す知らせ */
export function orderLineText(o: ChickenOrderInput, orderedBy = "ゆうや"): string {
  const lines = [
    `🐔 手羽先の注文（${orderedBy}さん）`,
    `${o.bags}袋（${kgOf(o.bags)}kg・約${kgOf(o.bags) * PIECES_PER_KG}本）`,
    `受け取り：${shortDate(o.pickup_date)} ${o.pickup_place}`,
  ];
  if (o.purpose === "本部イベント") lines.push("使いみち：本部イベント");
  if (o.note && o.note.trim()) lines.push(`メモ：${o.note.trim()}`);
  lines.push("→ じゅんさんがエビス商事に注文します（注文できたらアプリに印がつきます）");
  return lines.join("\n");
}

/** その月に受け取った（取り消しを除く）注文の合計。差額は加盟店の通常分だけ */
export function monthTotals(rows: Pick<ChickenOrderRow, "bags" | "status" | "purpose" | "pickup_date">[], month: string) {
  const live = rows.filter((r) => r.status !== "取り消し" && r.pickup_date.startsWith(month));
  const kg = live.reduce((s, r) => s + kgOf(r.bags), 0);
  const eventKg = live.filter((r) => r.purpose === "本部イベント").reduce((s, r) => s + kgOf(r.bags), 0);
  const fcKg = kg - eventKg;
  return { orders: live.length, kg, eventKg, fcKg, pieces: kg * PIECES_PER_KG, margin: fcKg * MARGIN_PER_KG };
}

/** 一覧の分け方：まだエビスに注文していない（依頼）／注文済み（注文済み・受け取り済み）。取り消しは出さない */
export function splitByStatus<T extends { status: string; pickup_date: string }>(rows: T[]) {
  const pending = rows.filter((r) => r.status === "依頼").sort((a, b) => a.pickup_date.localeCompare(b.pickup_date));
  const ordered = rows
    .filter((r) => r.status === "注文済み" || r.status === "受け取り済み")
    .sort((a, b) => b.pickup_date.localeCompare(a.pickup_date));
  return { pending, ordered };
}
