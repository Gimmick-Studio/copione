// DefiniDraft: server su Cloudflare Pages Functions, stesso indirizzo del sito.
//  - rinnova il permesso di Google Drive senza conservarlo (torna al browser cifrato con SEAL_KEY)
//  - conserva i soli progetti condivisi con link, gia' cifrati dal browser, nel database D1
// Variabili: GOOGLE_CLIENT_ID. Segreti: GOOGLE_CLIENT_SECRET, SEAL_KEY. Database D1: DB (poi DB2, DB3... quando si riempie).
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const MAX = 1500000; // una riga D1 arriva a 2 MB
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const bad = () => json({ error: 'richiesta_non_valida' }, 400);

async function sealKey(env) {
  if (!env.SEAL_KEY || env.SEAL_KEY.length < 32) throw new Error('SEAL_KEY mancante o troppo corta (minimo 32 caratteri)');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', te.encode(env.SEAL_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(env), te.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
async function unseal(env, s) {
  const k = await sealKey(env);
  try { const u = unb64(s); return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, k, u.slice(12))); } catch { return null; }
}
const google = (env, path, body) => fetch((env.OAUTH_BASE || 'https://oauth2.googleapis.com') + '/' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });

async function auth(req, env, path, origin) {
  let b; try { b = await req.json(); } catch { return bad(); }
  const app = { client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET };
  if (path === 'token' && typeof b?.code === 'string' && typeof b.verifier === 'string') {
    const r = await google(env, 'token', { ...app, code: b.code, code_verifier: b.verifier, grant_type: 'authorization_code', redirect_uri: origin + '/' });
    const d = await r.json();
    if (!r.ok) { console.error('Google:', d.error, d.error_description); return json({ error: 'accesso_rifiutato' }, r.status >= 500 ? 502 : 401); }
    if (!(d.scope || '').split(' ').includes(SCOPE)) return json({ error: 'permesso_drive_mancante' }, 403);
    if (!d.refresh_token) return json({ error: 'accesso_rifiutato' }, 401);
    return json({ access_token: d.access_token, expires_in: d.expires_in, session: await seal(env, d.refresh_token) });
  }
  if (path === 'refresh' && typeof b?.session === 'string') {
    const rt = await unseal(env, b.session);
    if (!rt) return json({ error: 'sessione_scaduta' }, 401);
    const r = await google(env, 'token', { ...app, refresh_token: rt, grant_type: 'refresh_token' });
    const d = await r.json();
    // solo invalid_grant vuol dire "ricollegati": il resto e' passeggero
    if (!r.ok) return d.error === 'invalid_grant' ? json({ error: 'sessione_scaduta' }, 401) : json({ error: 'google_non_disponibile' }, 502);
    return json({ access_token: d.access_token, expires_in: d.expires_in });
  }
  return bad();
}

const TABLES = [
  'CREATE TABLE IF NOT EXISTS shares (sid TEXT PRIMARY KEY, rev TEXT NOT NULL, z INTEGER NOT NULL, d TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID',
  // impronte delle chiavi di scrittura: w per il testo, n per le note. Senza riga (vecchi link) chi ha il link puo' scrivere
  'CREATE TABLE IF NOT EXISTS access (sid TEXT PRIMARY KEY, w TEXT NOT NULL, n TEXT NOT NULL) WITHOUT ROWID',
  // chiave di chi ha creato il link: solo lui puo' interrompere la condivisione
  'CREATE TABLE IF NOT EXISTS owners (sid TEXT PRIMARY KEY, o TEXT NOT NULL) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS notes (sid TEXT PRIMARY KEY, rev TEXT NOT NULL, z INTEGER NOT NULL, d TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID',
];
const KEY = /^[0-9a-f]{64}$/;
const print = async k => [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(k)))].map(x => x.toString(16).padStart(2, '0')).join('');
const packet = r => new Response(r.d, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'X-Rev': r.rev, 'X-Z': String(r.z), 'X-Nrev': r.nrev || '', 'X-Own': r.own ? '1' : '0' } });

