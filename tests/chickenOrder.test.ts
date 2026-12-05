import test from "node:test";
import assert from "node:assert/strict";
import { validateOrder, orderLineText, monthTotals, shortDate, kgOf, splitByStatus } from "../lib/chickenOrder";

const ok = { bags: 6, pickup_date: "2026-12-05", pickup_place: "ぼっけもん（直売所）" };

test("注文の確かめ：袋の数・日付・場所", () => {
  assert.equal(validateOrder(ok, "2026-12-04"), null);
  assert.match(validateOrder({ ...ok, bags: 0 }, "2026-12-04")!, /袋/);
  assert.match(validateOrder({ ...ok, bags: 13 }, "2026-12-04")!, /12袋まで/);
  assert.match(validateOrder({ ...ok, pickup_date: "2026-12-03" }, "2026-12-04")!, /過ぎて/);
  assert.match(validateOrder({ ...ok, pickup_place: "家" }, "2026-12-04")!, /場所/);
});

test("1袋＝2kg、日付は曜日つき", () => {
  assert.equal(kgOf(12), 24);
  assert.equal(shortDate("2026-12-05"), "12/5（土）");
});

test("LINEの知らせに袋・kg・受け取りが入る", () => {
  const t = orderLineText({ ...ok, purpose: "本部イベント" });
  assert.match(t, /6袋（12kg・約180本）/);
  assert.match(t, /12\/5（土） ぼっけもん/);
  assert.match(t, /本部イベント/);
});

test("月の合計：取り消しと本部イベントは差額から外す", () => {
  const rows = [
    { bags: 10, status: "受け取り済み" as const, purpose: "通常", pickup_date: "2026-12-03" },
    { bags: 6, status: "注文済み" as const, purpose: "本部イベント", pickup_date: "2026-12-10" },
    { bags: 4, status: "取り消し" as const, purpose: "通常", pickup_date: "2026-12-11" },
    { bags: 5, status: "受け取り済み" as const, purpose: "通常", pickup_date: "2026-11-30" },
  ];
  const t = monthTotals(rows, "2026-12");
  assert.equal(t.kg, 32);
  assert.equal(t.eventKg, 12);
  assert.equal(t.fcKg, 20);
  assert.equal(t.margin, 3200);
});

test("一覧：注文待ちは受け取り日の早い順、注文済みは新しい順、取り消しは出さない", () => {
  const rows = [
    { id: "a", status: "依頼", pickup_date: "2026-12-09" },
    { id: "b", status: "依頼", pickup_date: "2026-12-06" },
    { id: "c", status: "注文済み", pickup_date: "2026-12-03" },
    { id: "d", status: "受け取り済み", pickup_date: "2026-12-05" },
    { id: "e", status: "取り消し", pickup_date: "2026-12-07" },
  ];
  const { pending, ordered } = splitByStatus(rows);
  assert.deepEqual(pending.map((r) => r.id), ["b", "a"]);
  assert.deepEqual(ordered.map((r) => r.id), ["d", "c"]);
});
