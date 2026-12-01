'use client';
import { useEffect, useMemo, useState } from 'react';
import { RESP_STATUS } from '@/lib/ads';

const H = { 'content-type': 'application/json', 'x-yes-recruit': '1' };
const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');
const digits = (p) => String(p || '').replace(/\D/g, '');
// 미국 번호는 +1을 붙여 문자 앱이 알아보게
const e164 = (p) => { const d = digits(p); return d.length === 10 ? '+1' + d : d.length === 11 && d[0] === '1' ? '+' + d : d ? '+' + d : ''; };

// 신청자에게 공지: 이메일은 앱에서 한 사람씩 보내고, 전화번호는 문자 앱으로 넘김
export default function Notice({ ads, byAd, mail, say }) {
  const withResp = ads.filter((a) => (byAd[a.id] || []).length);
  const [picked, setPicked] = useState(() => new Set(withResp.map((a) => a.id)));
  const [sts, setSts] = useState(() => new Set(['new', 'contacted', 'confirmed']));
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [isIOS, setIOS] = useState(false);
  useEffect(() => { setIOS(/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)); }, []);

  const people = useMemo(() => {
    const out = [], byEmail = new Set(), byPhone = new Set();
    for (const a of ads) {
      if (!picked.has(a.id)) continue;
      for (const r of byAd[a.id] || []) {
        if (!sts.has(r.status)) continue;
        const e = String(r.email || '').toLowerCase(), ph = digits(r.phone);
        const key = (okEmail(e) && byEmail.has(e)) || (ph && byPhone.has(ph));
        if (key) continue;
        if (okEmail(e)) byEmail.add(e);
        if (ph) byPhone.add(ph);
        out.push({ ...r, adTitle: a.title, hasEmail: okEmail(e) });
      }
    }
    return out;
  }, [ads, byAd, picked, sts]);
  const emailN = people.filter((p) => p.hasEmail).length;
  const phoneOnly = people.filter((p) => !p.hasEmail && digits(p.phone));
  const phones = people.map((p) => e164(p.phone)).filter(Boolean);
  const head = subject ? `[YES] ${subject}\n` : '';
  const textMsg = head + message.replace(/\{이름\}\s*님\s*[,，]?\s*/g, '').replace(/\{이름\}/g, '');
  const personal = (p) => head + message.replace(/\{이름\}/g, p.name || '');

  const toggle = (set, v) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); return n; };
  async function send(test) {
    if (!subject.trim() || !message.trim()) return say('제목과 내용을 적어 주세요');
    if (!test && !confirm(`이메일이 있는 ${emailN}명에게 공지를 보낼까요?\n보낸 메일은 되돌릴 수 없습니다.`)) return;
    setBusy(true); setResult(null);
    try {
      const r = await fetch('/api/admin/notice', { method: 'POST', headers: H, body: JSON.stringify({ adIds: [...picked], statuses: [...sts], subject, message, test }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || '보내지 못했습니다');
      if (test) say('시험 메일을 관리자 주소로 보냈어요');
      else setResult(j);
    } catch (e) { say(e.message); } finally { setBusy(false); }
  }
  async function copy(t, label) { try { await navigator.clipboard.writeText(t); say(label + ' 복사했어요'); } catch { say('복사하지 못했어요'); } }
  const smsHref = (list, body = textMsg) => (isIOS ? `sms:/open?addresses=${list.join(',')}&body=${encodeURIComponent(body)}` : `sms:${list.join(',')}?body=${encodeURIComponent(body)}`);

  if (!withResp.length) return <p className="empty">아직 신청이 들어온 모집이 없어요.</p>;
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <section className="editor" style={{ borderWidth: 1.5, borderColor: 'var(--line)' }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>누구에게</h2>
        <div style={{ display: 'grid', gap: 8 }}>
          <b style={{ fontSize: 14 }}>모집</b>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {withResp.map((a) => (
              <button key={a.id} type="button" className="chip" aria-pressed={picked.has(a.id)} onClick={() => setPicked((s) => toggle(s, a.id))}>{a.title}<small>{(byAd[a.id] || []).length}</small></button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
            <button type="button" className="link" onClick={() => setPicked(new Set(withResp.map((a) => a.id)))}>모두 고르기</button>
            <button type="button" className="link" onClick={() => setPicked(new Set())}>모두 빼기</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <b style={{ fontSize: 14 }}>상태</b>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {Object.entries(RESP_STATUS).map(([k, s]) => <button key={k} type="button" className="chip" aria-pressed={sts.has(k)} onClick={() => setSts((x) => toggle(x, k))}>{s.label}</button>)}
          </div>
        </div>
        <div className="stats" style={{ marginBottom: 0 }}>
          <div className="stat"><b>{people.length}</b><span>받을 사람 (중복 제외)</span></div>
          <div className="stat"><b>{emailN}</b><span>이메일로 받음</span></div>
          <div className="stat"><b>{phoneOnly.length}</b><span>이메일 없음 → 문자로</span></div>
        </div>
      </section>

      <section className="editor" style={{ borderWidth: 1.5, borderColor: 'var(--line)' }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>무엇을</h2>
        <label className="field">제목<input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder="예: 신우회 첫 모임 안내" /></label>
        <label className="field">내용
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={5000} style={{ minHeight: 180 }} placeholder={'{이름}님, 안녕하세요!\n신청해 주셔서 감사합니다. 첫 모임은 …'} />
          <span className="help">{'{이름}'}이라고 쓰면 받는 분 이름으로 바뀌어요. (메일·한 명씩 문자는 이름이 들어가고, 단체 문자에서는 빠져요)</span>
        </label>
      </section>

      <section className="editor" style={{ borderWidth: 1.5, borderColor: 'var(--line)' }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>이메일로 보내기</h2>
        {!mail ? <p className="note warn">메일 설정(GMAIL_USER·GMAIL_APP_PASSWORD)이 있어야 보낼 수 있어요.</p> : <>
          <p className="muted" style={{ fontSize: 14 }}>한 사람씩 따로 보내서 다른 사람 주소는 보이지 않아요. Gmail은 하루 500통까지 보낼 수 있습니다.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn small" disabled={busy} onClick={() => send(true)}>나에게 시험 메일</button>
            <button className="btn small primary" disabled={busy || !emailN} onClick={() => send(false)}>{busy ? '보내는 중…' : `${emailN}명에게 이메일 보내기`}</button>
          </div>
          {result && <p className={'note' + (result.failed?.length ? ' warn' : '')}>{result.sent}명에게 보냈어요.{result.failed?.length ? ` 보내지 못한 분: ${result.failed.join(', ')}` : ''}{result.limited ? ' (한 번에 400명까지만 보냈어요)' : ''}</p>}
        </>}
      </section>

      <section className="editor" style={{ borderWidth: 1.5, borderColor: 'var(--line)' }}>
        <h2 style={{ fontSize: 20, fontWeight: 800 }}>문자로 보내기</h2>
        <p className="muted" style={{ fontSize: 14 }}>문자는 목사님 휴대폰에서 나갑니다. <b>휴대폰에서 이 화면을 열고</b> 아래 버튼을 누르면 받는 사람과 내용이 채워진 문자 앱이 열려요. 여러 명을 한 번에 넣으면 <b>단체 대화방</b>이 되어 서로 번호가 보이니, 원하지 않으면 한 명씩 보내거나 번호를 복사해 카톡·문자에서 따로 보내 주세요.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {phoneOnly.length > 0 && <a className="btn small primary" href={smsHref(phoneOnly.map((p) => e164(p.phone)))}>이메일 없는 {phoneOnly.length}명에게 문자</a>}
          <a className="btn small" href={smsHref(phones)}>전체 {phones.length}명에게 단체 문자</a>
          <button className="btn small" onClick={() => copy(people.map((p) => p.phone).join(', '), '전화번호를')}>전화번호 복사</button>
          <button className="btn small" onClick={() => copy(textMsg, '문자 내용을')}>문자 내용 복사</button>
        </div>
        <details style={{ fontSize: 14 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>한 명씩 보내기 ({people.length}명)</summary>
          <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
            {people.map((p) => (
              <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                <b style={{ minWidth: 70 }}>{p.name}</b>
                <span className="muted" style={{ fontSize: 13, flex: 1 }}>{p.phone}{p.hasEmail ? ` · ${p.email}` : ''} · {p.adTitle}</span>
                {digits(p.phone) && <a className="btn small" href={smsHref([e164(p.phone)], personal(p))}>문자</a>}
              </div>
            ))}
          </div>
        </details>
      </section>
    </div>
  );
}
