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
  `CREATE TABLE IF NOT EXISTS registros (id INTEGER PRIMARY KEY AUTOINCREMENT, em INTEGER NOT NULL, nome TEXT, acao TEXT NOT NULL, detalhe TEXT, aparelho TEXT, local TEXT)`,
  `CREATE INDEX IF NOT EXISTS idx_registros_em ON registros(em)`,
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
  if (id === 'igreja') return 'Igreja toda';
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'espacos'").first();
  return (JSON.parse(r?.value || '[]').find((e) => e.id === id) || {}).nome || '';
}
async function resumoEvento(env, ev) {
  if (ev.type === 'recesso') return `Recesso de ${dataCurta(ev.date)}${ev.end_date && ev.end_date !== ev.date ? ` a ${dataCurta(ev.end_date)}` : ''}`;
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
  const { results: eventos } = await env.DB.prepare("SELECT * FROM events WHERE type != 'recesso'").all();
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
  await env.DB.prepare('DELETE FROM registros WHERE em < ?').bind(Date.now() - 90 * 864e5).run(); // guarda 90 dias
}

// ---------- registro de acessos (área do administrador) ----------
function aparelhoDe(req) {
  const ua = req.headers.get('User-Agent') || '';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Outro';
  const nav = /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /CriOS|Chrome\//.test(ua) && !/Edg/.test(ua) ? 'Chrome' : /Edg/.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Navegador';
  const modo = req.headers.get('X-Mapv-Modo') === 'app' ? 'app instalado' : nav;
  return `${so} · ${modo}`;
}
const localDe = (req) => req.cf?.city || null;
function registrar(ctx, env, req, nome, acao, detalhe = null) {
  ctx.waitUntil(env.DB.prepare('INSERT INTO registros (em, nome, acao, detalhe, aparelho, local) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), nome || null, acao, detalhe, aparelhoDe(req), localDe(req)).run().catch((e) => console.log(e)));
}
async function hashSenha(senha) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mapv-adm:' + senha));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function ehAdmin(env, req, s) {
  const dada = req.headers.get('X-Mapv-Admin') || '';
  if (!dada) return false;
  if (env.ADMIN_SENHA) return dada === env.ADMIN_SENHA;
  return !!s.admin_senha && (await hashSenha(dada)) === s.admin_senha;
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
    registrar(ctx, env, req, decodeURIComponent(req.headers.get('X-Mapv-Nome') || '') || null, 'Criou o código da igreja');
    return json({ ok: true });
  }

  const quem = decodeURIComponent(req.headers.get('X-Mapv-Nome') || '').slice(0, 60) || 'Pastor';
  if (!codigo || req.headers.get('X-Mapv-Codigo') !== codigo) {
    if (codigo && req.headers.get('X-Mapv-Codigo')) registrar(ctx, env, req, req.headers.get('X-Mapv-Nome') ? quem : null, 'Errou o código da igreja');
    return json({ erro: 'Código de acesso incorreto.' }, 401);
  }
  const body = ['POST', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : null;

  // ---------- administrador ----------
  if (path.startsWith('/admin/')) {
    const pessoa = req.headers.get('X-Mapv-Nome') ? quem : null;
    const senhaGuardada = s.admin_senha || null;
    if (path === '/admin/estado') return json({ temSenha: !!(env.ADMIN_SENHA || senhaGuardada) });
    if (path === '/admin/criar' && req.method === 'POST') {
      if (env.ADMIN_SENHA || senhaGuardada) return json({ erro: 'A senha do administrador já foi criada.' }, 409);
      if (!body?.senha || String(body.senha).length < 6) return json({ erro: 'Use pelo menos 6 caracteres.' }, 400);
      await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('admin_senha', ?)").bind(await hashSenha(String(body.senha))).run();
      registrar(ctx, env, req, pessoa, 'Criou a senha do administrador');
      return json({ ok: true });
    }
    const dada = req.headers.get('X-Mapv-Admin') || '';
    const ok = await ehAdmin(env, req, s);
    if (!ok) { if (dada) registrar(ctx, env, req, pessoa, 'Errou a senha do administrador'); return json({ erro: 'Senha do administrador incorreta.' }, 403); }
    if (path === '/admin/verificar') return json({ ok: true });
    if (path === '/admin/entrar') { registrar(ctx, env, req, pessoa, 'Entrou na área do administrador'); return json({ ok: true }); }
    if (path === '/admin/registros') {
      const dias = Math.min(90, Math.max(1, +url.searchParams.get('dias') || 30));
      const { results } = await env.DB.prepare('SELECT em, nome, acao, detalhe, aparelho, local FROM registros WHERE em >= ? ORDER BY em DESC LIMIT 1500').bind(Date.now() - dias * 864e5).all();
      const { results: ult } = await env.DB.prepare(`SELECT nome, MAX(em) AS ultimo, COUNT(*) AS total,
          (SELECT aparelho FROM registros r2 WHERE r2.nome = r.nome ORDER BY em DESC LIMIT 1) AS aparelho
        FROM registros r WHERE nome IS NOT NULL AND acao NOT LIKE 'Errou%' GROUP BY nome`).all();
      const { results: push } = await env.DB.prepare('SELECT nome, COUNT(*) AS n FROM push_inscricoes GROUP BY nome').all();
      // resumo de tudo o que está guardado (90 dias): por pessoa e por tipo de ação
      const { results: resumo } = await env.DB.prepare(`SELECT nome, acao, COUNT(*) AS n, MIN(em) AS primeiro, MAX(em) AS ultimo,
          MAX(CASE WHEN aparelho LIKE '%app instalado%' THEN 1 ELSE 0 END) AS instalado
        FROM registros WHERE nome IS NOT NULL GROUP BY nome, acao`).all();
      return json({ registros: results, pessoas: ult, resumo, notificacoes: push, lideres: JSON.parse(s.lideres || '[]') });
    }
    return json({ erro: 'Caminho não encontrado.' }, 404);
  }

  if (path === '/tudo' && req.method === 'GET') {
    // "abriu a agenda": no máximo um registro a cada 30 minutos por pessoa e aparelho
    const ap = aparelhoDe(req);
    const recente = await env.DB.prepare("SELECT 1 FROM registros WHERE nome = ? AND aparelho = ? AND acao IN ('Abriu a agenda', 'Fez login') AND em > ?").bind(quem, ap, Date.now() - 30 * 60e3).first();
    if (req.headers.get('X-Mapv-Login') === '1') registrar(ctx, env, req, quem, 'Fez login');
    else if (!recente) registrar(ctx, env, req, quem, 'Abriu a agenda');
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
    if (!(await env.DB.prepare("SELECT 1 FROM registros WHERE nome = ? AND acao = 'Ativou as notificações' AND aparelho = ?").bind(quem, aparelhoDe(req)).first())) registrar(ctx, env, req, quem, 'Ativou as notificações');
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

  if ((path === '/espacos' || path === '/lideres') && req.method === 'PUT' && !(await ehAdmin(env, req, s))) {
    return json({ erro: 'Só o administrador pode mudar líderes e espaços.' }, 403);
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
    registrar(ctx, env, req, quem, 'Mudou a lista de líderes ou espaços');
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
    registrar(ctx, env, req, quem, 'Marcou um evento', `${criado.title} — ${await resumoEvento(env, criado)}`);
    avisar(ctx, env, { titulo: `${criado.type === 'recesso' ? 'Recesso marcado' : 'Novo evento'}: ${criado.title}`, corpo: `${await resumoEvento(env, criado)}\nMarcado por ${quem}`, url: '/#inicio' }, quem);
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
    registrar(ctx, env, req, quem, pulados.length ? 'Cancelou um dia de evento' : 'Alterou um evento', pulados.length ? `${novo.title} — ${dataCurta(pulados[0])}` : `${novo.title} — ${await resumoEvento(env, novo)}`);
    if (pulados.length) avisar(ctx, env, { titulo: `Cancelado em ${dataCurta(pulados[0])}: ${novo.title}`, corpo: `Só nesse dia; as outras datas continuam.\nCancelado por ${quem}`, url: '/#inicio' }, quem);
    else avisar(ctx, env, { titulo: `${novo.type === 'recesso' ? 'Recesso alterado' : 'Evento alterado'}: ${novo.title}`, corpo: `${await resumoEvento(env, novo)}\nAlterado por ${quem}`, url: '/#inicio' }, quem);
    return json(novo);
  }
  if (m && req.method === 'DELETE') {
    const antes = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(m[1]).first();
    await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(m[1]).run();
    if (antes) registrar(ctx, env, req, quem, 'Apagou um evento', `${antes.title} — ${await resumoEvento(env, antes)}`);
    if (antes) avisar(ctx, env, { titulo: `${antes.type === 'recesso' ? 'Recesso apagado' : 'Evento apagado'}: ${antes.title}`, corpo: `${await resumoEvento(env, antes)}\nApagado por ${quem}`, url: '/#inicio' }, quem);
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
