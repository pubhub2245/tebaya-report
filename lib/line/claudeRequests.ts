/**
 * 「手羽屋業務連絡」Bot あての依頼（@手羽屋業務連絡 …）を Claude が受け持つための決まり（2026-11-30）。
 *
 * ■ やさしい説明
 *   スタッフのLINEグループで Bot に「@手羽屋業務連絡 ○○して」と送ると、
 *   ① その場で「受け付けました」と返事をする（reply＝通数に数えない無料の返事）
 *   ② 依頼を倉庫の棚 claude_requests に「新しい依頼」として入れる
 *   ③ 定期的に動く Claude がその棚を見て、対応・確認の質問・結果の返事を書き込む
 *   ④ 書き込まれた返事は、次にだれかがグループで話したときに reply で届ける（無料）。
 *      急ぎのときは /api/line/claude-answers が push で届ける（通数を使う。尽きていれば待つ）
 *
 * ★ 日報の知らせ（sendLineGroupMessage）や、決まった言葉への返事は1文字も変えていない。
 * ★ tests/claudeRequests.test.ts で固定。
 */

export const BOT_NAME = "手羽屋業務連絡";

/** Bot あての発言か。LINE のメンション情報（isSelf）を第一に見て、文字の「@手羽屋業務連絡」でも拾う */
export function isAddressedToBot(message: any): boolean {
  if (!message || message.type !== "text") return false;
  const mentionees: any[] = Array.isArray(message?.mention?.mentionees) ? message.mention.mentionees : [];
  if (mentionees.some((m) => m?.isSelf === true)) return true;
  const text = String(message.text ?? "");
  return text.includes(`@${BOT_NAME}`);
}

/** 依頼の本文から「@手羽屋業務連絡」を取り除いて読みやすくする */
export function stripBotMention(text: string): string {
  return text.split(`@${BOT_NAME}`).join("").trim();
}

export const ACK_TEXT =
  "🤖 受け付けました。内容を確認して、このグループでお返事します。\n（確認が必要なときは質問します。返事は @手羽屋業務連絡 をつけて送ってください）";

export type PendingAnswer = { id: string; answer: string };

/** まだ届けていない返事をまとめて1通にする（LINE の1通は5,000字まで） */
export function formatAnswers(answers: PendingAnswer[]): string | null {
  const parts = answers.map((a) => a.answer.trim()).filter((s) => s.length > 0);
  if (parts.length === 0) return null;
  const text = parts.join("\n\n━━━━━━━━━━\n\n");
  return text.length > 4900 ? text.slice(0, 4900) + "…" : text;
}

/** 返事＋受付をまとめた reply 本文（返事がなければ受付だけ／受付なしなら返事だけ） */
export function buildReplyText(answers: PendingAnswer[], acknowledge: boolean): string | null {
  const a = formatAnswers(answers);
  if (acknowledge && a) return `${a}\n\n━━━━━━━━━━\n\n${ACK_TEXT}`.slice(0, 5000);
  if (acknowledge) return ACK_TEXT;
  return a;
}
