"use client";

/**
 * 手羽先の注文（加盟店＝ゆうやさん用・2026-12-04）。
 * 押すのは「袋の数」「受け取る日」「受け取る場所」「注文する」だけ。
 * 注文はスタッフLINEに出て、じゅんがエビス商事に電話で注文する。決まりは lib/chickenOrder.ts。
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { TebayaOnlyBlock } from "@/app/components/TebayaOnlyGate";
import { KG_PER_BAG, MAX_BAGS, PICKUP_PLACES, PIECES_PER_KG, shortDate } from "@/lib/chickenOrder";

type Order = { id: string; bags: number; pickup_date: string; pickup_place: string; purpose: string | null; status: string };

function ymd(offsetDays: number): string {
  return new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000).toISOString().slice(0, 10);
}

const STATUS_LABEL: Record<string, string> = {
  依頼: "じゅんさんの注文待ち",
  注文済み: "エビス商事に注文済み",
  受け取り済み: "受け取り済み",
  取り消し: "取り消し",
};

export default function OrderPage() {
  const [bags, setBags] = useState(6);
  const [day, setDay] = useState(ymd(1));
  const [place, setPlace] = useState<string>(PICKUP_PLACES[0]);
  const [isEvent, setIsEvent] = useState(false);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"edit" | "sending" | "done">("edit");
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/chicken-orders", { cache: "no-store" });
      const json = await res.json();
      setOrders((json.orders ?? []).slice(0, 8));
    } catch {
      setOrders([]);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const send = async () => {
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/chicken-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bags, pickup_date: day, pickup_place: place, purpose: isEvent ? "本部イベント" : "通常", note }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "注文できませんでした");
      setState("done");
      load();
    } catch (e: any) {
      setError(e.message);
      setState("edit");
    }
  };

  const kg = bags * KG_PER_BAG;
  const dayChoices = [
    { label: "明日", value: ymd(1) },
    { label: "あさって", value: ymd(2) },
    { label: "しあさって", value: ymd(3) },
  ];

  return (
    <TebayaOnlyBlock>
      <main className="max-w-md mx-auto px-4 py-6 min-h-screen">
        <Link href="/" className="text-sm text-stone-500 underline">← トップへ</Link>
        <h1 className="text-2xl font-bold text-stone-800 mt-3 mb-1">🐔 手羽先を注文する</h1>
        <p className="text-sm text-stone-500 mb-5">注文はじゅんさんに届き、じゅんさんがエビス商事に注文します。エビス商事に直接は注文しないでください。</p>

        {state === "done" ? (
          <div className="rounded-2xl bg-green-50 border-2 border-green-300 p-5 text-center">
            <p className="text-2xl font-bold text-green-700 mb-2">✅ 注文を送りました</p>
            <p className="text-stone-700">{bags}袋（{kg}kg）／{shortDate(day)} {place}</p>
            <p className="text-sm text-stone-500 mt-2">エビス商事に注文できたら、下の一覧に「注文済み」と出ます。</p>
            <button onClick={() => setState("edit")} className="mt-4 underline text-stone-600">もう1件注文する</button>
          </div>
        ) : (
          <div className="space-y-6">
            <section>
              <p className="font-bold text-stone-700 mb-2">何袋？（1袋＝2kg＝約30本）</p>
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: MAX_BAGS }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    onClick={() => setBags(n)}
                    className={`h-14 rounded-xl text-xl font-bold border-2 ${bags === n ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-stone-200 text-stone-700"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-center text-stone-600 mt-2">{kg}kg・約{kg * PIECES_PER_KG}本</p>
            </section>

            <section>
              <p className="font-bold text-stone-700 mb-2">受け取る日</p>
              <div className="grid grid-cols-3 gap-2">
                {dayChoices.map((c) => (
                  <button
                    key={c.value}
                    onClick={() => setDay(c.value)}
                    className={`h-14 rounded-xl font-bold border-2 ${day === c.value ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-stone-200 text-stone-700"}`}
                  >
                    {c.label}
                    <span className="block text-xs font-normal">{shortDate(c.value)}</span>
                  </button>
                ))}
              </div>
              <label className="block text-sm text-stone-500 mt-2">
                ほかの日：
                <input type="date" min={ymd(0)} value={day} onChange={(e) => setDay(e.target.value)} className="ml-2 border rounded px-2 py-1" />
              </label>
            </section>

            <section>
              <p className="font-bold text-stone-700 mb-2">受け取る場所</p>
              <div className="grid grid-cols-2 gap-2">
                {PICKUP_PLACES.map((p) => (
                  <button
                    key={p}
                    onClick={() => setPlace(p)}
                    className={`h-14 rounded-xl font-bold border-2 ${place === p ? "bg-orange-500 border-orange-500 text-white" : "bg-white border-stone-200 text-stone-700"}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <p className="text-xs text-stone-400 mt-1">土曜日は工場で受け取りのみ</p>
            </section>

            <section className="space-y-2">
              <label className="flex items-center gap-2 text-stone-700">
                <input type="checkbox" checked={isEvent} onChange={(e) => setIsEvent(e.target.checked)} className="w-5 h-5" />
                本部イベント用の注文
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="メモ（なくてOK）"
                className="w-full border-2 border-stone-200 rounded-xl px-3 py-2"
              />
            </section>

            {error && <p className="text-red-600 font-bold">{error}</p>}
            <button
              onClick={send}
              disabled={state === "sending"}
              className="w-full h-16 rounded-2xl bg-orange-500 active:bg-orange-700 text-white text-2xl font-bold shadow-lg disabled:opacity-50"
            >
              {state === "sending" ? "送っています…" : "注文する"}
            </button>
          </div>
        )}

        <section className="mt-8">
          <p className="font-bold text-stone-700 mb-2">最近の注文</p>
          {orders === null ? (
            <p className="text-sm text-stone-400">読み込み中…</p>
          ) : orders.length === 0 ? (
            <p className="text-sm text-stone-400">まだありません</p>
          ) : (
            <ul className="space-y-2">
              {orders.map((o) => (
                <li key={o.id} className="rounded-xl bg-white border border-stone-200 px-3 py-2 text-sm">
                  <span className="font-bold">{shortDate(o.pickup_date)}</span> {o.bags}袋（{o.bags * KG_PER_BAG}kg）
                  {o.purpose === "本部イベント" && <span className="ml-1 text-orange-600">本部イベント</span>}
                  <span className="block text-stone-500">{o.pickup_place}／{STATUS_LABEL[o.status] ?? o.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </TebayaOnlyBlock>
  );
}
