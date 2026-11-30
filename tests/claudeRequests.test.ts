/**
 * Bot あての依頼（@手羽屋業務連絡）を Claude が受け持つしくみのテスト（2026-11-30）。
 *
 * ■ 固定すること
 *   ・メンション（isSelf）か本文の「@手羽屋業務連絡」で依頼と分かる。ほかの人へのメンションは依頼ではない
 *   ・依頼は棚に入り、その場で reply の「受け付けました」を返す（push は呼ばない）
 *   ・まだ届けていない返事があれば、次の発言への reply にまとめて載せ、届けた印をつける
 *   ・LINE の再送（保存済み）では依頼を二重に入れず、返事もしない
 */
import test from "node:test";
import assert from "node:assert/strict";
import { isAddressedToBot, stripBotMention, buildReplyText, ACK_TEXT } from "../lib/line/claudeRequests";
import { handleGroupEvents, type GroupWebhookDeps, type ClaudeRequestRow } from "../lib/line/groupWebhook";

const G = "C" + "0".repeat(32);

function makeDeps(opts: { pending?: { id: string; answer: string }[]; alreadySaved?: boolean } = {}) {
  const requests: ClaudeRequestRow[] = [];
  const replies: string[] = [];
  const delivered: string[] = [];
  const deps: GroupWebhookDeps = {
    getGroup: async () => ({ group_id: G, label: null, is_active: true }),
    insertGroup: async () => {},
    deactivateGroup: async () => {},
    saveMessage: async () => ({ saved: !opts.alreadySaved }),
    listActiveReplies: async () => [],
    replyText: async (_t, text) => {
      replies.push(text);
      return true;
    },
    saveClaudeRequest: async (row) => {
      requests.push(row);
    },
    listPendingAnswers: async () => opts.pending ?? [],
    markAnswersDelivered: async (ids) => {
      delivered.push(...ids);
    },
    log: () => {},
    logError: () => {},
  };
  return { deps, requests, replies, delivered };
}

function textEvent(text: string, mentionees: any[] = []) {
  return {
    type: "message",
    replyToken: "rt",
    source: { type: "group", groupId: G, userId: "U1" },
    message: { id: "m1", type: "text", text, mention: mentionees.length ? { mentionees } : undefined },
  };
}

test("メンション isSelf で依頼と分かる／ほかの人へのメンションは依頼ではない", () => {
  assert.equal(isAddressedToBot({ type: "text", text: "@x 消して", mention: { mentionees: [{ isSelf: true }] } }), true);
  assert.equal(isAddressedToBot({ type: "text", text: "@優弥 ", mention: { mentionees: [{ isSelf: false }] } }), false);
  assert.equal(isAddressedToBot({ type: "text", text: "@手羽屋業務連絡 \n直して" }), true);
  assert.equal(isAddressedToBot({ type: "image" }), false);
  assert.equal(stripBotMention("@手羽屋業務連絡 \n誤差の日報を消して"), "誤差の日報を消して");
});

test("依頼は棚に入り、reply で受付を返す", async () => {
  const { deps, requests, replies } = makeDeps();
  await handleGroupEvents([textEvent("@手羽屋業務連絡 直して", [{ isSelf: true }])], deps);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].text, "直して");
  assert.deepEqual(replies, [ACK_TEXT]);
});

test("届けていない返事は次の発言の reply に載り、印がつく", async () => {
  const { deps, requests, replies, delivered } = makeDeps({ pending: [{ id: "a1", answer: "直しました" }] });
  await handleGroupEvents([textEvent("おつかれさまです")], deps);
  assert.equal(requests.length, 0);
  assert.deepEqual(replies, ["直しました"]);
  assert.deepEqual(delivered, ["a1"]);
});

test("ふつうの発言で返事も無ければ何も返さない", async () => {
  const { deps, replies } = makeDeps();
  await handleGroupEvents([textEvent("おつかれさまです")], deps);
  assert.deepEqual(replies, []);
});

test("LINE の再送（保存済み）では依頼を二重に入れない", async () => {
  const { deps, requests, replies } = makeDeps({ alreadySaved: true });
  await handleGroupEvents([textEvent("@手羽屋業務連絡 直して", [{ isSelf: true }])], deps);
  assert.equal(requests.length, 0);
  assert.deepEqual(replies, []);
});

test("返事＋受付は1通にまとまる", () => {
  const t = buildReplyText([{ id: "1", answer: "A" }], true)!;
  assert.ok(t.startsWith("A"));
  assert.ok(t.endsWith(ACK_TEXT));
  assert.equal(buildReplyText([], false), null);
});
