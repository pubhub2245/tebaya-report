import { serverClient, serviceClientOrNull } from "@/lib/supabaseServer";
import { NextResponse } from "next/server";
import { messagingApi } from "@line/bot-sdk";
import { formatAnswers } from "@/lib/line/claudeRequests";

/**
 * Claude が棚（claude_requests）に書いた返事を、スタッフのLINEグループへ push で届ける（2026-11-30）。
 *
 * ■ やさしい説明
 *   ふだんは「次にだれかがグループで話したとき」に無料の reply で届く。
 *   待たずに届けたいとき、定期の Claude がこの入り口を開くと、まだ届いていない返事を送る。
 *   push は通数を使う。今月ぶんを使い切っていたら（429）送らずに待つ（reply で届く）。
 *
 * ★ 送るのは「倉庫に書かれた返事」だけ。外から本文は受け取らない
 *   （棚はブラウザから書けない＝ service_role だけが書ける）。
 * ★ 1回届けた返事は印がつき、二度と送らない。
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ ok: false, reason: "token_missing" });

  // 棚 claude_requests は鍵の決まり上 service_role しか読めないので、マスターキー側を先に使う
  const supabase = serviceClientOrNull({ fresh: true }) ?? serverClient({ fresh: true });
  const { data, error } = await supabase
    .from("claude_requests")
    .select("id, group_id, answer")
    .not("answer", "is", null)
    .is("answer_delivered_at", null)
    .order("answered_at", { ascending: true });
  if (error) return NextResponse.json({ ok: false, reason: "read_failed" });

  const rows = (data ?? []) as { id: string; group_id: string; answer: string }[];
  const byGroup = new Map<string, { id: string; answer: string }[]>();
  for (const r of rows) {
    if (!byGroup.has(r.group_id)) byGroup.set(r.group_id, []);
    byGroup.get(r.group_id)!.push({ id: r.id, answer: r.answer });
  }

  const client = new messagingApi.MessagingApiClient({ channelAccessToken: token });
  const results: { delivered: number; waiting: number; status: number | null }[] = [];
  for (const [groupId, list] of byGroup) {
    const text = formatAnswers(list);
    if (!text) continue;
    try {
      await client.pushMessage({ to: groupId, messages: [{ type: "text", text }] });
      await supabase
        .from("claude_requests")
        .update({ answer_delivered_at: new Date().toISOString() })
        .in("id", list.map((l) => l.id));
      results.push({ delivered: list.length, waiting: 0, status: null });
    } catch (err: any) {
      const status = typeof err?.status === "number" ? err.status : err?.statusCode ?? null;
      results.push({ delivered: 0, waiting: list.length, status });
    }
  }
  return NextResponse.json({ ok: true, pending: rows.length, results });
}
