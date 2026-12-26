// DefiniDraft: rinnovo del permesso Google Drive (Cloudflare Workers).
// Non conserva nulla: il permesso lungo torna al browser cifrato con SEAL_KEY.
// Variabili: GOOGLE_CLIENT_ID, ALLOWED_ORIGIN. Segreti: GOOGLE_CLIENT_SECRET, SEAL_KEY.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function key(env) {
  if (!env.SEAL_KEY || env.SEAL_KEY.length < 32) throw new Error('SEAL_KEY mancante o troppo corta');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', te.encode(env.SEAL_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), te.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
async function open(env, s) {
  const k = await key(env);
  try { const u = unb64(s); return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, k, u.slice(12))); }
  catch { return null; }
}
const google = (path, body) => fetch('https://oauth2.googleapis.com/' + path, {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!origin || !allowed.includes(origin)) return new Response('Origine non ammessa', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Cache-Control': 'no-store' };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (req.method !== 'POST' || !(req.headers.get('Content-Type') || '').startsWith('application/json')) return json({ error: 'richiesta_non_valida' }, 400);
    let b; try { b = await req.json(); } catch { return json({ error: 'richiesta_non_valida' }, 400); }
    const app = { client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET };
    try {
      const path = new URL(req.url).pathname;
      if (path === '/token' && typeof b?.code === 'string') {
        const r = await google('token', { ...app, code: b.code, grant_type: 'authorization_code', redirect_uri: 'postmessage' });
        const d = await r.json();
        if (!r.ok) return json({ error: 'accesso_rifiutato' }, r.status >= 500 ? 502 : 401);
        if (!(d.scope || '').split(' ').includes(SCOPE)) return json({ error: 'permesso_drive_mancante' }, 403);
        return json({ access_token: d.access_token, expires_in: d.expires_in, session: d.refresh_token ? await seal(env, d.refresh_token) : null });
      }
      if ((path === '/refresh' || path === '/logout') && typeof b?.session === 'string') {
        const rt = await open(env, b.session);
        if (!rt) return json({ error: 'sessione_scaduta' }, 401);
        if (path === '/logout') { await google('revoke', { token: rt }); return json({ ok: true }); }
        const r = await google('token', { ...app, refresh_token: rt, grant_type: 'refresh_token' });
        const d = await r.json();
        // solo invalid_grant vuol dire "ricollegati"; il resto e' un errore passeggero
        if (!r.ok) return d.error === 'invalid_grant' ? json({ error: 'sessione_scaduta' }, 401) : json({ error: 'google_non_disponibile' }, 502);
        return json({ access_token: d.access_token, expires_in: d.expires_in });
      }
      return json({ error: 'richiesta_non_valida' }, 400);
    } catch (e) { console.error(e); return json({ error: 'errore_server' }, 500); }
  }
};
