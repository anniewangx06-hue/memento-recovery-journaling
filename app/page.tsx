'use client';
import { useCallback, useEffect, useState, FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { Mascot, Scrapbook, MoodChart, Settings } from './extras';

type F = { k: string; l: string; t?: string; o?: string[] };
type Row = { id: string; type: string; data: Record<string, any>; created_at: string };
const f = (k: string, l: string, t = 'text', o?: string[]): F => ({ k, l, t, o });
const note = f('isi', 'Catatan', 'area'), title = f('judul', 'Judul'), photo = f('foto', 'Foto', 'file');

const PAGES: Record<string, { name: string; fields: F[]; single?: boolean }> = {
  journal: { name: 'Write a little', fields: [title, f('isi', 'Ceritaku', 'area'), f('stiker', 'Stiker', 'select', ['🌷', '☁️', '🌈', '⭐', '🐰']), f('font', 'Font', 'select', ['Nunito', 'Patrick Hand', 'serif']), f('ukuran', 'Ukuran huruf', 'number'), f('warna', 'Warna', 'color'), photo] },
  memory: { name: 'Save a moment', fields: [title, f('tanggal', 'Tanggal', 'date'), f('isi', 'Cerita singkat', 'area'), photo] },
  art: { name: 'Create freely', fields: [f('jenis', 'Terapi', 'select', ['Menggambar', 'Melukis', 'Mewarnai', 'Musik']), f('tema', 'Tantangan', 'select', ['Bebas', 'Gambar bunga mawar', 'Langit sore', 'Rumah impian']), title, note, f('link', 'Link Spotify/YouTube (untuk musik)', 'url'), photo, f('favorit', 'Musik favorit?', 'select', ['Tidak', 'Ya'])] },
  med: { name: 'Medication Log', fields: [f('judul', 'Nama obat'), f('dosis', 'Dosis sesuai resep'), f('jam', 'Jadwal', 'time'), f('status', 'Status', 'select', ['Belum diminum', 'Sudah diminum']), note] },
  mood: { name: 'Mood Tracker', fields: [f('rasa', 'Perasaan', 'select', ['😊 Tenang', '😐 Biasa', '😟 Cemas', '😢 Sedih', '😵 Linglung']), f('energi', 'Energi (1-5)', 'number'), f('cemas', 'Kecemasan (1-5)', 'number'), note] },
  letter: { name: 'Letters to myself', fields: [title, f('isi', 'Surat', 'area'), f('status', 'Status', 'select', ['Draf', 'Selesai', 'Disematkan'])] },
  contact: { name: 'Kontak darurat', fields: [f('judul', 'Nama'), f('hubungan', 'Hubungan'), f('telp', 'Nomor HP', 'tel'), note] },
  who: { name: 'Who am I?', single: true, fields: [f('nama', 'Nama lengkap & panggilan'), photo, ...['Info dasar', 'Orang yang aku percaya', 'Kontak darurat', 'Rumah & tempat familiar', 'Rutinitas harian', 'Hal yang membuatku merasa aman', 'Hal yang perlu aku tahu tentang diriku', 'Info medis (opsional)', 'Psikiater & perawatan (opsional)', 'Pesan untuk diriku'].map((l, i) => f('w' + i, l, 'area'))] },
};

const embed = (u = '') => {
  const y = u.match(/(?:youtu\.be\/|[?&]v=)([\w-]{11})/);
  if (y) return `https://www.youtube.com/embed/${y[1]}`;
  const s = u.match(/open\.spotify\.com\/(?:[\w-]+\/)?(track|playlist|album)\/(\w+)/);
  return s ? `https://open.spotify.com/embed/${s[1]}/${s[2]}` : '';
};

function Photos({ paths }: { paths?: string[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    if (paths?.length) sb.storage.from('photos').createSignedUrls(paths, 3600).then(({ data }) => setUrls(data?.map(d => d.signedUrl) ?? []));
    else setUrls([]);
  }, [paths]);
  return <>{urls.map(u => <img key={u} src={u} alt="" />)}</>;
}

function Login() {
  const [signup, setSignup] = useState(false);
  const [msg, setMsg] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const { error } = signup
      ? await sb.auth.signUp({ email: v.email, password: v.password, options: { data: { name: v.name } } })
      : await sb.auth.signInWithPassword({ email: v.email, password: v.password });
    setMsg(error ? error.message : signup ? 'Cek email untuk konfirmasi ya.' : '');
  }
  return <main style={{ textAlign: 'center' }}>
    <Mascot /><h1>Memento Recovery Journal</h1><p>Selamat datang. Pelan-pelan saja.</p>
    <form className="card" onSubmit={submit}>
      {signup && <input name="name" placeholder="Nama panggilan" required />}
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" minLength={8} required />
      <button>{signup ? 'Sign up' : 'Login'}</button>
    </form>
    <button onClick={() => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })}>Masuk dengan Google</button>
    <button onClick={() => setSignup(!signup)}>{signup ? 'Sudah punya akun' : 'Get Started'}</button>
    <p role="alert">{msg}</p>
  </main>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [tab, setTab] = useState('home');
  const [rows, setRows] = useState<Row[]>([]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sb.auth.getSession().then(r => setSession(r.data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  const load = useCallback(async () => {
    const { data, error } = await sb.from('entries').select('*').order('created_at', { ascending: false });
    if (error) alert(error.message); else setRows(data);
  }, []);
  useEffect(() => { if (uid) load(); else setRows([]); }, [uid, load]);

  const [prefs, setPrefs] = useState({ lang: 'id', theme: 'sage', size: '16', font: 'Nunito', notif: false });
  const [ready, setReady] = useState(false);
  useEffect(() => { try { const x = localStorage.getItem('prefs'); if (x) setPrefs(JSON.parse(x)); } catch {} setReady(true); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    document.body.style.fontSize = prefs.size + 'px';
    document.body.style.fontFamily = `'${prefs.font}', sans-serif`;
    if (ready) localStorage.setItem('prefs', JSON.stringify(prefs));
  }, [prefs, ready]);
  useEffect(() => {
    if (!prefs.notif || !uid) return;
    const sent = new Set<string>();
    const t = setInterval(async () => {
      const now = new Date(), hm = now.toTimeString().slice(0, 5);
      const reg = await navigator.serviceWorker?.getRegistration();
      rows.filter(x => x.type === 'med' && x.data.jam === hm).forEach(x => {
        const k = x.id + now.toDateString() + hm;
        if (!sent.has(k)) { sent.add(k); reg?.showNotification('Memento', { body: 'Waktunya cek jadwal obatmu.' }); }
      });
    }, 20000);
    return () => clearInterval(t);
  }, [prefs.notif, rows, uid]);

  const draftKey = `draft:${uid}:${tab}:${edit?.id ?? 'new'}`;
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>('form.card');
    if (!form || !PAGES[tab]) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || '{}');
      for (const k in d) { const el = form.elements.namedItem(k) as HTMLInputElement | null; if (el) el.value = d[k]; }
    } catch {}
    const keep = () => localStorage.setItem(draftKey, JSON.stringify(Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === 'string'))));
    form.addEventListener('input', keep);
    return () => form.removeEventListener('input', keep);
  }, [draftKey, tab, rows.length]);

  if (session === undefined) return <main>Sebentar ya…</main>;
  if (!session) return <Login />;
  const user = session.user;
  const name = user.user_metadata.name || user.user_metadata.full_name || 'kamu';
  const go = (t: string) => { setTab(t); setEdit(null); setQ(''); };

  const page = PAGES[tab];
  const list = rows.filter(r => r.type === tab);
  const current = page?.single ? list[0] : edit;

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const data: Record<string, any> = { ...current?.data };
    for (const [k, v] of new FormData(form)) if (typeof v === 'string') data[k] = v;
    const files = Array.from(form.querySelector<HTMLInputElement>('input[type=file]')?.files ?? []);
    const added: string[] = [];
    for (const file of files) {
      const path = `${uid}/${crypto.randomUUID()}`;
      const { error } = await sb.storage.from('photos').upload(path, file);
      if (error) { setBusy(false); return alert(error.message); }
      added.push(path);
    }
    if (added.length) data.foto = [...(data.foto ?? []), ...added];
    const { error } = current
      ? await sb.from('entries').update({ data }).eq('id', current.id)
      : await sb.from('entries').insert({ type: tab, data });
    setBusy(false);
    if (error) return alert(error.message);
    localStorage.removeItem(draftKey); form.reset(); setEdit(null); load();
  }
  async function remove(r: Row) {
    if (!confirm('Hapus permanen?')) return;
    if (r.data.foto?.length) await sb.storage.from('photos').remove(r.data.foto);
    const { error } = await sb.from('entries').delete().eq('id', r.id);
    if (error) alert(error.message); else load();
  }
  async function logout() {
    Object.keys(localStorage).filter(k => k.startsWith('draft:')).forEach(k => localStorage.removeItem(k));
    await sb.auth.signOut();
  }
  async function wipe() {
    if (!confirm('Hapus akun dan semua data secara permanen?')) return;
    const paths = rows.flatMap(r => r.data.foto ?? []);
    if (paths.length) await sb.storage.from('photos').remove(paths);
    const { error } = await sb.rpc('delete_me');
    if (error) alert(error.message); else await logout();
  }

  const today = new Date().toDateString();
  const count = (t: string) => rows.filter(r => r.type === t && new Date(r.created_at).toDateString() === today).length;

  return <>
    <main>
      {tab === 'home' && <>
        <Mascot />
        <h1>Hai, {name}</h1>
        <p>{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <div className="card"><b>Daily overview</b><br />Jurnal {count('journal')}, mood {count('mood')}, obat {count('med')}, art {count('art')}</div>
        <div className="grid">{['journal', 'memory', 'ground', 'art', 'med', 'who', 'mood', 'letter'].map(k =>
          <button key={k} onClick={() => go(k)}>{PAGES[k]?.name ?? 'Need grounding?'}</button>)}</div>
      </>}

      {tab === 'ground' && <>
        <h1>Kamu aman, {name}.</h1>
        <div className="card">
          <p>Hari ini {new Date().toLocaleString('id-ID')}.</p>
          <p>Sebutkan 5 hal yang kamu lihat, 4 yang bisa disentuh, 3 yang kamu dengar, 2 yang kamu cium, 1 yang kamu kecap.</p>
          {(['w5', 'w9'] as const).map(k => <p key={k}>{rows.find(r => r.type === 'who')?.data[k]}</p>)}
        </div>
        {rows.filter(r => r.type === 'contact').map(r => <a key={r.id} className="btn" href={`tel:${r.data.telp}`}>Telepon {r.data.judul} ({r.data.hubungan})</a>)}
        <a className="btn" href="tel:112">Darurat 112</a>
        <button onClick={() => go('contact')}>Atur kontak</button>
        <button onClick={() => go('who')}>Who am I?</button>
      </>}

      {tab === 'settings' && <>
        <h1>Pengaturan</h1>
        <div className="card">{user.email}<p>Data dikirim lewat HTTPS dan dibatasi per akun. Belum ada enkripsi end-to-end.</p></div>
        <Settings rows={rows} uid={uid} prefs={prefs} setPrefs={setPrefs} reload={load} />
        <button onClick={logout}>Logout</button>
        <button onClick={wipe}>Delete account and data</button>
      </>}

      {page && <>
        <h1>{page.name}</h1>
        {tab === 'mood' && <MoodChart rows={list} />}
        {tab === 'art' && list.some(x => x.data.favorit === 'Ya') && <div className="card"><b>Musik favorit</b><br />{list.filter(x => x.data.favorit === 'Ya' && /^https?:/.test(x.data.link)).map(x => <a className="btn" key={x.id} href={x.data.link} target="_blank" rel="noreferrer">{x.data.judul || 'Putar'}</a>)}</div>}
        <form className="card" key={tab + (current?.id ?? 'new')} onSubmit={save}>
          {page.fields.map(x => <label key={x.k}>{x.l}
            {x.t === 'area' ? <textarea name={x.k} rows={4} defaultValue={current?.data[x.k]} />
              : x.t === 'select' ? <select name={x.k} defaultValue={current?.data[x.k]}>{x.o!.map(o => <option key={o}>{o}</option>)}</select>
              : x.t === 'file' ? <input type="file" accept="image/*" multiple />
              : <input name={x.k} type={x.t} defaultValue={current?.data[x.k] ?? (x.t === 'color' ? '#465049' : '')} />}
          </label>)}
          <button disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
          {edit && <button type="button" onClick={() => setEdit(null)}>Batal</button>}
        </form>
        {page.single ? <Photos paths={current?.data.foto} /> : <>
          <input placeholder="Cari…" value={q} onChange={e => setQ(e.target.value)} />
          {!list.length && <p>Belum ada isi. Mulai kapan pun kamu siap.</p>}
          {list.filter(r => JSON.stringify(r).toLowerCase().includes(q.toLowerCase())).map(r =>
            <article key={r.id} className={`card ${tab === 'memory' ? 'polaroid' : ''}`}>
              {tab === 'journal' ? <Scrapbook key={r.id + (r.data.foto?.length ?? 0)} row={r} /> : <Photos paths={r.data.foto} />}
              <small>{new Date(r.created_at).toLocaleString('id-ID')}</small>
              <div style={{ fontFamily: r.data.font, fontSize: Number(r.data.ukuran) || undefined, color: r.data.warna, whiteSpace: 'pre-wrap' }}>
                {page.fields.filter(x => !['file', 'color', 'url'].includes(x.t!) && !['font', 'ukuran', 'favorit'].includes(x.k)).map(x => r.data[x.k] && <div key={x.k}>{r.data[x.k]}</div>)}
              </div>
              {embed(r.data.link) && <iframe src={embed(r.data.link)} title="musik" allow="encrypted-media" />}
              <button onClick={() => { setEdit(r); scrollTo(0, 0); }}>Edit</button>
              <button onClick={() => remove(r)}>Hapus</button>
            </article>)}
        </>}
      </>}
    </main>
    <nav>{[['home', 'Today'], ['journal', 'Journal'], ['memory', 'Memories'], ['art', 'Create'], ['ground', 'Grounding'], ['med', 'Obat'], ['mood', 'Mood'], ['who', 'Who am I?'], ['letter', 'Letters'], ['settings', 'Settings']].map(([k, l]) =>
      <button key={k} onClick={() => go(k)} aria-current={tab === k}>{prefs.lang === 'id' ? ({ home: 'Hari ini', journal: 'Jurnal', memory: 'Kenangan', art: 'Berkarya', ground: 'Tenangkan', med: 'Obat', mood: 'Suasana', who: 'Siapa aku?', letter: 'Surat', settings: 'Pengaturan' } as Record<string, string>)[k] : l}</button>)}</nav>
  </>;
}
