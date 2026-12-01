// 관리자: 신청자에게 공지 메일 보내기
import { guardAdmin, json, fail } from '@/lib/auth';
import { getAds, getAllResponses, rateLimit } from '@/lib/store';
import { mailReady, sendNotice } from '@/lib/mail';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  if (!mailReady()) return fail('메일 설정(GMAIL_USER·GMAIL_APP_PASSWORD)이 없어 보낼 수 없습니다.', 503);
  const { adIds, statuses, subject, message, test } = await req.json().catch(() => ({}));
  const subj = String(subject || '').trim().slice(0, 120), msg = String(message || '').trim().slice(0, 5000);
  if (!subj || !msg) return fail('제목과 내용을 적어 주세요.');

  // 시험 발송: 관리자 주소(GMAIL_USER)로 한 통만
  if (test) {
    await sendNotice({ to: process.env.GMAIL_USER.trim(), name: '홍길동', subject: '(시험) ' + subj, message: msg });
    return json({ ok: true, sent: 1, test: true });
  }
  if (!(await rateLimit('notice', 'admin', 10, 3600))) return fail('공지는 1시간에 10번까지 보낼 수 있어요.', 429);

  const ads = (await getAds()).filter((a) => a.mode === 'form' && (adIds || []).includes(a.id));
  if (!ads.length) return fail('공지를 보낼 모집을 골라 주세요.');
  const st = new Set(Array.isArray(statuses) && statuses.length ? statuses : ['new', 'contacted', 'confirmed']);
  const all = await getAllResponses(ads.map((a) => a.id));
  const seen = new Map();
  for (const ad of ads) for (const r of all[ad.id] || []) {
    if (!st.has(r.status)) continue;
    const e = String(r.email || '').trim().toLowerCase();
    if (okEmail(e) && !seen.has(e)) seen.set(e, { name: r.name, ad: ad.title });
  }
  const list = [...seen.entries()].slice(0, 400);
  let sent = 0; const failed = [];
  for (const [to, p] of list) {
    try { await sendNotice({ to, name: p.name, subject: subj, message: msg, adTitle: ads.length === 1 ? ads[0].title : '' }); sent++; }
    catch (e) { failed.push(p.name); console.error('[notice]', e.message); }
  }
  return json({ ok: true, sent, failed, limited: seen.size > 400 });
}
