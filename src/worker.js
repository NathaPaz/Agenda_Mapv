// Agenda MAPV — API (Cloudflare Worker + D1). O site em si fica em /public.
import { notificar, notificarInscricao, chavesVapid } from './push.js';
import { iso, deIso, somaDias, datasDoEvento } from '../public/recorrencia.js';
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

const CAMPOS = ['title', 'type', 'space', 'date', 'end_date', 'all_day', 'start', 'end', 'recur', 'until', 'skips', 'leader', 'notes'];
const ESPACOS_PADRAO = [
  { id: 'templo', nome: 'Templo' },
  { id: 'salao', nome: 'Salão social' },
  { id: 'kids', nome: 'Sala das crianças' },
  { id: 'gabinete', nome: 'Gabinete pastoral' },
];

const LIDERES_PADRAO = [
  { titulo: 'Apóstolo', nome: 'Alexandro' }, { titulo: 'Apóstola', nome: 'Vanderleia' },
  ...['Heitor', 'Leandro', 'Lívio', 'Nathan', 'Odair', 'Vagner'].map((nome) => ({ titulo: 'Pastor', nome })),
  ...['Lorrana', 'Monique', 'Rita', 'Sara', 'Bruna', 'Rosane', 'Dienifer'].map((nome) => ({ titulo: 'Pastora', nome })),
];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'outro', space TEXT NOT NULL DEFAULT 'templo',
    date TEXT NOT NULL, end_date TEXT, all_day INTEGER NOT NULL DEFAULT 0, start TEXT, "end" TEXT,
    recur TEXT NOT NULL DEFAULT 'none', until TEXT, skips TEXT, leader TEXT, notes TEXT,
    created_by TEXT, created_at INTEGER, updated_by TEXT, updated_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_events_date ON events(date)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS push_inscricoes (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, nome TEXT, mudancas INTEGER NOT NULL DEFAULT 1, lembretes INTEGER NOT NULL DEFAULT 1, criado INTEGER)`,
  `CREATE TABLE IF NOT EXISTS avisos_enviados (chave TEXT PRIMARY KEY, em INTEGER)`,
];

let pronto = null;
async function preparar(env) {
  if (!pronto) pronto = (async () => {
    await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('espacos', ?)").bind(JSON.stringify(ESPACOS_PADRAO)).run();
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('lideres', ?)").bind(JSON.stringify(LIDERES_PADRAO)).run();
  })().catch((e) => { pronto = null; throw e; });
  await pronto;
}
async function lerSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

function limpar(b = {}) {
  const ev = {};
  for (const k of CAMPOS) if (k in b) ev[k] = b[k] === '' || b[k] === undefined ? null : b[k];
  if ('all_day' in ev) ev.all_day = ev.all_day ? 1 : 0;
  if (ev.title != null) ev.title = String(ev.title).trim().slice(0, 120);
  for (const k of ['leader', 'notes']) if (ev[k] != null) ev[k] = String(ev[k]).slice(0, k === 'notes' ? 1000 : 80);
  if (ev.date != null && !/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) delete ev.date;
  if (ev.end_date != null && !/^\d{4}-\d{2}-\d{2}$/.test(ev.end_date)) ev.end_date = null;
  if (ev.recur != null && !['none', 'weekly', 'biweekly', 'monthly', 'yearly'].includes(ev.recur)) ev.recur = 'none';
  return ev;
}
const col = (c) => (c === 'end' ? '"end"' : c);

// ---------- textos das notificações ----------
const DIAS_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const hh = (t) => { if (!t) return ''; const [h, m] = t.split(':'); return `${+h}h${m !== '00' ? m : ''}`; };
const dataCurta = (s) => { const d = deIso(s); return `${DIAS_C[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`; };
async function nomeEspaco(env, id) {
  if (id === 'fora') return 'Fora da igreja';
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'espacos'").first();
  return (JSON.parse(r?.value || '[]').find((e) => e.id === id) || {}).nome || '';
}
async function resumoEvento(env, ev) {
  const quando = ev.all_day || !ev.start ? `${dataCurta(ev.date)}, dia todo` : `${dataCurta(ev.date)} às ${hh(ev.start)}`;
  const rep = { weekly: ' (toda semana)', biweekly: ' (a cada 15 dias)', monthly: ' (todo mês)', yearly: ' (todo ano)' }[ev.recur] || '';
  return `${quando}${rep} · ${await nomeEspaco(env, ev.space)}`;
}
const avisar = (ctx, env, msg, quem) => ctx.waitUntil(notificar(env, 'mudancas', { ...msg, tag: 'mudanca-' + Date.now() }, { exceto: quem }).catch((e) => console.log(e)));

// ---------- lembretes (rodam sozinhos a cada 15 minutos) ----------
const FUSO = -3; // horário de Brasília
async function lembretes(env) {
  await preparar(env);
  const agora = new Date(Date.now() + FUSO * 3600e3); // relógio de Brasília nas funções UTC
  const hoje = iso(agora); const amanha = iso(somaDias(deIso(hoje), 1));
  const minAgora = agora.getHours() * 60 + agora.getMinutes();
  const { results: eventos } = await env.DB.prepare('SELECT * FROM events').all();
  const ja = async (chave) => !!(await env.DB.prepare('SELECT 1 FROM avisos_enviados WHERE chave = ?').bind(chave).first());
  const marcar = (chave) => env.DB.prepare('INSERT OR IGNORE INTO avisos_enviados (chave, em) VALUES (?, ?)').bind(chave, Date.now()).run();
  const espacos = JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key = 'espacos'").first())?.value || '[]');
  const onde = (id) => (id === 'fora' ? 'Fora da igreja' : (espacos.find((e) => e.id === id) || {}).nome || '');

  // 1 hora antes de cada evento de hoje
  for (const ev of eventos) {
    if (ev.all_day || !ev.start || !datasDoEvento(ev, hoje, hoje).length) continue;
    const [h, m] = ev.start.split(':').map(Number); const ini = h * 60 + m;
    const chave = `1h|${ev.id}|${hoje}`;
    if (minAgora >= ini - 60 && minAgora < ini && !(await ja(chave))) {
      await marcar(chave);
      await notificar(env, 'lembretes', { titulo: `Daqui a pouco: ${ev.title}`, corpo: `Hoje às ${hh(ev.start)} · ${onde(ev.space)}`, url: '/#inicio', tag: chave });
    }
  }
  // véspera, às 18h: o que tem amanhã na igreja
  if (minAgora >= 18 * 60 && !(await ja(`vespera|${amanha}`))) {
    const deAmanha = eventos.filter((ev) => datasDoEvento(ev, amanha, amanha).length)
      .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    await marcar(`vespera|${amanha}`);
    if (deAmanha.length) {
      const lista = deAmanha.slice(0, 4).map((ev) => `${ev.all_day || !ev.start ? 'Dia todo' : hh(ev.start)} ${ev.title}`).join(' · ');
      await notificar(env, 'lembretes', { titulo: `Amanhã na igreja: ${deAmanha.length} ${deAmanha.length === 1 ? 'evento' : 'eventos'}`, corpo: lista + (deAmanha.length > 4 ? ' …' : ''), url: '/#inicio', tag: `vespera|${amanha}` });
    }
  }
  await env.DB.prepare('DELETE FROM avisos_enviados WHERE em < ?').bind(Date.now() - 4 * 864e5).run();
}

async function api(req, env, url, ctx) {
  await preparar(env);
  const path = url.pathname.replace(/^\/api/, '');
  const s = await lerSettings(env);
  const codigo = env.CODIGO_ACESSO || s.codigo || null;

  if (path === '/saude') return json({ ok: true, temCodigo: !!codigo, lideres: JSON.parse(s.lideres || '[]') });

  // Primeiro acesso: quem entrar primeiro cria o código dos pastores
  if (path === '/criar-codigo' && req.method === 'POST') {
    if (codigo) return json({ erro: 'O código de acesso já existe.' }, 409);
    const { codigo: novo } = await req.json().catch(() => ({}));
    if (!novo || String(novo).trim().length < 4) return json({ erro: 'Use pelo menos 4 caracteres.' }, 400);
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('codigo', ?)").bind(String(novo).trim()).run();
    return json({ ok: true });
  }

  if (!codigo || req.headers.get('X-Mapv-Codigo') !== codigo) return json({ erro: 'Código de acesso incorreto.' }, 401);
  const quem = decodeURIComponent(req.headers.get('X-Mapv-Nome') || '').slice(0, 60) || 'Pastor';
  const body = ['POST', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : null;

  if (path === '/tudo' && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM events ORDER BY date, start').all();
    return json({ eventos: results, espacos: JSON.parse(s.espacos || '[]'), lideres: JSON.parse(s.lideres || '[]'), agora: Date.now() });
  }

  // ---------- notificações ----------
  if (path === '/push/chave' && req.method === 'GET') return json({ chave: (await chavesVapid(env)).publica });
  if (path === '/push/inscrever' && req.method === 'POST') {
    const i = body?.inscricao;
    if (!i?.endpoint || !i?.keys?.p256dh || !i?.keys?.auth) return json({ erro: 'Inscrição inválida.' }, 400);
    await env.DB.prepare(`INSERT INTO push_inscricoes (endpoint, p256dh, auth, nome, mudancas, lembretes, criado) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, nome = excluded.nome, mudancas = excluded.mudancas, lembretes = excluded.lembretes`)
      .bind(i.endpoint, i.keys.p256dh, i.keys.auth, quem, body.mudancas === false ? 0 : 1, body.lembretes === false ? 0 : 1, Date.now()).run();
    return json({ ok: true });
  }
  if (path === '/push/remover' && req.method === 'POST') {
    await env.DB.prepare('DELETE FROM push_inscricoes WHERE endpoint = ?').bind(String(body?.endpoint || '')).run();
    return json({ ok: true });
  }
  if (path === '/push/teste' && req.method === 'POST') {
    const r = await env.DB.prepare('SELECT * FROM push_inscricoes WHERE endpoint = ?').bind(String(body?.endpoint || '')).first();
    if (!r) return json({ erro: 'Este aparelho não está inscrito.' }, 404);
    const n = await notificarUm(env, r);
    return n ? json({ ok: true }) : json({ erro: 'O aviso de teste não foi entregue.' }, 502);
  }

  if (path === '/espacos' && req.method === 'PUT') {
    const lista = (Array.isArray(body?.espacos) ? body.espacos : [])
      .filter((e) => e && e.id && e.nome).slice(0, 20)
      .map((e) => ({ id: String(e.id).slice(0, 30), nome: String(e.nome).trim().slice(0, 40) }));
    if (!lista.length) return json({ erro: 'Deixe pelo menos um espaço.' }, 400);
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('espacos', ?)").bind(JSON.stringify(lista)).run();
    return json({ espacos: lista });
  }

  if (path === '/lideres' && req.method === 'PUT') {
    const lista = (Array.isArray(body?.lideres) ? body.lideres : [])
      .filter((l) => l && l.nome && l.titulo).slice(0, 60)
      .map((l) => ({ titulo: String(l.titulo).slice(0, 20), nome: String(l.nome).trim().slice(0, 40) }));
    if (!lista.length) return json({ erro: 'Deixe pelo menos um líder.' }, 400);
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('lideres', ?)").bind(JSON.stringify(lista)).run();
    return json({ lideres: lista });
  }

  if (path === '/eventos' && req.method === 'POST') {
    const ev = limpar(body);
    if (!ev.title || !ev.date) return json({ erro: 'Dê um nome e uma data ao evento.' }, 400);
    ev.id = crypto.randomUUID().slice(0, 12);
    ev.created_by = quem; ev.updated_by = quem; ev.created_at = ev.updated_at = Date.now();
    const cols = Object.keys(ev);
    await env.DB.prepare(`INSERT INTO events (${cols.map(col).join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
      .bind(...cols.map((c) => ev[c] ?? null)).run();
    const criado = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(ev.id).first();
    avisar(ctx, env, { titulo: `Novo evento: ${criado.title}`, corpo: `${await resumoEvento(env, criado)}\nMarcado por ${quem}`, url: '/#inicio' }, quem);
    return json(criado, 201);
  }

  const m = path.match(/^\/eventos\/([\w-]+)$/);
  if (m && req.method === 'PUT') {
    const antes = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(m[1]).first();
    if (!antes) return json({ erro: 'Evento não encontrado.' }, 404);
    const ev = limpar(body);
    ev.updated_by = quem; ev.updated_at = Date.now();
    const cols = Object.keys(ev);
    await env.DB.prepare(`UPDATE events SET ${cols.map((c) => `${col(c)} = ?`).join(', ')} WHERE id = ?`)
      .bind(...cols.map((c) => ev[c] ?? null), m[1]).run();
    const novo = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(m[1]).first();
    const pulados = (novo.skips || '').split(',').filter((d) => d && !(antes.skips || '').split(',').includes(d));
    if (pulados.length) avisar(ctx, env, { titulo: `Cancelado em ${dataCurta(pulados[0])}: ${novo.title}`, corpo: `Só nesse dia; as outras datas continuam.\nCancelado por ${quem}`, url: '/#inicio' }, quem);
    else avisar(ctx, env, { titulo: `Evento alterado: ${novo.title}`, corpo: `${await resumoEvento(env, novo)}\nAlterado por ${quem}`, url: '/#inicio' }, quem);
    return json(novo);
  }
  if (m && req.method === 'DELETE') {
    const antes = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(m[1]).first();
    await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(m[1]).run();
    if (antes) avisar(ctx, env, { titulo: `Evento apagado: ${antes.title}`, corpo: `${await resumoEvento(env, antes)}\nApagado por ${quem}`, url: '/#inicio' }, quem);
    return json({ ok: true });
  }
  return json({ erro: 'Caminho não encontrado.' }, 404);
}

async function notificarUm(env, r) {
  return notificarInscricao(env, r, { titulo: 'Notificações ativadas', corpo: 'Você vai receber os avisos da agenda da igreja neste aparelho.', url: '/#inicio', tag: 'teste' });
}

export default {
  async scheduled(evento, env, ctx) { ctx.waitUntil(lembretes(env)); },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url, ctx); }
      catch (e) { console.log(e); return json({ erro: 'Erro no servidor: ' + e.message }, 500); }
    }
    return env.ASSETS.fetch(req);
  },
};
