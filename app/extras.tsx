'use client';
import { useEffect, useState, PointerEvent } from 'react';
import { sb } from '../lib/supabase';
type Row = { id: string; type: string; data: any; created_at: string };

export const Mascot = () => <svg viewBox="0 0 200 130" width="190" role="img" aria-label="Awan tersenyum">
  <g fill="#fffdf8" stroke="#8ea58a" strokeWidth="3"><circle cx="70" cy="70" r="36" /><circle cx="115" cy="55" r="45" /><circle cx="148" cy="80" r="28" /></g>
  <rect x="50" y="65" width="115" height="43" rx="21" fill="#fffdf8" />
  <path d="M85 68q7-8 14 0M128 68q7-8 14 0M104 82q10 11 20 0" fill="none" stroke="#465049" strokeWidth="4" strokeLinecap="round" />
  <g fill="#eab8b0"><circle cx="80" cy="84" r="7" /><circle cx="149" cy="84" r="7" /></g>
  <path d="M28 25l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#e8cc85" /></svg>;

export function Scrapbook({ row }: { row: Row }) {
  const paths: string[] = row.data.foto ?? [];
  const [urls, setUrls] = useState<string[]>([]);
  const [pos, setPos] = useState<Record<string, { x: number; y: number; w: number }>>(row.data.layout ?? {});
  useEffect(() => { if (paths.length) sb.storage.from('photos').createSignedUrls(paths, 3600).then(r => setUrls(r.data?.map(d => d.signedUrl) ?? [])); }, [row.data.foto]);
  if (!paths.length) return null;
  const get = (p: string, i: number) => pos[p] ?? { x: (i % 2) * 48, y: Math.floor(i / 2) * 150, w: 45 };
  const persist = async (next = pos) => { row.data.layout = next; const { error } = await sb.from('entries').update({ data: row.data }).eq('id', row.id); if (error) alert(error.message); };
  function drag(e: PointerEvent<HTMLImageElement>, p: string, i: number) {
    const el = e.currentTarget, box = el.parentElement!.parentElement!.clientWidth, s = get(p, i), x0 = e.clientX, y0 = e.clientY;
    let next = pos;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = m => { next = { ...pos, [p]: { ...s, x: Math.max(0, Math.min(100 - s.w, s.x + (m.clientX - x0) / box * 100)), y: Math.max(0, s.y + m.clientY - y0) } }; setPos(next); };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; persist(next); };
  }
  return <div style={{ position: 'relative', minHeight: Math.max(...paths.map((p, i) => get(p, i).y)) + 260, overflow: 'hidden' }}>
    {urls.map((u, i) => { const p = paths[i], s = get(p, i); return <div key={p} style={{ position: 'absolute', left: s.x + '%', top: s.y, width: s.w + '%' }}>
      <img src={u} alt="" draggable={false} style={{ touchAction: 'none', cursor: 'move' }} onPointerDown={e => drag(e, p, i)} />
      <input type="range" aria-label="Ukuran foto" min={20} max={100} value={s.w} onChange={e => setPos({ ...pos, [p]: { ...s, w: +e.target.value } })} onPointerUp={() => persist()} onKeyUp={() => persist()} />
    </div>; })}
  </div>;
}

export function MoodChart({ rows }: { rows: Row[] }) {
  const [m, setM] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const move = (n: number) => setM(new Date(m.getFullYear(), m.getMonth() + n, 1));
  const inMonth = rows.filter(r => { const d = new Date(r.created_at); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).reverse();
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const line = (k: string) => inMonth.filter(r => r.data[k]).map(r => `${new Date(r.created_at).getDate() * 10},${110 - Math.min(5, Math.max(1, +r.data[k])) * 20}`).join(' ');
  return <div className="card">
    <button onClick={() => move(-1)}>‹</button><b>{m.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</b><button onClick={() => move(1)}>›</button>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', textAlign: 'center' }}>
      {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: m.getDay() }, (_, i) => <span key={'x' + i} />)}
      {Array.from({ length: days }, (_, i) => <span key={i}>{i + 1}<br />{inMonth.filter(r => new Date(r.created_at).getDate() === i + 1).pop()?.data.rasa?.split(' ')[0] ?? '·'}</span>)}
    </div>
    <svg viewBox="0 0 320 110" width="100%" role="img" aria-label="Grafik energi dan kecemasan">
      <polyline points={line('energi')} fill="none" stroke="#7fa076" strokeWidth="3" strokeLinecap="round" />
      <polyline points={line('cemas')} fill="none" stroke="#9b86bd" strokeWidth="3" strokeLinecap="round" />
    </svg><small>Hijau: energi. Ungu: kecemasan.</small>
  </div>;
}

