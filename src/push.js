// Notificações (Web Push) sem bibliotecas: criptografia RFC 8291 + assinatura VAPID RFC 8292.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const junta = (...partes) => { const t = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of partes) { t.set(p, o); o += p.length; } return t; };
async function hmac(chave, dados) {
  const k = await crypto.subtle.importKey('raw', chave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, dados));
}

// Chaves VAPID: criadas uma vez e guardadas no banco (nada para configurar no Cloudflare)
export async function chavesVapid(env) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'vapid'").first();
  if (r) return JSON.parse(r.value);
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const nova = { privada: await crypto.subtle.exportKey('jwk', par.privateKey), publica: b64u(await crypto.subtle.exportKey('raw', par.publicKey)) };
  await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid', ?)").bind(JSON.stringify(nova)).run();
  const salvo = await env.DB.prepare("SELECT value FROM settings WHERE key = 'vapid'").first();
  return JSON.parse(salvo.value);
}

async function assinaturaVapid(endpoint, vapid) {
  const aud = new URL(endpoint).origin;
  const cab = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corpo = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:agenda@mapv.app' })));
  const chave = await crypto.subtle.importKey('jwk', vapid.privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, enc.encode(`${cab}.${corpo}`));
  return `vapid t=${cab}.${corpo}.${b64u(sig)}, k=${vapid.publica}`;
}

async function cifrar(texto, p256dh, auth) {
  const uaPub = deB64u(p256dh); const segredo = deB64u(auth);
  const efem = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', efem.publicKey));
  const uaChave = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaChave }, efem.privateKey, 256));
  const prkChave = await hmac(segredo, ecdh);
  const ikm = await hmac(prkChave, junta(enc.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sal, ikm);
  const cek = (await hmac(prk, junta(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, junta(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const chaveAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifra = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chaveAes, junta(enc.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return junta(sal, rs, new Uint8Array([asPub.length]), asPub, cifra);
}

async function enviar(env, r, vapid, corpo) {
  try {
    const resp = await fetch(r.endpoint, {
      method: 'POST',
      headers: { Authorization: await assinaturaVapid(r.endpoint, vapid), TTL: '86400', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' },
      body: await cifrar(corpo, r.p256dh, r.auth),
    });
    if (resp.status === 404 || resp.status === 410) await env.DB.prepare('DELETE FROM push_inscricoes WHERE endpoint = ?').bind(r.endpoint).run();
    else if (!resp.ok) console.log('push', resp.status, await resp.text());
    return resp.ok;
  } catch (e) { console.log('push erro', e.message); return false; }
}
export async function notificarInscricao(env, r, msg) { return enviar(env, r, await chavesVapid(env), JSON.stringify(msg)); }

// Envia para todas as inscrições que aceitam esse tipo de aviso ('mudancas' ou 'lembretes')
export async function notificar(env, tipo, msg, { exceto } = {}) {
  const { results } = await env.DB.prepare(`SELECT * FROM push_inscricoes WHERE ${tipo === 'lembretes' ? 'lembretes' : 'mudancas'} = 1`).all();
  const alvo = results.filter((r) => !exceto || r.nome !== exceto);
  if (!alvo.length) return 0;
  const vapid = await chavesVapid(env);
  const corpo = JSON.stringify(msg);
  const ok = await Promise.all(alvo.map((r) => enviar(env, r, vapid, corpo)));
  return ok.filter(Boolean).length;
}