async function share(req, env, sid, notes, q) {
  const dbs = [env.DB, env.DB2, env.DB3, env.DB4, env.DB5, env.DB6, env.DB7, env.DB8, env.DB9, env.DB10].filter(Boolean);
  if (!dbs.length) return json({ error: 'database_non_configurato' }, 503);
  // le tabelle si creano da sole al primo uso
  const run = async (db, f) => { try { return await f(db); } catch (e) { if (!/no such table/i.test(String(e))) throw e; await db.batch(TABLES.map(t => db.prepare(t))); return f(db); } };
  let home = null, rev = null, nrev = '', own = 0;
  for (const db of dbs) {
    const r = await run(db, x => x.prepare('SELECT rev,(SELECT rev FROM notes WHERE sid=?1) nrev,(SELECT 1 FROM owners WHERE sid=?1) own FROM shares WHERE sid=?1').bind(sid).first());
    if (r) { home = db; rev = r.rev; nrev = r.nrev || ''; own = r.own ? 1 : 0; break; }
  }
  // le chiavi restano anche dopo l'interruzione: il link non puo' tornare in vita
  if (!home) for (const db of dbs) { const a = await db.prepare('SELECT n FROM access WHERE sid=?').bind(sid).first(); if (a) return json({ error: 'interrotta', keep: a.n === 'keep' }, 410); }
  const key = async h => { const k = req.headers.get(h) || ''; return KEY.test(k) ? print(k) : ''; };
  const access = () => home.prepare('SELECT w,n FROM access WHERE sid=?').bind(sid).first();
  if (req.method === 'DELETE' && !notes) {
    if (!home) return json({ error: 'non_trovato' }, 404);
    const a = await access(), o = await home.prepare('SELECT o FROM owners WHERE sid=?').bind(sid).first();
    if (o ? o.o !== await key('X-Own-Key') : a && a.w !== await key('X-Write-Key')) return json({ error: 'permesso_negato' }, 403);
    await home.batch([
      // n='keep': chi ha gia' aperto il progetto puo' tenerne una copia
      home.prepare("INSERT INTO access (sid,w,n) VALUES (?1,'',?2) ON CONFLICT(sid) DO UPDATE SET w='',n=?2").bind(sid, q.get('keep') === '1' ? 'keep' : ''),
      home.prepare('DELETE FROM shares WHERE sid=?').bind(sid), home.prepare('DELETE FROM notes WHERE sid=?').bind(sid)]);
    return json({ ok: true });
  }
  if (notes) {
    if (!home) return json({ error: 'non_trovato' }, 404);
    const a = await access();
    if (!a || a.n !== await key('X-Note-Key')) return json({ error: 'permesso_negato' }, 403);
  }
  if (req.method === 'GET') {
    if (!home || (notes && !nrev)) return json({ error: 'non_trovato' }, 404);
    if (notes) return packet(await home.prepare('SELECT rev,z,d FROM notes WHERE sid=?').bind(sid).first());
    if (q.get('rev') === rev) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'X-Nrev': nrev, 'X-Own': String(own) } });
    return packet({ ...await home.prepare('SELECT rev,z,d FROM shares WHERE sid=?').bind(sid).first(), nrev, own });
  }
  if (req.method === 'PUT') {
    if (Number(req.headers.get('Content-Length')) > MAX) return json({ error: 'troppo_grande' }, 413);
    const d = await req.text(), base = q.get('base'), z = q.get('z') === '1' ? 1 : 0, nr = crypto.randomUUID(), at = Date.now();
    if (d.length > MAX) return json({ error: 'troppo_grande' }, 413);
    if (d.length < 20 || !/^[A-Za-z0-9+/=]+$/.test(d)) return bad();
    const t = notes ? 'notes' : 'shares';
    if (home && !notes) { const a = await access(); if (a && a.w !== await key('X-Write-Key')) return json({ error: 'permesso_negato' }, 403); }
    let done = 0;
    if (base) {
      // scrive solo se nessun altro ha salvato nel frattempo
      if (home) done = (await home.prepare(`UPDATE ${t} SET rev=?,z=?,d=?,at=? WHERE sid=? AND rev=?`).bind(nr, z, d, at, sid, base).run()).meta.changes;
    } else if (notes || !home) {
      const db = home || dbs[dbs.length - 1], w = await key('X-Write-Key'), n = await key('X-Note-Key'), o = await key('X-Own-Key');
      const st = [db.prepare(`INSERT INTO ${t} (sid,rev,z,d,at) VALUES (?,?,?,?,?) ON CONFLICT(sid) DO NOTHING`).bind(sid, nr, z, d, at)];
      // le chiavi si fissano solo insieme alla creazione
      if (!notes && w && n) st.push(db.prepare('INSERT INTO access (sid,w,n) SELECT ?1,?2,?3 WHERE EXISTS (SELECT 1 FROM shares WHERE sid=?1 AND rev=?4) ON CONFLICT(sid) DO NOTHING').bind(sid, w, n, nr));
      if (!notes && w && n && o) { st.push(db.prepare('INSERT INTO owners (sid,o) SELECT ?1,?2 WHERE EXISTS (SELECT 1 FROM shares WHERE sid=?1 AND rev=?3) ON CONFLICT(sid) DO NOTHING').bind(sid, o, nr)); own = 1; }
      done = (await db.batch(st))[0].meta.changes;
    }
    if (!done) return json({ error: home ? 'conflitto' : 'non_trovato' }, home || !base ? 409 : 404);
    return json({ rev: nr, nrev: notes ? nr : nrev, own });
  }
  return bad();
}

export async function onRequest({ request: req, env }) {
  const u = new URL(req.url), path = u.pathname.replace(/^\/api\//, '');
  try {
    // solo il sito stesso puo' usare il server
    const o = req.headers.get('Origin'), s = req.headers.get('Sec-Fetch-Site');
    if ((o && o !== u.origin) || (s && s !== 'same-origin') || (req.method !== 'GET' && !o)) return json({ error: 'origine_non_ammessa' }, 403);
    if (path === 'config' && req.method === 'GET') return json({ clientId: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.SEAL_KEY ? env.GOOGLE_CLIENT_ID : '', shares: !!env.DB });
    const m = path.match(/^share\/([0-9a-f]{64})(\/notes)?$/);
    if (m) return await share(req, env, m[1], !!m[2], u.searchParams);
    if (req.method === 'POST' && ['token', 'refresh'].includes(path)) return await auth(req, env, path, u.origin);
    return bad();
  } catch (e) { console.error(e); return json({ error: 'errore_server' }, 500); }
}