const enc = new TextEncoder();
async function key(pw: string, salt: BufferSource) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const toUrl = (b: Blob) => new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); });

export function Settings({ rows, uid, prefs, setPrefs, reload }: any) {
  const [pw, setPw] = useState(''), [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setPrefs({ ...prefs, [k]: v });
  async function backup() {
    if (pw.length < 8) return setMsg('Kata sandi cadangan minimal 8 karakter.');
    setMsg('Menyiapkan…');
    const photos: Record<string, string> = {};
    for (const p of rows.flatMap((r: Row) => r.data.foto ?? []) as string[]) {
      const { data, error } = await sb.storage.from('photos').download(p);
      if (error) return setMsg('Gagal mengambil foto, cadangan dibatalkan.');
      photos[p] = await toUrl(data);
    }
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt), enc.encode(JSON.stringify({ rows, photos })));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([salt, iv, body])); a.download = 'memento-backup.enc'; a.click();
    setMsg('Cadangan dibuat.');
  }
  async function restore(file?: File) {
    if (!file) return;
    try {
      setMsg('Memulihkan…');
      const b = new Uint8Array(await file.arrayBuffer());
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28) }, await key(pw, b.slice(0, 16)), b.slice(28));
      const x = JSON.parse(new TextDecoder().decode(plain));
      const fix = (p: string) => `${uid}/${p.split('/')[1]}`;
      for (const p in x.photos) {
        const { error } = await sb.storage.from('photos').upload(fix(p), await (await fetch(x.photos[p])).blob(), { upsert: true });
        if (error) throw error;
      }
      for (const r of x.rows) {
        if (r.data.foto) r.data.foto = r.data.foto.map(fix);
        if (r.data.layout) r.data.layout = Object.fromEntries(Object.entries(r.data.layout).map(([p, v]) => [fix(p), v]));
      }
      const { error } = await sb.from('entries').upsert(x.rows.map((r: Row) => ({ id: r.id, type: r.type, data: r.data, created_at: r.created_at, user_id: uid })));
      if (error) throw error;
      await reload(); setMsg('Data dipulihkan.');
    } catch { setMsg('Gagal. Cek kata sandi dan file cadangan.'); }
  }
  async function notif(on: boolean) {
    if (on && (!('Notification' in window) || await Notification.requestPermission() !== 'granted')) return setMsg('Notifikasi tidak diizinkan di browser ini.');
    if (on) await navigator.serviceWorker.register('/sw.js');
    set('notif', on);
  }
  const select = (label: string, k: string, o: [string, string][]) => <label>{label}<select value={prefs[k]} onChange={e => set(k, e.target.value)}>{o.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
  return <div className="card">
    {select('Bahasa menu', 'lang', [['id', 'Indonesia'], ['en', 'English']])}
    {select('Tema', 'theme', [['sage', 'Sage'], ['lavender', 'Lavender'], ['night', 'Malam']])}
    {select('Ukuran huruf', 'size', [['16', 'Normal'], ['19', 'Besar'], ['22', 'Sangat besar']])}
    {select('Jenis huruf', 'font', [['Nunito', 'Nunito'], ['Verdana', 'Mudah dibaca (Verdana)'], ['Patrick Hand', 'Tulisan tangan']])}
    <button onClick={() => notif(!prefs.notif)}>{prefs.notif ? 'Matikan pengingat obat' : 'Nyalakan pengingat obat'}</button>
    <label>Kata sandi cadangan (kalau lupa, file tidak bisa dibuka)<input type="password" value={pw} onChange={e => setPw(e.target.value)} /></label>
    <button onClick={backup}>Export cadangan terenkripsi</button>
    <label>Restore backup<input type="file" accept=".enc" onChange={e => restore(e.target.files?.[0])} /></label>
    <p role="status">{msg}</p>
  </div>;
}
