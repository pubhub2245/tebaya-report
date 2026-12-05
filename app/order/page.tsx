"use client";

/**
 * 手羽先の注文（加盟店＝ゆうやさん用・2026-12-04）。
 * 押すのは「袋の数」「受け取る日」「受け取る場所」「注文する」だけ。
 * 注文はスタッフLINEに出て、じゅんがエビス商事に電話で注文する。決まりは lib/chickenOrder.ts。
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { TebayaOnlyBlock } from "@/app/components/TebayaOnlyGate";
import { KG_PER_BAG, MAX_BAGS, PICKUP_PLACES, PIECES_PER_KG, shortDate, splitByStatus } from "@/lib/chickenOrder";
import { readOwnerDevice } from "@/lib/keiri/outreach";

const ADMIN_PASSWORD = process.env.NEXT_PUBLIC_ADMIN_PASSWORD ?? "";

type Order = { id: string; bags: number; pickup_date: string; pickup_place: string; purpose: string | null; status: string };

function ymd(offsetDays: number): string {
  return new Date(Date.now() + 9 * 3600 * 1000 + offsetDays * 86400 * 1000).toISOString().slice(0, 10);
}

export default function OrderPage() {
  const [bags, setBags] = useState(6);
  const [day, setDay] = useState(ymd(1));
  const [place, setPlace] = useState<string>(PICKUP_PLACES[0]);
  const [isEvent, setIsEvent] = useState(false);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"edit" | "sending" | "done">("edit");
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  // じゅんの端末（管理者パスワードを入れたことがある端末）にだけ「注文済みにする」ボタンを出す
  const [owner, setOwner] = useState(false);
  const [marking, setMarking] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/chicken-orders", { cache: "no-store" });
      const json = await res.json();
      setOrders(json.orders ?? []);
    } catch {
      setOrders([]);
    }
  };
  useEffect(() => {
    load();
    setOwner(readOwnerDevice());
  }, []);

  const mark = async (id: string, status: "注文済み" | "受け取り済み" | "取り消し") => {
    setMarking(id);
    try {
      const res = await fetch("/api/chicken-orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", authorization: `Bearer ${ADMIN_PASSWORD}` },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || "印をつけられませんでした");
      }
      await load();
    } finally {
      setMarking(null);
    }
  };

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

        {orders === null ? (
          <p className="mt-8 text-sm text-stone-400">読み込み中…</p>
        ) : (
          (() => {
            const { pending, ordered } = splitByStatus(orders);
            const row = (o: Order, done: boolean) => (
              <li key={o.id} className={`rounded-xl border px-3 py-2 text-sm ${done ? "bg-white border-stone-200" : "bg-orange-50 border-orange-300"}`}>
                <span className="font-bold">{shortDate(o.pickup_date)}</span> {o.bags}袋（{o.bags * KG_PER_BAG}kg）
                {o.purpose === "本部イベント" && <span className="ml-1 text-orange-600">本部イベント</span>}
                <span className="block text-stone-500">{o.pickup_place}{o.status === "受け取り済み" ? "／受け取り済み" : ""}</span>
                {owner && !done && (
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => mark(o.id, "注文済み")}
                      disabled={marking === o.id}
                      className="flex-1 h-11 rounded-lg bg-orange-500 active:bg-orange-700 text-white font-bold disabled:opacity-50"
                    >
                      ✅ 注文済みにする
                    </button>
                    <button
                      onClick={() => mark(o.id, "取り消し")}
                      disabled={marking === o.id}
                      className="h-11 px-3 rounded-lg border border-stone-300 text-stone-600"
                    >
                      取り消し
                    </button>
                  </div>
                )}
                {owner && o.status === "注文済み" && (
                  <button
                    onClick={() => mark(o.id, "受け取り済み")}
                    disabled={marking === o.id}
                    className="mt-2 w-full h-10 rounded-lg border-2 border-green-500 text-green-700 font-bold disabled:opacity-50"
                  >
                    受け取った
                  </button>
                )}
              </li>
            );
            return (
              <>
                <section className="mt-8">
                  <p className="font-bold text-stone-700 mb-2">⏳ まだエビス商事に注文していない（{pending.length}件）</p>
                  {pending.length === 0 ? <p className="text-sm text-stone-400">ありません</p> : <ul className="space-y-2">{pending.map((o) => row(o, false))}</ul>}
                </section>
                <section className="mt-6">
                  <p className="font-bold text-stone-700 mb-2">✅ 注文済み（{ordered.length}件）</p>
                  {ordered.length === 0 ? <p className="text-sm text-stone-400">ありません</p> : <ul className="space-y-2">{ordered.slice(0, 10).map((o) => row(o, true))}</ul>}
                </section>
              </>
            );
          })()
        )}
      </main>
    </TebayaOnlyBlock>
  );
}
