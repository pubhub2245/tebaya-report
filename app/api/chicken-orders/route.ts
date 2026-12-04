import { NextRequest, NextResponse } from "next/server";
import { serverClient, serviceClientOrNull } from "@/lib/supabaseServer";
import { sendLineGroupMessage } from "@/lib/line/sendMessage";
import { ORDER_STATUSES, orderLineText, validateOrder, type ChickenOrderInput } from "@/lib/chickenOrder";

/**
 * 手羽先の注文（2026-12-04）。
 * GET  … 直近の注文（加盟店の画面・管理者ページの両方で使う）
 * POST … 加盟店が注文する → 棚 chicken_orders に入れて、スタッフLINEに知らせる
 * PATCH … 管理者だけ：「エビスに注文した」「受け取った」「取り消し」の印をつける
 * 決まり・計算は lib/chickenOrder.ts。
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function db() {
  return serviceClientOrNull({ fresh: true }) ?? serverClient({ fresh: true });
}

function todayJst(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function isAdmin(req: NextRequest): boolean {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, "").trim();
  if (!token) return false;
  const required = process.env.NEXT_PUBLIC_ADMIN_PASSWORD;
  return (
    (!!required && token === required) ||
    (!!process.env.ADMIN_PASSWORD && token === process.env.ADMIN_PASSWORD) ||
    (!!process.env.CRON_SECRET && token === process.env.CRON_SECRET)
  );
}

export async function GET() {
  const { data, error } = await db()
    .from("chicken_orders")
    .select("id, created_at, ordered_by, bags, pickup_date, pickup_place, purpose, note, status")
    .order("pickup_date", { ascending: false })
    .limit(60);
  if (error) return NextResponse.json({ error: "注文を読めませんでした" }, { status: 500 });
  return NextResponse.json({ orders: data ?? [] });
}

export async function POST(req: NextRequest) {
  let body: ChickenOrderInput;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "中身が読めません" }, { status: 400 });
  }
  const input: ChickenOrderInput = {
    bags: Number(body.bags),
    pickup_date: String(body.pickup_date ?? ""),
    pickup_place: String(body.pickup_place ?? ""),
    purpose: body.purpose === "本部イベント" ? "本部イベント" : "通常",
    note: typeof body.note === "string" ? body.note.slice(0, 200) : "",
  };
  const problem = validateOrder(input, todayJst());
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const { data, error } = await db()
    .from("chicken_orders")
    .insert({ ...input, ordered_by: "ゆうや", status: "依頼" })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: "注文を保存できませんでした" }, { status: 500 });

  // 知らせが送れなくても注文は残す（管理者ページに出る）
  let notified = false;
  try {
    notified = await sendLineGroupMessage(orderLineText(input));
  } catch {
    notified = false;
  }
  return NextResponse.json({ ok: true, id: data?.id, notified });
}

export async function PATCH(req: NextRequest) {
  if (!isAdmin(req)) return NextResponse.json({ error: "管理者だけが使えます" }, { status: 401 });
  const { id, status } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !(ORDER_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "中身が分かりません" }, { status: 400 });
  }
  const stamp =
    status === "注文済み" ? { ordered_at: new Date().toISOString() } : status === "受け取り済み" ? { received_at: new Date().toISOString() } : {};
  const { error } = await db().from("chicken_orders").update({ status, ...stamp }).eq("id", id);
  if (error) return NextResponse.json({ error: "印をつけられませんでした" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
