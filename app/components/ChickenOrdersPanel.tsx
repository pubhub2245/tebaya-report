"use client";

/**
 * 管理者ページ：手羽先の注文（2026-12-04）。
 * ゆうやさんがアプリで出した注文を見て、エビス商事に電話したら「注文した」、受け取ったら「受け取った」を押す。
 * 今月の合計kgと、加盟店の通常分の差額（1kg 160円）もここに出す。計算は lib/chickenOrder.ts。
 */

import { useCallback, useEffect, useState } from "react";
import { KG_PER_BAG, monthTotals, shortDate, type OrderStatus } from "@/lib/chickenOrder";

const REQUIRED = process.env.NEXT_PUBLIC_ADMIN_PASSWORD ?? "";

type Order = { id: string; bags: number; pickup_date: string; pickup_place: string; purpose: string | null; note: string | null; status: OrderStatus; created_at: string };

export default function ChickenOrdersPanel() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const month = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/chicken-orders", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "読めませんでした");
      setOrders(json.orders);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const mark = async (id: string, status: OrderStatus) => {
    setError(null);
    const res = await fetch("/api/chicken-orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", authorization: `Bearer ${REQUIRED}` },
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) setError(json.error || "印をつけられませんでした");
    load();
  };

  const t = orders ? monthTotals(orders.map((o) => ({ ...o, purpose: o.purpose ?? "通常" })), month) : null;

  return (
    <section aria-label="手羽先の注文" className="bg-white rounded-2xl border border-stone-200 p-4 mb-6">
      <h2 className="text-lg font-bold mb-1">🐔 手羽先の注文</h2>
      <p className="text-xs text-stone-500 mb-3">ゆうやさんの注文はアプリからだけ。エビス商事に電話したら「注文した」、受け取ったら「受け取った」を押してください。</p>
      {t && (
        <p className="text-sm mb-3">
          今月（{month}）：{t.orders}件・{t.kg}kg（約{t.pieces}本）／本部イベント{t.eventKg}kg／差額の対象{t.fcKg}kg × 160円 ＝ <b>{t.margin.toLocaleString()}円</b>
        </p>
      )}
      {error && <p className="text-red-600 text-sm mb-2">{error}</p>}
      {orders === null ? (
        <p className="text-sm text-stone-400">読み込み中…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-stone-400">まだ注文はありません</p>
      ) : (
        <ul className="space-y-2">
          {orders.slice(0, 15).map((o) => (
            <li key={o.id} className={`rounded-xl border px-3 py-2 text-sm ${o.status === "依頼" ? "border-orange-400 bg-orange-50" : "border-stone-200"}`}>
              <div>
                <b>{shortDate(o.pickup_date)}</b> {o.bags}袋（{o.bags * KG_PER_BAG}kg）{o.pickup_place}
                {o.purpose === "本部イベント" && <span className="ml-1 text-orange-600">本部イベント</span>}
                <span className="ml-2 text-stone-500">［{o.status}］</span>
              </div>
              {o.note && <div className="text-stone-500">メモ：{o.note}</div>}
              <div className="flex gap-2 mt-1">
                {o.status === "依頼" && (
                  <button onClick={() => mark(o.id, "注文済み")} className="px-3 py-1 rounded-lg bg-orange-500 text-white font-bold">エビスに注文した</button>
                )}
                {o.status === "注文済み" && (
                  <button onClick={() => mark(o.id, "受け取り済み")} className="px-3 py-1 rounded-lg bg-green-600 text-white font-bold">受け取った</button>
                )}
                {(o.status === "依頼" || o.status === "注文済み") && (
                  <button onClick={() => mark(o.id, "取り消し")} className="px-3 py-1 rounded-lg border border-stone-300 text-stone-600">取り消し</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
