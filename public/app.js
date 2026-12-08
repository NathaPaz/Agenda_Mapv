import { icone, TIPOS } from './icones.js';
import { p2, iso, deIso, somaDias, datasDoEvento } from './recorrencia.js';

// ================= Utilidades de data =================
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DIAS_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const REPETE = { none: 'Não repete', weekly: 'Toda semana', biweekly: 'A cada 15 dias', monthly: 'Todo mês', yearly: 'Todo ano' };
const inicioSemana = (d) => somaDias(d, -d.getDay());
const paraMin = (t) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
const hora = (t) => { if (!t) return ''; const [h, m] = t.split(':'); return `${+h}h${m !== '00' ? m : ''}`; };
const minHora = (m) => hora(`${p2(Math.floor(m / 60) % 24)}:${p2(m % 60)}`);
const hojeIso = () => iso(new Date());
const agoraMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const diaNome = (s) => { const d = deIso(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
function diaRelativo(s) {
  const h = hojeIso();
  if (s === h) return 'Hoje';
  if (s === iso(somaDias(deIso(h), 1))) return 'Amanhã';
  return capital(diaNome(s));
}
const DIA_TODO = { ini: 7 * 60, fim: 22 * 60 }; // como um evento de dia inteiro ocupa o espaço

// ================= Estado =================
const guardar = {
  ler(k, padrao) { try { const v = localStorage.getItem(k); return v == null ? padrao : JSON.parse(v); } catch { return padrao; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
  tirar(k) { try { localStorage.removeItem(k); } catch { /* */ } },
};
const S = {
  modo: 'api', codigo: guardar.ler('mapv-codigo', null), nome: guardar.ler('mapv-nome', ''),
  eventos: [], espacos: [], vista: 'inicio', cursor: new Date(), filtro: 'todos', diaLente: hojeIso(),
};
S.adminSenha = guardar.ler('mapv-adm', null);
S.lideres = [
  { titulo: 'Apóstolo', nome: 'Alexandro' }, { titulo: 'Apóstola', nome: 'Vanderleia' },
  ...['Heitor', 'Leandro', 'Lívio', 'Nathan', 'Odair', 'Vagner'].map((nome) => ({ titulo: 'Pastor', nome })),
  ...['Lorrana', 'Monique', 'Rita', 'Sara', 'Bruna', 'Rosane', 'Dienifer'].map((nome) => ({ titulo: 'Pastora', nome })),
];
const TITULOS = ['Apóstolo', 'Apóstola', 'Pastor', 'Pastora'];
const nomeLider = (l) => `${l.titulo} ${l.nome}`;
function opcoesLideres(atual) {
  const grupos = [['Apóstolos', ['Apóstolo', 'Apóstola']], ['Pastores', ['Pastor', 'Pastora']]];
  const usados = new Set();
  const html = grupos.map(([rot, tits]) => {
    const ls = S.lideres.filter((l) => tits.includes(l.titulo)); ls.forEach((l) => usados.add(l));
    return ls.length ? `<optgroup label="${rot}">${ls.map((l) => `<option ${nomeLider(l) === atual ? 'selected' : ''}>${esc(nomeLider(l))}</option>`).join('')}</optgroup>` : '';
  }).join('');
  const outros = S.lideres.filter((l) => !usados.has(l)).map((l) => `<option ${nomeLider(l) === atual ? 'selected' : ''}>${esc(nomeLider(l))}</option>`).join('');
  return `<option value="" ${atual ? '' : 'selected'} disabled>Escolha seu nome</option>${html}${outros}`;
}
const linhaLider = (l) => `<div class="esp-linha"><select class="entrada lider-tit" aria-label="Título">${TITULOS.map((t) => `<option ${t === l.titulo ? 'selected' : ''}>${t}</option>`).join('')}</select><input class="entrada" value="${esc(l.nome)}" placeholder="Nome" aria-label="Nome" maxlength="40"><button type="button" class="botao-redondo" data-tirar-lider aria-label="Remover">${icone('apagar', 'ic-p')}</button></div>`;
function escolherPessoa(depois) {
  const obrigatorio = !S.lideres.some((l) => nomeLider(l) === S.nome);
  abrirFolha(`
    <div class="painel-cab"><h2>Quem está usando?</h2>${obrigatorio ? '' : `<button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button>`}</div>
    <p class="nota-rodape" style="margin:-6px 4px 16px">${obrigatorio ? 'Escolha seu nome para continuar. Ele' : 'Seu nome'} aparece em tudo que você marcar ou alterar.</p>
    <div class="pessoas">${S.lideres.map((l) => `<button class="pessoa${nomeLider(l) === S.nome ? ' sou' : ''}" data-nome="${esc(nomeLider(l))}"><small>${l.titulo}</small>${esc(l.nome)}</button>`).join('')}</div>`, (p) => {
    p.querySelectorAll('[data-nome]').forEach((b) => b.onclick = () => {
      S.nome = b.dataset.nome; guardar.por('mapv-nome', S.nome); fecharFolha(); desenhar(); avisar(`Olá, ${S.nome}`);
      if (S.push.inscrito) salvarPrefsPush();
      setTimeout(() => { if (exigirPush()) return; if (depois) depois(); }, 300);
    });
  }, obrigatorio);
}
const garantirPessoa = () => { if (S.lideres.some((l) => nomeLider(l) === S.nome)) return !exigirPush(); S.nome = ''; escolherPessoa(); return false; };
const $app = document.getElementById('app');
const espacoNome = (id) => (id === 'igreja' ? 'Igreja toda' : id === 'fora' ? 'Fora da igreja' : S.espacos.find((e) => e.id === id)?.nome || 'Espaço removido');

// ================= Dados de demonstração (prévia sem servidor) =================
function dadosDemo() {
  const h = new Date(); const dom = inicioSemana(h);
  const d = (n) => iso(somaDias(dom, n));
  const desde = (n) => iso(somaDias(dom, n - 7 * 48)); // séries que já vêm do começo do ano
  const mesQueVem = new Date(h.getFullYear(), h.getMonth() + 1, 1);
  const sab = (n) => iso(somaDias(inicioSemana(somaDias(mesQueVem, 7 * n)), 6));
  let id = 0; const ev = (o) => ({ id: 'd' + (++id), all_day: 0, recur: 'none', space: 'templo', created_by: 'Pastora Lorrana', updated_by: 'Pastora Lorrana', ...o });
  return {
    espacos: [{ id: 'templo', nome: 'Templo' }, { id: 'salao', nome: 'Salão social' }, { id: 'kids', nome: 'Sala das crianças' }, { id: 'gabinete', nome: 'Gabinete pastoral' }],
    eventos: [
      ev({ created_by: 'Pastora Rosane', updated_by: 'Pastora Rosane', title: 'Escola bíblica', type: 'estudo', date: desde(-14), start: '09:30', end: '11:00', recur: 'weekly', space: 'salao' }),
      ev({ title: 'Ministério infantil', type: 'criancas', date: desde(-14), start: '18:00', end: '20:00', recur: 'weekly', space: 'kids' }),
      ev({ created_by: 'Apóstola Vanderleia', updated_by: 'Apóstola Vanderleia', title: 'Reunião de pastores', type: 'reuniao', date: desde(-13), start: '09:00', end: '10:30', recur: 'biweekly', space: 'gabinete' }),
      ev({ title: 'Círculo de oração', type: 'oracao', date: desde(-12), start: '19:30', end: '21:00', recur: 'weekly', leader: 'Pastora Lorrana' }),
      ev({ title: 'Célula Partenon', type: 'celula', date: desde(-11), start: '20:00', end: '21:30', recur: 'biweekly', space: 'fora', notes: 'Casa da irmã Rute' }),
      ev({ created_by: 'Pastor Leandro', updated_by: 'Pastora Monique', title: 'Ensaio do louvor', type: 'louvor', date: desde(-9), start: '19:30', end: '22:00', recur: 'weekly', leader: 'Ministério de louvor' }),
      ev({ created_by: 'Pastor Heitor', updated_by: 'Pastor Heitor', title: 'Culto de jovens', type: 'jovens', date: desde(-8), start: '19:30', end: '22:00', recur: 'biweekly', space: 'salao' }),
      ev({ created_by: 'Pastor Odair', updated_by: 'Pastor Odair', title: 'Limpeza do templo', type: 'manutencao', date: desde(6), start: '08:00', end: '12:00', recur: 'monthly' }),
      ev({ created_by: 'Pastor Vagner', updated_by: 'Pastor Vagner', title: 'Ensaio do casamento', type: 'casamento', date: d(5), start: '18:30', end: '20:00' }),
      ev({ created_by: 'Pastor Vagner', updated_by: 'Pastora Rita', title: 'Casamento de Lucas e Ana', type: 'casamento', date: d(6), start: '16:00', end: '19:00', leader: 'Pastor Vagner' }),
      ev({ title: 'Santa Ceia', type: 'culto', date: desde(7), start: '18:00', end: '20:30', recur: 'monthly', leader: 'Pastores' }),
      ev({ created_by: 'Pastor Lívio', updated_by: 'Pastor Lívio', title: 'Batismo nas águas', type: 'batismo', date: d(13), start: '09:00', end: '12:00', space: 'fora', notes: 'Chácara Bom Pastor' }),
      ev({ created_by: 'Pastora Sara', updated_by: 'Pastora Bruna', title: 'Cantata de Natal', type: 'louvor', date: iso(new Date(h.getFullYear(), 11, 20)), start: '19:00', end: '21:30' }),
      ev({ title: 'Culto de ano novo', type: 'culto', date: iso(new Date(h.getFullYear(), 11, 31)), start: '22:00', end: '23:59' }),
      ev({ created_by: 'Apóstolo Alexandro', updated_by: 'Pastora Rosane', title: 'Conferência Palavra de Vida', type: 'conferencia', date: sab(1), end_date: iso(somaDias(deIso(sab(1)), 1)), start: '09:00', end: '21:00', leader: 'Pastores' }),
      ev({ created_by: 'Pastora Dienifer', updated_by: 'Pastora Dienifer', title: 'Retiro de jovens', type: 'jovens', date: sab(3), end_date: iso(somaDias(deIso(sab(3)), 1)), all_day: 1, space: 'fora' }),
      ev({ title: 'Aniversário da igreja', type: 'conferencia', date: iso(new Date(h.getFullYear() + 1, 2, 14)), start: '18:00', end: '22:00', recur: 'yearly' }),
    ],
  };
}
const demo = {
  carregar() { const x = guardar.ler('mapv-demo-v4', null); return x || dadosDemo(); },
  salvar() { guardar.por('mapv-demo-v4', { eventos: S.eventos, espacos: S.espacos, lideres: S.lideres }); },
};

// ================= Comunicação com o servidor =================
async function chamar(metodo, caminho, corpo) {
  if (S.modo === 'demo') {
    if (caminho === '/admin/estado') return { temSenha: true };
    if (caminho === '/admin/entrar' || caminho === '/admin/criar' || caminho === '/admin/verificar') return { ok: true };
    if (caminho.startsWith('/admin/registros')) return registrosDemo();
    if (caminho === '/eventos' && metodo === 'POST') { const ev = { ...corpo, id: 'n' + Date.now().toString(36), created_by: S.nome || 'Você', updated_by: S.nome || 'Você', updated_at: Date.now() }; S.eventos.push(ev); demo.salvar(); return ev; }
    const m = caminho.match(/^\/eventos\/(.+)$/);
    if (m && metodo === 'PUT') { const i = S.eventos.findIndex((e) => e.id === m[1]); S.eventos[i] = { ...S.eventos[i], ...corpo, updated_by: S.nome || 'Você', updated_at: Date.now() }; demo.salvar(); return S.eventos[i]; }
    if (m && metodo === 'DELETE') { S.eventos = S.eventos.filter((e) => e.id !== m[1]); demo.salvar(); return { ok: true }; }
    if (caminho === '/espacos') { S.espacos = corpo.espacos; demo.salvar(); return { espacos: S.espacos }; }
    if (caminho === '/lideres') { S.lideres = corpo.lideres; demo.salvar(); return { lideres: S.lideres }; }
    return {};
  }
  const r = await fetch('/api' + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-Mapv-Codigo': S.codigo || '', 'X-Mapv-Nome': encodeURIComponent(S.nome || ''), 'X-Mapv-Modo': instalado() ? 'app' : 'navegador', ...(S.acabouDeEntrar && caminho === '/tudo' ? { 'X-Mapv-Login': '1' } : {}), ...(S.adminSenha ? { 'X-Mapv-Admin': S.adminSenha } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(dados.erro || 'Não foi possível falar com o servidor.'); e.status = r.status; throw e; }
  return dados;
}

// ================= Recorrência e ocupação =================
function instancias(a, b, filtro = 'todos') {
  const lista = [];
  for (const ev of S.eventos) {
    if (ev.type === 'recesso') continue; // recesso é período, tratado à parte
    if (filtro !== 'todos' && ev.space !== filtro) continue;
    for (const data of datasDoEvento(ev, a, b)) {
      const diaTodo = !!ev.all_day || !ev.start;
      const ini = diaTodo ? DIA_TODO.ini : paraMin(ev.start);
      let fim = diaTodo ? DIA_TODO.fim : (paraMin(ev.end) ?? ini + 60);
      if (fim <= ini) fim = Math.min(24 * 60, ini + 60);
      lista.push({ ev, data, ini, fim, diaTodo });
    }
  }
  return lista.sort((x, y) => x.data.localeCompare(y.data) || (y.diaTodo - x.diaTodo) || x.ini - y.ini);
}
const porDia = (lista) => lista.reduce((m, i) => ((m[i.data] ||= []).push(i), m), {});
function minutosOcupados(lista) { // une sobreposições
  const iv = lista.filter((i) => i.ev.space !== 'fora').map((i) => [i.ini, i.fim]).sort((a, b) => a[0] - b[0]);
  let total = 0, ca = -1, cb = -1;
  for (const [a, b] of iv) { if (a > cb) { total += cb - ca; ca = a; cb = b; } else cb = Math.max(cb, b); }
  return total + (cb - ca);
}
const textoHoras = (min) => (min <= 0 ? 'livre' : min < 60 ? `${min} min ocupado` : `${Math.round(min / 60 * 10) / 10}`.replace('.', ',') + ' h ocupado');
const quando = (i) => (i.diaTodo ? 'Dia inteiro' : `${hora(i.ev.start)} – ${minHora(i.fim)}`);

// conflitos de um evento novo/editado com os que já existem no mesmo espaço
// ---------- Recesso: período com cor própria, dias seguidos formam uma faixa ----------
const ehRecesso = (ev) => ev.type === 'recesso';
function diasDeRecesso(a, b) { // { 'aaaa-mm-dd': { ev, ini, fim } }
  const mapa = {};
  for (const ev of S.eventos.filter(ehRecesso)) {
    const fimEv = ev.end_date || ev.date;
    for (let d = deIso(ev.date); iso(d) <= fimEv; d = somaDias(d, 1)) {
      const s = iso(d); if (s < a || s > b) continue;
      mapa[s] = { ev, ini: s === ev.date, fim: s === fimEv };
    }
  }
  return mapa;
}
const periodo = (ini, fim) => { const a = deIso(ini), b = deIso(fim); const n = Math.round((b - a) / 864e5) + 1;
  return { texto: ini === fim ? `${a.getDate()}/${a.getMonth() + 1}` : `${a.getDate()}/${a.getMonth() + 1} a ${b.getDate()}/${b.getMonth() + 1}`, dias: n }; };

// Cultos fixos: todos já sabem, por isso não viram evento (sem aviso e sem "próximo evento").
// Aparecem marcados no calendário e entram no aviso de choque de horário do espaço principal.
const CULTOS_FIXOS = [
  { dia: 0, nome: 'Culto de domingo', ini: '19:00', fim: '21:00' },
  { dia: 4, nome: 'Culto de quinta', ini: '20:00', fim: '22:00', semFim: true },
];
const fixosDoDia = (s) => CULTOS_FIXOS.filter((c) => deIso(s).getDay() === c.dia);
const horaFixo = (c) => (c.semFim ? `às ${hora(c.ini)}` : `das ${hora(c.ini)} às ${hora(c.fim)}`);

function conflitos(cand) {
  if (!cand.date || !cand.space || cand.space === 'fora') return [];
  const a = cand.date; const b = iso(somaDias(deIso(cand.date), cand.recur && cand.recur !== 'none' ? 365 : 60));
  const minhas = datasDoEvento(cand, a, b).slice(0, 80);
  if (!minhas.length) return [];
  const ini = cand.all_day || !cand.start ? DIA_TODO.ini : paraMin(cand.start);
  let fim = cand.all_day || !cand.start ? DIA_TODO.fim : (paraMin(cand.end) ?? ini + 60);
  if (fim <= ini) fim = ini + 60;
  const outras = porDia(instancias(minhas[0], minhas[minhas.length - 1], cand.space).filter((i) => i.ev.id !== cand.id));
  const achados = [];
  const rec = diasDeRecesso(minhas[0], minhas[minhas.length - 1]);
  for (const d of minhas) {
    if (rec[d] && cand.type !== 'recesso') { const r = rec[d].ev; achados.push({ ev: { id: 'rec', title: `${r.title} (recesso, ${periodo(r.date, r.end_date || r.date).texto})`, start: null }, data: d, ini: DIA_TODO.ini, fim: DIA_TODO.fim, diaTodo: true }); }
    if (cand.space === S.espacos[0]?.id) for (const c of fixosDoDia(d)) {
      const ci = paraMin(c.ini), cf = paraMin(c.fim);
      if (ci < fim && ini < cf) achados.push({ ev: { id: 'fixo', title: `${c.nome} (culto fixo)`, start: c.ini }, data: d, ini: ci, fim: cf, diaTodo: false });
    }
    for (const o of outras[d] || []) if (o.ini < fim && ini < o.fim) achados.push(o);
  }
  return achados;
}

// ================= Componentes =================
function item(i, comData = false, passado = false) {
  const t = TIPOS[i.ev.type] || TIPOS.outro;
  const fora = i.ev.space === 'fora';
  return `<button class="item${fora ? ' fora' : ''}${passado ? ' passado' : ''}" data-acao="ver" data-id="${i.ev.id}" data-data="${i.data}">
    <span class="item-ic">${icone(t.icone)}</span>
    <span><span class="item-tit">${esc(i.ev.title)}</span><span class="item-meta">${esc(espacoNome(i.ev.space))}</span>${quemLinha(i.ev, true)}</span>
    <span class="item-hora">${i.diaTodo ? 'Dia todo' : hora(i.ev.start)}${comData ? `<small>${esc(diaRelativo(i.data))}</small>` : i.diaTodo ? '' : `<small>até ${minHora(i.fim)}</small>`}</span>
  </button>`;
}
const filtros = () => `<label class="filtro chip">${icone('espaco', 'ic-p')}<span class="sr">Mostrar</span>
  <select data-filtro aria-label="Mostrar espaço">
    <option value="todos" ${S.filtro === 'todos' ? 'selected' : ''}>Todos os espaços</option>
    ${S.espacos.map((e) => `<option value="${e.id}" ${S.filtro === e.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}
    <option value="fora" ${S.filtro === 'fora' ? 'selected' : ''}>Fora da igreja</option>
  </select></label>`;
const passos = (rotuloHoje) => `<div class="passos vidro forte">
  <button class="botao-redondo" data-acao="passo" data-n="-1" aria-label="Anterior">${icone('antes')}</button>
  <button class="passo-hoje" data-acao="passo" data-n="0">${rotuloHoje}</button>
  <button class="botao-redondo" data-acao="passo" data-n="1" aria-label="Próximo">${icone('depois')}</button>
</div>`;

function topo() {
  return `<header class="topo">
    <a class="topo-marca" href="#inicio" data-acao="vista" data-v="inicio"><img src="/logo.png" alt="MAPV"><span class="topo-nome">Agenda da igreja</span></a>
    <button class="eu" data-acao="trocar" title="Trocar de pessoa">${icone('pessoa', 'ic-p')}<span>${esc(S.nome || 'Quem é você?')}</span></button>
    <button class="botao-redondo vidro" data-acao="ajustes" aria-label="Ajustes">${icone('ajustes')}</button>
  </header>`;
}
function doca() {
  const aba = (v, rot) => `<button class="aba" data-acao="vista" data-v="${v}" data-hoje="1" ${S.vista === v ? 'aria-current="page"' : ''}>${icone(v === 'inicio' ? 'culto' : v)}<span>${rot}</span></button>`;
  return `<nav class="doca vidro forte" aria-label="Visões">
    ${aba('inicio', 'Início')}${aba('mes', 'Mês')}${aba('ano', 'Ano')}
    <button class="aba aba-marcar" data-acao="novo">${icone('marcar')}<span>Marcar</span></button>
  </nav>`;
}

// ---------- Início ----------
const quemLinha = (ev, curto = false) => {
  const por = ev.created_by || 'Não informado';
  const alt = ev.updated_by && ev.updated_by !== ev.created_by ? ev.updated_by : '';
  return curto
    ? `<span class="quem">${icone('pessoa', 'ic-p')}${esc(por)}${alt ? ` <em>· alterado por ${esc(alt)}</em>` : ''}</span>`
    : `<div class="quem-bloco"><span>${icone('pessoa', 'ic-p')}Marcado por <b>${esc(por)}</b></span>${alt ? `<span>${icone('pena', 'ic-p')}Alterado por <b>${esc(alt)}</b></span>` : ''}</div>`;
};
function vistaInicio() {
  const hoje = hojeIso(); const agora = agoraMin();
  const futuros = instancias(hoje, iso(somaDias(new Date(), 120))).filter((i) => i.data > hoje || i.fim > agora);
  const [p, ...resto] = futuros; const seguintes = resto.slice(0, 4);
  const andamento = p && p.data === hoje && p.ini <= agora;
  const quandoLongo = (i) => `${diaRelativo(i.data)}${i.diaTodo ? ', o dia todo' : `, das ${hora(i.ev.start)} às ${minHora(i.fim)}`}`;
  const destaque = p ? `<button class="destaque" data-acao="ver" data-id="${p.ev.id}" data-data="${p.data}">
      <span class="destaque-rot">${andamento ? 'Acontecendo agora' : 'Próximo evento'}</span>
      <span class="destaque-tit">${esc(p.ev.title)}</span>
      <span class="destaque-quando">${icone('hora', 'ic-p')}${quandoLongo(p)}</span>
      <span class="destaque-onde">${icone(p.ev.space === 'fora' ? 'local' : 'espaco', 'ic-p')}${esc(espacoNome(p.ev.space))}</span>
      ${quemLinha(p.ev)}
    </button>` : `<div class="vazio placa">${icone('livre')}Nenhum evento marcado nos próximos meses.</div>`;
  const lista = seguintes.map((i) => {
    const d = deIso(i.data);
    return `<button class="seguinte" data-acao="ver" data-id="${i.ev.id}" data-data="${i.data}">
      <span class="seg-data"><b>${d.getDate()}</b>${MESES[d.getMonth()].slice(0, 3)}</span>
      <span class="seg-txt"><span class="seg-tit">${esc(i.ev.title)}</span>
        <span class="seg-meta">${capital(DIAS_CURTO[d.getDay()])} · ${i.diaTodo ? 'dia todo' : hora(i.ev.start)} · ${esc(espacoNome(i.ev.space))}</span>
        ${quemLinha(i.ev, true)}</span>
    </button>`;
  }).join('');
  return `<section class="revela">
    ${(() => { const r = S.eventos.filter(ehRecesso).filter((e) => (e.end_date || e.date) >= hoje && e.date <= iso(somaDias(new Date(), 45))).sort((x, y) => x.date.localeCompare(y.date))[0];
      if (!r) return '';
      const ja = r.date <= hoje;
      return `<button class="rec-aviso" data-acao="ver" data-id="${r.id}" data-data="${r.date}">${icone('recesso')}<span><b>${ja ? 'Em recesso' : esc(r.title)}</b><small>${ja ? `${esc(r.title)} até ${periodo(r.end_date || r.date, r.end_date || r.date).texto}` : `De ${periodo(r.date, r.end_date || r.date).texto}, ${periodo(r.date, r.end_date || r.date).dias} dias`}</small></span></button>`; })()}
    <button class="cta-marcar" data-acao="novo">${icone('marcar')}<span><b>Marcar nova agenda</b><small>Reservar data e espaço da igreja</small></span>${icone('depois', 'ic-p')}</button>
    ${destaque}
    ${lista ? `<h2 class="secao-tit">Em seguida</h2><div class="bloco-lista seguintes">${lista}</div>` : ''}
    <button class="ver-mais" data-acao="vista" data-v="mes" data-hoje="1">Ver o calendário do mês${icone('depois', 'ic-p')}</button>
  </section>`;
}

function vistaMes() {
  const y = S.cursor.getFullYear(), m = S.cursor.getMonth(); const hoje = hojeIso();
  const prim = new Date(y, m, 1, 12); const ini = inicioSemana(prim);
  const ult = new Date(y, m + 1, 0, 12); const fim = somaDias(ult, 6 - ult.getDay());
  const g = porDia(instancias(iso(ini), iso(fim), S.filtro));
  const doMes = instancias(iso(prim), iso(ult), S.filtro);
  const rec = diasDeRecesso(iso(ini), iso(fim));
  const sel = S.selRec; const selA = sel?.ini, selB = sel?.fim || sel?.ini;
  const cels = [];
  for (let d = ini; d <= fim; d = somaDias(d, 1)) {
    const s = iso(d); const its = g[s] || []; const oc = minutosOcupados(its);
    const r = rec[s]; const dom = d.getDay() === 0, sab = d.getDay() === 6;
    const classeRec = r ? ` rec${r.ini || dom ? ' r-ini' : ''}${r.fim || sab ? ' r-fim' : ''}` : '';
    const naSel = sel && selA && s >= (selA < selB ? selA : selB) && s <= (selA < selB ? selB : selA);
    const classeSel = naSel ? ` sel${s === (selA < selB ? selA : selB) || dom ? ' r-ini' : ''}${s === (selA < selB ? selB : selA) || sab ? ' r-fim' : ''}` : '';
    const rotRec = r && (r.ini || dom) ? `<span class="rec-rot">${esc(r.ev.title)}</span>` : '';
    cels.push(`<button class="cel${its.length ? ' tem' : ''}${classeRec}${classeSel}${d.getMonth() !== m ? ' outro-mes' : ''}${s === hoje ? ' hoje' : ''}" data-acao="${sel ? 'sel-rec' : 'dia'}" data-data="${s}" aria-label="${diaNome(s)}: ${r ? 'recesso, ' : ''}${its.length ? its.length + ' eventos' : 'livre'}">
      <span class="cel-n">${d.getDate()}</span>${rotRec}
      ${r ? '' : fixosDoDia(s).map((c) => `<span class="cel-fixo" title="${c.nome} ${horaFixo(c)}">${icone('culto', 'ic-fixo')}${hora(c.ini)}</span>`).join('')}
      ${its.length ? `<span class="cel-pontos" aria-hidden="true">${'<i></i>'.repeat(Math.min(its.length, 3))}</span>` : ''}
      <span class="cel-evs">${its.slice(0, 3).map((i) => `<span class="${i.ev.space === 'fora' ? 'fora' : ''}">${i.diaTodo ? '' : hora(i.ev.start) + ' '}${esc(i.ev.title)}</span>`).join('')}${its.length > 3 ? `<em>mais ${its.length - 3}</em>` : ''}</span>
    </button>`);
  }
  const diasLivres = (() => { let n = 0; for (let d = 1; d <= ult.getDate(); d++) if (!minutosOcupados(g[iso(new Date(y, m, d, 12))] || [])) n++; return n; })();
  return `<section class="revela">
    <div class="visao-cab"><h1 class="visao-tit">${capital(MESES[m])} ${y !== new Date().getFullYear() ? y : ''}<small>${doMes.length} ${doMes.length === 1 ? 'evento' : 'eventos'}</small></h1></div>
    <div class=\"controles\">${passos('Hoje')}${filtros()}${sel ? '' : `<button class="botao-rec" data-acao="rec-iniciar">${icone('recesso', 'ic-p')}Marcar recesso</button>`}</div>
    ${sel ? barraSelecao() : ''}
    <div class="mes placa${sel ? ' selecionando' : ''}"><div class="mes-miolo">
      <div class="mes-sem">${DIAS_CURTO.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="mes-grade">${cels.join('')}</div>
    </div></div>
    ${Object.keys(rec).length ? `<p class="legenda-fixos"><i class="leg-rec"></i>Recesso: ${[...new Set(Object.values(rec).map((x) => x.ev))].map((e) => `${esc(e.title)}, ${periodo(e.date, e.end_date || e.date).texto}`).join(' · ')}</p>` : ''}
    <p class="legenda-fixos">${icone('culto', 'ic-fixo')}Cultos fixos: ${CULTOS_FIXOS.map((c) => `${DIAS[c.dia].replace('-feira', '')} ${horaFixo(c)}`).join(' e ')}</p>
  </section>`;
}

// ---------- Ano ----------
function vistaAno() {
  const y = S.cursor.getFullYear(); const hoje = hojeIso();
  const g = porDia(instancias(`${y}-01-01`, `${y}-12-31`, S.filtro));
  const recAno = diasDeRecesso(`${y}-01-01`, `${y}-12-31`);
  const meses = MESES.map((nome, m) => {
    const prim = new Date(y, m, 1, 12); const n = new Date(y, m + 1, 0).getDate();
    let total = 0; const cel = Array.from({ length: prim.getDay() }, () => '<i class="v"></i>');
    for (let d = 1; d <= n; d++) {
      const s = iso(new Date(y, m, d, 12)); const its = g[s] || []; total += its.length;
      const oc = minutosOcupados(its); const nv = !oc ? '' : oc <= 180 ? 'n1' : oc <= 360 ? 'n2' : 'n3';
      cel.push(`<i class="${recAno[s] ? 'rec' : nv}${s === hoje ? ' h' : ''}" title="${d} de ${nome}: ${recAno[s] ? 'recesso' : its.length ? its.map((i) => i.ev.title).join(', ') : 'livre'}"></i>`);
    }
    const atual = y === new Date().getFullYear() && m === new Date().getMonth();
    return `<button class="mini placa${atual ? ' atual' : ''}" data-acao="abrir-mes" data-m="${m}">
      <div class="mini-cab"><b>${nome}</b><span>${total ? `${total} ${total === 1 ? 'evento' : 'eventos'}` : 'livre'}</span></div>
      <div class="mini-grade">${cel.join('')}</div></button>`;
  }).join('');
  const total = Object.values(g).reduce((a, l) => a + l.length, 0);
  return `<section class="revela">
    <div class="visao-cab"><h1 class="visao-tit">${y}<small>${total} ${total === 1 ? 'evento' : 'eventos'} no ano</small></h1></div>
    <div class=\"controles\">${passos('Hoje')}${filtros()}</div>
    <div class="ano">${meses}</div>
  </section>`;
}

// ================= Desenho =================
function desenhar() {
  if (S.vista === 'admin' && !S.adminSenha) S.vista = 'inicio';
  const v = { inicio: vistaInicio, mes: vistaMes, ano: vistaAno, admin: vistaAdmin }[S.vista] || vistaInicio;
  const rolar = window.scrollY;
  $app.innerHTML = `<div class="pagina">${topo()}<main>${v()}</main></div>${doca()}`;
  return rolar;
}
function irPara(vista) {
  if (vista !== 'mes') S.selRec = null;
  S.vista = vista; history.replaceState(null, '', '#' + vista);
  desenhar(); window.scrollTo({ top: 0 });
}

// ================= Folhas (painéis) =================
let folhaAtual = null;
function abrirFolha(html, aoMontar, travada = false) {
  fecharFolha(true);
  const f = document.createElement('div');
  f.className = 'folha'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
  f.innerHTML = `<div class="folha-veu"${travada ? '' : ' data-fechar'}></div><div class="painel"><div class="painel-alca"></div>${html}</div>`;
  if (travada) f.dataset.travada = '1';
  document.body.appendChild(f); folhaAtual = f;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add('aberta')));
  f.addEventListener('click', (e) => { if (e.target.closest('[data-fechar]')) fecharFolha(); });
  aoMontar?.(f.querySelector('.painel'));
  setTimeout(() => f.querySelector('[autofocus]')?.focus({ preventScroll: true }), 350);
}
function fecharFolha(imediato) {
  const f = folhaAtual; if (!f) return; folhaAtual = null;
  document.body.style.overflow = '';
  if (imediato) return f.remove();
  f.classList.remove('aberta'); setTimeout(() => f.remove(), 560);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !folhaAtual?.dataset.travada) fecharFolha(); });

function avisar(txt) {
  const a = document.getElementById('aviso'); a.textContent = txt; a.classList.add('ver');
  clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.classList.remove('ver'); setTimeout(() => { if (!a.classList.contains('ver')) a.textContent = ''; }, 600); }, 2600);
}

// ---------- Detalhes ----------
function verEvento(id, data) {
  const ev = S.eventos.find((e) => e.id === id); if (!ev) return;
  const i = instancias(data, data).find((x) => x.ev.id === id) || { ev, data, diaTodo: !!ev.all_day, ini: paraMin(ev.start), fim: paraMin(ev.end) };
  const t = TIPOS[ev.type] || TIPOS.outro;
  const serie = ev.recur && ev.recur !== 'none';
  const linha = (ic, txt, sub) => `<div class="det-linha">${icone(ic)}<div>${txt}${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  abrirFolha(`
    <div class="painel-cab"><span class="det-ic">${icone(t.icone)}</span><div style="margin-right:auto"><span class="det-tipo">${t.nome}</span><h2>${esc(ev.title)}</h2></div>
      <button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    ${quemLinha(ev)}
    <div class="det-linhas">
      ${ehRecesso(ev) ? linha('dia', `De ${diaNome(ev.date)} a ${diaNome(ev.end_date || ev.date)}`, `${periodo(ev.date, ev.end_date || ev.date).dias} dias de recesso`) : `
      ${linha('dia', capital(diaNome(data)), ev.end_date && ev.end_date > ev.date ? `De ${diaNome(ev.date)} a ${diaNome(ev.end_date)}` : '')}
      ${linha('hora', quando(i))}
      ${linha(ev.space === 'fora' ? 'local' : 'espaco', esc(espacoNome(ev.space)), ev.space === 'fora' ? 'Não ocupa a igreja' : 'Espaço reservado neste horário')}`}
      ${serie ? linha('repetir', REPETE[ev.recur], ev.until ? `Até ${diaNome(ev.until)}` : '') : ''}
      ${ev.leader ? linha('pessoa', esc(ev.leader), 'Responsável') : ''}
      ${ev.notes ? linha('nota', esc(ev.notes).replace(/\n/g, '<br>')) : ''}
    </div>
    <div class="acoes">
      <button class="botao botao-perigo esq" data-apagar>${icone('apagar', 'ic-p')}Apagar</button>
      <button class="botao botao-ouro" data-editar>${ehRecesso(ev) ? 'Mudar as datas' : `Editar${serie ? ' a série' : ''}`}<span class="bolha">${icone('pena', 'ic-p')}</span></button>
    </div>
    <div class="opcoes-apagar" hidden></div>`, (p) => {
    p.querySelector('[data-editar]').onclick = () => { if (!ehRecesso(ev)) return formulario(ev); fecharFolha(true); S.selRec = { ini: ev.date, fim: ev.end_date || ev.date, id: ev.id, nome: ev.title }; S.cursor = deIso(ev.date); irPara('mes'); };
    p.querySelector('[data-apagar]').onclick = () => {
      const box = p.querySelector('.opcoes-apagar'); box.hidden = false;
      box.innerHTML = serie
        ? `<button class="botao botao-vidro" data-so>Apagar só ${data === hojeIso() ? 'hoje' : 'o dia ' + deIso(data).getDate() + '/' + (deIso(data).getMonth() + 1)}</button><button class="botao botao-perigo" data-tudo>Apagar a série inteira</button>`
        : `<button class="botao botao-perigo" data-tudo>Sim, apagar este evento</button>`;
      box.querySelector('[data-so]')?.addEventListener('click', async () => {
        const skips = [...new Set([...(ev.skips || '').split(',').filter(Boolean), data])].join(',');
        await salvarEvento({ ...ev, skips }, 'Apagado deste dia');
      });
      box.querySelector('[data-tudo]').onclick = async () => {
        try { await chamar('DELETE', '/eventos/' + ev.id); S.eventos = S.eventos.filter((e) => e.id !== ev.id); fecharFolha(); desenhar(); avisar('Evento apagado'); }
        catch (e) { avisar(e.message); }
      };
      box.querySelector('button').focus();
    };
  });
}

// ---------- Formulário ----------
function formulario(ev = {}, preset = {}) {
  if (!S.lideres.some((l) => nomeLider(l) === S.nome)) { S.nome = ''; return escolherPessoa(() => formulario(ev, preset)); }
  const novo = !ev.id;
  const v = { title: '', type: 'culto', space: S.filtro !== 'todos' ? S.filtro : (S.espacos[0]?.id || 'fora'), date: hojeIso(), end_date: '', all_day: 0, start: '19:30', end: '21:30', recur: 'none', until: '', leader: '', notes: '', ...ev, ...preset };
  const tipoChips = Object.entries(TIPOS).filter(([k]) => k !== 'recesso').map(([k, t]) => `<button type="button" class="chip" data-tipo="${k}" aria-pressed="${v.type === k}">${icone(t.icone, 'ic-p')}${t.nome}</button>`).join('');
  const espChips = [...S.espacos, { id: 'fora', nome: 'Fora da igreja' }].map((e) => `<button type="button" class="chip" data-esp="${e.id}" aria-pressed="${v.space === e.id}">${esc(e.nome)}</button>`).join('');
  abrirFolha(`
    <div class="painel-cab"><h2>${novo ? 'Marcar nova agenda' : 'Editar evento'}</h2><button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    <div class="quem-agora">${icone('pessoa', 'ic-p')}<span>${novo ? 'Marcando como' : 'Alterando como'} <b>${esc(S.nome)}</b></span><button type="button" data-trocar>Não é você?</button></div>
    ${novo ? '' : quemLinha(ev)}
    <form novalidate>
      <label class="campo"><span>Nome do evento</span><input class="entrada grande" name="title" value="${esc(v.title)}" placeholder="Culto de celebração" maxlength="120" required ${novo ? 'autofocus' : ''}></label>
      <span class="rotulo">Tipo</span><div class="escolhas" role="group" aria-label="Tipo">${tipoChips}</div>
      <span class="rotulo">Onde</span><div class="escolhas quebra" role="group" aria-label="Espaço">${espChips}</div>
      <div class="tres">
        <label class="campo"><span>Dia</span><input class="entrada" type="date" name="date" value="${v.date}" required></label>
        <label class="campo" data-hora><span>Começa</span><input class="entrada" type="time" name="start" value="${v.start || ''}"></label>
        <label class="campo" data-hora><span>Termina</span><input class="entrada" type="time" name="end" value="${v.end || ''}"></label>
      </div>
      <label class="chave"><span>Dia inteiro</span><input type="checkbox" name="all_day" ${v.all_day ? 'checked' : ''}><span class="chave-trilho"></span></label>
      <div class="duas">
        <label class="campo"><span>Repetir</span><select class="entrada" name="recur">${Object.entries(REPETE).map(([k, r]) => `<option value="${k}" ${v.recur === k ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="campo" data-ate><span data-ate-rot>Até (opcional)</span><input class="entrada" type="date" name="until" value="${v.until || (v.recur === 'none' ? v.end_date || '' : '')}"></label>
      </div>
      <div data-choque></div>
      <label class="campo"><span>Responsável</span><input class="entrada" name="leader" list="lista-lideres" value="${esc(v.leader || '')}" placeholder="Quem conduz" maxlength="80"><datalist id="lista-lideres">${S.lideres.map((l) => `<option value="${esc(nomeLider(l))}">`).join('')}</datalist></label>
      <label class="campo"><span>Observações</span><textarea class="entrada" name="notes" placeholder="Endereço, equipe, o que preparar…" maxlength="1000">${esc(v.notes || '')}</textarea></label>
      <div class="acoes"><button type="button" class="botao botao-vidro esq" data-fechar>Cancelar</button>
        <button type="submit" class="botao botao-ouro" data-salvar><span data-salvar-rot>${novo ? 'Marcar' : 'Salvar'}</span><span class="bolha">${icone('marcar', 'ic-p')}</span></button></div>
    </form>`, (p) => {
    const f = p.querySelector('form');
    p.querySelector('[data-trocar]').onclick = () => escolherPessoa(() => formulario(ev, preset));
    const estado = { type: v.type, space: v.space };
    const ler = () => {
      const fd = new FormData(f); const recur = fd.get('recur'); const ate = fd.get('until') || '';
      const allDay = f.all_day.checked ? 1 : 0;
      return {
        ...(ev.id ? { id: ev.id, skips: ev.skips } : {}), title: fd.get('title').trim(), type: estado.type, space: estado.space, date: fd.get('date'),
        all_day: allDay, start: allDay ? null : fd.get('start') || null, end: allDay ? null : fd.get('end') || null, recur,
        until: recur !== 'none' ? ate || null : null, end_date: recur === 'none' && ate > fd.get('date') ? ate : null,
        leader: fd.get('leader').trim() || null, notes: fd.get('notes').trim() || null,
      };
    };
    let temChoque = false;
    const atualizar = () => {
      const c = ler();
      p.querySelectorAll('[data-hora]').forEach((el) => { el.style.opacity = c.all_day ? .35 : 1; el.querySelector('input').disabled = !!c.all_day; });
      p.querySelector('[data-ate-rot]').textContent = c.recur === 'none' ? 'Termina em outro dia?' : 'Repetir até (opcional)';
      const lista = conflitos(c);
      const caixa = p.querySelector('[data-choque]');
      temChoque = lista.length > 0;
      if (temChoque) {
        const vistos = lista.slice(0, 4).map((o) => `<li>${esc(o.ev.title)} <small>— ${diaRelativo(o.data).toLowerCase()}, ${quando(o)}</small></li>`).join('');
        caixa.innerHTML = `<div class="choque" role="alert"><div class="choque-cab">${icone('alerta', 'ic-p')}${esc(espacoNome(c.space))} já está ocupado nesse horário</div><ul>${vistos}${lista.length > 4 ? `<li><small>e mais ${lista.length - 4}</small></li>` : ''}</ul></div>`;
      } else if (c.space !== 'fora' && c.date) caixa.innerHTML = `<p class="livre-ok">${icone('livre')}${esc(espacoNome(c.space))} está livre nesse horário.</p>`;
      else caixa.innerHTML = '';
      p.querySelector('[data-salvar-rot]').textContent = temChoque ? 'Marcar mesmo assim' : novo ? 'Marcar' : 'Salvar';
    };
    p.querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => {
      estado.type = b.dataset.tipo; p.querySelectorAll('[data-tipo]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      const nome = f.title; if (!nome.value.trim()) nome.placeholder = TIPOS[estado.type].nome;
    });
    p.querySelectorAll('[data-esp]').forEach((b) => b.onclick = () => { estado.space = b.dataset.esp; p.querySelectorAll('[data-esp]').forEach((x) => x.setAttribute('aria-pressed', x === b)); atualizar(); });
    f.addEventListener('input', atualizar); f.addEventListener('change', atualizar);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const c = ler();
      if (!c.title) c.title = TIPOS[c.type].nome;
      if (!c.date) return avisar('Escolha o dia do evento');
      if (!c.all_day && c.start && c.end && c.end <= c.start) return avisar('O horário de término vem antes do início');
      await salvarEvento(c, novo ? 'Evento marcado' : 'Alterações salvas');
    });
    atualizar();
  });
}
async function salvarEvento(c, msg) {
  try {
    const salvo = c.id ? await chamar('PUT', '/eventos/' + c.id, c) : await chamar('POST', '/eventos', c);
    const i = S.eventos.findIndex((e) => e.id === salvo.id);
    if (i >= 0) S.eventos[i] = salvo; else S.eventos.push(salvo);
    fecharFolha(); desenhar(); avisar(msg);
  } catch (e) { avisar(e.message); }
}

// ---------- Dia (a partir do mês) ----------
function verDia(data) {
  const its = instancias(data, data, S.filtro); const oc = minutosOcupados(its);
  abrirFolha(`
    <div class="painel-cab"><div style="margin-right:auto"><span class="det-tipo">${textoHoras(oc) === 'livre' ? 'Igreja livre' : capital(textoHoras(oc))}</span><h2>${capital(diaNome(data))}</h2></div>
      <button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    ${(() => { const r = diasDeRecesso(data, data)[data]; return r ? `<button class="rec-linha" data-rec="${r.ev.id}">${icone('recesso')}<span><b>${esc(r.ev.title)}</b><small>Recesso de ${periodo(r.ev.date, r.ev.end_date || r.ev.date).texto} · marcado por ${esc(r.ev.created_by || '')}</small></span>${icone('depois', 'ic-p')}</button>` : ''; })()}
    ${diasDeRecesso(data, data)[data] ? '' : fixosDoDia(data).map((c) => `<div class="fixo-linha">${icone('culto')}<span><b>${c.nome}</b><small>Culto fixo, ${horaFixo(c)} · ${esc(S.espacos[0]?.nome || 'Templo')}</small></span></div>`).join('')}
    <div style="margin-bottom:20px">${its.length ? its.map((i) => item(i)).join('') : `<div class="vazio placa">${icone('livre')}${fixosDoDia(data).length ? 'Nenhum outro evento neste dia.' : 'Nada marcado neste dia.'}</div>`}</div>
    <div class="acoes"><button class="botao botao-ouro" data-novo style="margin-left:auto">Marcar neste dia<span class="bolha">${icone('marcar', 'ic-p')}</span></button></div>`, (p) => {
    p.querySelector('[data-novo]').onclick = () => formulario({}, { date: data });
    p.querySelector('[data-rec]')?.addEventListener('click', (e) => verEvento(e.currentTarget.dataset.rec, data));
  });
}

// ---------- Ajustes ----------
function ajustes() {
  const adm = !!S.adminSenha;
  const linhas = () => S.espacos.map((e, i) => `<div class="esp-linha"><input class="entrada" data-i="${i}" value="${esc(e.nome)}" aria-label="Nome do espaço" maxlength="40"><button type="button" class="botao-redondo" data-tirar="${i}" aria-label="Remover ${esc(e.nome)}">${icone('apagar', 'ic-p')}</button></div>`).join('');
  const blocoAdm = adm ? `
    <div class="selo-adm">${icone('chave', 'ic-p')}Você está como administrador neste aparelho</div>
    <button type="button" class="linha-admin" data-registro>${icone('agora', 'ic-p')}<span><b>Registro de acessos</b><small>Quem entrou e o que foi feito</small></span>${icone('depois', 'ic-p')}</button>
    <span class="rotulo">Líderes que podem marcar</span>
    <div data-lids>${S.lideres.map(linhaLider).join('')}</div>
    <div class="acoes" style="margin:6px 0 26px"><button type="button" class="botao botao-vidro" data-add-lider>${icone('mais', 'ic-p')}&nbsp;Adicionar líder</button></div>
    <span class="rotulo">Espaços da igreja</span>
    <p class="nota-rodape" style="margin:-2px 4px 12px">O primeiro da lista é o que aparece na frase da tela inicial.</p>
    <div data-esps>${linhas()}</div>
    <div class="acoes" style="margin:6px 0 20px"><button type="button" class="botao botao-vidro" data-add>${icone('mais', 'ic-p')}&nbsp;Adicionar espaço</button></div>
    <button type="button" class="botao botao-ouro botao-largo" data-salvar>Salvar líderes e espaços</button>
    <button type="button" class="botao botao-vidro botao-largo" data-sair-adm>${icone('sair', 'ic-p')}&nbsp;Sair do modo administrador</button>` : '';
  abrirFolha(`
    <div class="painel-cab"><h2>Ajustes</h2><button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    ${blocoPushAjustes()}
    ${blocoAdm}
    ${S.modo === 'api' ? `<button type="button" class="botao botao-vidro botao-largo" data-sair style="margin-top:${adm ? 8 : 20}px">${icone('sair', 'ic-p')}&nbsp;Sair deste aparelho</button>` : ''}
    ${adm ? '' : '<button type="button" class="link-adm" data-admin>Entrar como administrador</button>'}
    ${S.modo === 'demo' ? '<p class="nota-rodape">Prévia: os eventos ficam só neste aparelho. Publicado no Cloudflare, a agenda é a mesma para todos.</p>' : ''}`, (p) => {
    p.querySelector('[data-push]')?.addEventListener('click', async () => { await ativarPush(); fecharFolha(); desenhar(); });
    p.querySelector('[data-admin]')?.addEventListener('click', () => { fecharFolha(true); entrarAdmin(); });
    p.querySelector('[data-sair]')?.addEventListener('click', () => { guardar.tirar('mapv-codigo'); guardar.tirar('mapv-adm'); S.adminSenha = null; S.codigo = null; fecharFolha(); telaEntrar(true); });
    if (!adm) return;
    p.querySelector('[data-registro]').onclick = async () => { fecharFolha(true); try { S.adminAba = 'resumo'; await carregarAdmin(); irPara('admin'); } catch (e) { avisar(e.message); } };
    p.querySelector('[data-sair-adm]').onclick = () => { sairAdmin(); fecharFolha(); };
    let lista = S.espacos.map((e) => ({ ...e }));
    const lids = p.querySelector('[data-lids]');
    lids.addEventListener('click', (e) => { const b = e.target.closest('[data-tirar-lider]'); if (b) b.closest('.esp-linha').remove(); });
    p.querySelector('[data-add-lider]').onclick = () => { lids.insertAdjacentHTML('beforeend', linhaLider({ titulo: 'Pastor', nome: '' })); lids.lastElementChild.querySelector('input').focus(); };
    const box = p.querySelector('[data-esps]');
    const ligar = () => {
      box.querySelectorAll('input').forEach((inp) => inp.oninput = () => { lista[+inp.dataset.i].nome = inp.value; });
      box.querySelectorAll('[data-tirar]').forEach((b) => b.onclick = () => {
        const e = lista[+b.dataset.tirar];
        if (S.eventos.some((x) => x.space === e.id) && !b.dataset.certo) { b.dataset.certo = 1; b.style.color = '#ffb9a8'; avisar(`${e.nome} tem eventos. Toque de novo para remover.`); return; }
        lista.splice(+b.dataset.tirar, 1); box.innerHTML = lista.map((e2, i) => `<div class="esp-linha"><input class="entrada" data-i="${i}" value="${esc(e2.nome)}" aria-label="Nome do espaço" maxlength="40"><button type="button" class="botao-redondo" data-tirar="${i}" aria-label="Remover ${esc(e2.nome)}">${icone('apagar', 'ic-p')}</button></div>`).join(''); ligar();
      });
    };
    ligar();
    p.querySelector('[data-add]').onclick = () => {
      lista.push({ id: 'e' + Date.now().toString(36), nome: '' });
      box.insertAdjacentHTML('beforeend', `<div class="esp-linha"><input class="entrada" data-i="${lista.length - 1}" placeholder="Novo espaço" aria-label="Nome do espaço" maxlength="40"><button type="button" class="botao-redondo" data-tirar="${lista.length - 1}" aria-label="Remover">${icone('apagar', 'ic-p')}</button></div>`);
      ligar(); box.lastElementChild.querySelector('input').focus();
    };
    p.querySelector('[data-salvar]').onclick = async () => {
      lista = lista.map((e) => ({ ...e, nome: e.nome.trim() })).filter((e) => e.nome);
      if (!lista.length) return avisar('Deixe pelo menos um espaço');
      const novosLids = [...lids.querySelectorAll('.esp-linha')].map((l) => ({ titulo: l.querySelector('select').value, nome: l.querySelector('input').value.trim() })).filter((l) => l.nome);
      if (!novosLids.length) return avisar('Deixe pelo menos um líder');
      try {
        const r = await chamar('PUT', '/espacos', { espacos: lista }); S.espacos = r.espacos;
        const r2 = await chamar('PUT', '/lideres', { lideres: novosLids }); S.lideres = r2.lideres;
        fecharFolha(); desenhar(); avisar('Líderes e espaços salvos');
      } catch (e) { if (e.status === 403) sairAdmin(); avisar(e.message); }
    };
  });
}
function sairAdmin() { S.adminSenha = null; S.admin = null; S.adminNome = ''; guardar.tirar('mapv-adm'); if (S.vista === 'admin') irPara('inicio'); else desenhar(); avisar('Saiu do modo administrador'); }

// ================= Notificações =================
const ehIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalado = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

// ================= Instalação (ícone na tela inicial) =================
const UA = navigator.userAgent;
const aparelho = (() => {
  const ios = ehIOS, android = /Android/i.test(UA);
  const dentroDeApp = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Line\/|TikTok|Snapchat|Twitter|LinkedInApp/i.test(UA) || (android && /; wv\)/.test(UA));
  let navegador = 'outro';
  if (ios) navegador = /CriOS/.test(UA) ? 'chrome' : /FxiOS/.test(UA) ? 'firefox' : /EdgiOS/.test(UA) ? 'edge' : /GSA\//.test(UA) ? 'google' : 'safari';
  else if (android) navegador = /SamsungBrowser/.test(UA) ? 'samsung' : /Firefox/.test(UA) ? 'firefox' : /EdgA/.test(UA) ? 'edge' : /OPR|Opera/.test(UA) ? 'opera' : /Chrome/.test(UA) ? 'chrome' : 'outro';
  const sistema = ios ? (/iPad/.test(UA) || !/iPhone|iPod/.test(UA) ? 'iPad' : 'iPhone') : android ? 'Android' : 'computador';
  if (dentroDeApp) navegador = /Instagram/i.test(UA) ? 'instagram' : /FBAN|FBAV|FB_IAB|FBIOS/.test(UA) ? 'facebook' : /TikTok/i.test(UA) ? 'tiktok' : 'app';
  return { ios, android, celular: ios || android, dentroDeApp, navegador, sistema };
})();
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; document.querySelector('[data-instalar-agora]')?.removeAttribute('hidden'); document.querySelector('[data-ou]')?.removeAttribute('hidden'); });
window.addEventListener('appinstalled', () => { pedidoInstalar = null; telaInstalar(true); });
const precisaInstalar = () => aparelho.celular && !instalado() && !(S.modo === 'demo' && guardar.ler('mapv-previa-instalar', false));
const NOME_NAV = { safari: 'Safari', chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung Internet', opera: 'Opera', google: 'app do Google', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', app: 'outro aplicativo', outro: 'navegador' };

function telaInstalar(pronto = false) {
  const a = aparelho; const b = (t) => `<b>${t}</b>`; const ic = (n) => icone(n, 'ic-p ic-inline');
  let titulo = 'Instale a agenda no seu celular', intro, passos = [], extra = '';
  if (pronto) {
    titulo = 'Pronto, a agenda foi instalada';
    intro = 'Agora feche esta página e abra a <b>Agenda MAPV</b> pelo ícone novo na tela inicial. É por lá que você entra e recebe os avisos.';
  } else if (a.dentroDeApp) {
    intro = `Você abriu o link de dentro de outro aplicativo. Abra no ${a.ios ? 'Safari' : 'Chrome'} para instalar:`;
    passos = a.ios
      ? [`Toque em ${ic('tresPontos')} ou ${ic('compartilhar')} no canto da tela.`, `Escolha ${b('Abrir no Safari')} (ou “Abrir no navegador”).`, 'Lá, siga as instruções que vão aparecer.']
      : [`Toque em ${ic('tresPontos')} no canto de cima.`, `Escolha ${b('Abrir no Chrome')} (ou “Abrir no navegador”).`, 'Lá, siga as instruções que vão aparecer.'];
    extra = '<button class="botao botao-vidro botao-largo" data-copiar>Copiar o link da agenda</button>';
  } else if (a.ios && a.navegador !== 'safari') {
    intro = `No ${a.sistema}, a instalação funciona pelo ${b('Safari')}. Você está no ${NOME_NAV[a.navegador]}.`;
    passos = ['Toque em <b>Copiar o link</b> aqui embaixo.', `Abra o ${b('Safari')}, cole o link na barra de endereço e abra.`, 'Lá, siga as instruções que vão aparecer.'];
    extra = '<button class="botao botao-ouro botao-largo" data-copiar>Copiar o link</button>';
  } else if (a.ios) {
    intro = `Para usar a agenda e receber os avisos no ${a.sistema}, ela precisa estar na Tela de Início:`;
    passos = [`Toque em ${ic('compartilhar')} ${b('Compartilhar')}, na barra do Safari.`, `Role e toque em ${ic('adicionar')} ${b('Adicionar à Tela de Início')}.`, `Toque em ${b('Adicionar')}, no canto de cima.`, `Feche o Safari e abra a ${b('Agenda MAPV')} pelo ícone novo.`];
  } else if (a.navegador === 'samsung') {
    intro = 'Para usar a agenda e receber os avisos, ela precisa estar na tela inicial:';
    passos = [`Toque no menu ${b('≡')}, embaixo.`, `Toque em ${b('Adicionar página a')} › ${b('Tela inicial')}.`, `Abra a ${b('Agenda MAPV')} pelo ícone novo.`];
    extra = '<button class="botao botao-ouro botao-largo" data-instalar-agora hidden>Instalar a agenda</button>';
  } else if (a.android) {
    intro = `Para usar a agenda e receber os avisos, ela precisa estar na tela inicial${a.navegador !== 'chrome' ? `. O mais fácil é pelo ${b('Chrome')}` : ''}:`;
    passos = [`Toque em ${ic('tresPontos')}, no canto de cima do ${a.navegador === 'chrome' ? 'Chrome' : NOME_NAV[a.navegador]}.`, `Toque em ${b('Instalar app')} (ou “Adicionar à tela inicial”) e confirme.`, `Abra a ${b('Agenda MAPV')} pelo ícone novo.`];
    extra = '<button class="botao botao-ouro botao-largo" data-instalar-agora hidden>Instalar a agenda</button>';
  }
  $app.innerHTML = `<div class="entrar"><div class="entrar-cartao"><div class="entrar-miolo instalar revela">
    <img src="/logo.png" alt="MAPV">
    <span class="aparelho">${icone('celular', 'ic-p')}${a.sistema}${a.celular ? ' · ' + NOME_NAV[a.navegador] : ''}</span>
    <h1>${titulo}</h1>
    <p>${intro}</p>
    ${a.android && extra ? `${extra}<p class="ou-menu" data-ou hidden>Ou pelo menu do navegador:</p>` : ''}
    ${passos.length ? `<ol class="passos-push">${passos.map((t) => `<li>${t}</li>`).join('')}</ol>` : ''}
    ${a.android ? '' : extra}
    ${S.modo === 'demo' ? '<button class="botao botao-vidro botao-largo" data-previa-instalar>Continuar na prévia</button>' : ''}
  </div></div></div>`;
  const instalarAgora = $app.querySelector('[data-instalar-agora]');
  if (instalarAgora && pedidoInstalar) { instalarAgora.hidden = false; $app.querySelector('[data-ou]')?.removeAttribute('hidden'); }
  instalarAgora?.addEventListener('click', async () => { if (!pedidoInstalar) return; pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; if (r.outcome === 'accepted') telaInstalar(true); });
  $app.querySelector('[data-copiar]')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.origin + '/'); avisar('Link copiado'); } catch { avisar(location.origin); }
  });
  $app.querySelector('[data-previa-instalar]')?.addEventListener('click', () => { guardar.por('mapv-previa-instalar', true); iniciar(); });
}
const pushSuportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
S.push = { inscrito: false, prefs: guardar.ler('mapv-push-prefs', { mudancas: true, lembretes: true }) };
const b64uParaBytes = (t) => { const b = atob((t + '='.repeat((4 - t.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
async function inscricaoAtual() {
  if (S.modo !== 'api' || !pushSuportado()) return null;
  const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null;
}
async function verificarPush() { try { S.push.inscrito = !!(await inscricaoAtual()); } catch { S.push.inscrito = false; } }
function situacaoPush() {
  if (S.modo !== 'api') return { pode: false, texto: 'Na prévia as notificações não funcionam. No site publicado, cada pessoa ativa no próprio celular.' };
  if (ehIOS && !instalado()) return { pode: false, ios: true, texto: 'No iPhone, os avisos só chegam com o site na Tela de Início: toque em Compartilhar, depois em “Adicionar à Tela de Início”, e abra a agenda pelo ícone.' };
  if (!pushSuportado()) return { pode: false, texto: 'Este navegador não recebe notificações. Use o Safari (iPhone) ou o Chrome (Android).' };
  if (Notification.permission === 'denied') return { pode: false, texto: 'As notificações estão bloqueadas para este site. Libere nos ajustes do celular, em Notificações.' };
  return { pode: true };
}
async function ativarPush() {
  const sit = situacaoPush(); if (!sit.pode) { avisar(sit.ios ? 'Adicione à Tela de Início primeiro' : 'Notificações indisponíveis aqui'); return false; }
  try {
    if (await Notification.requestPermission() !== 'granted') { avisar('Permissão de notificação negada'); return false; }
    const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    const { chave } = await chamar('GET', '/push/chave');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uParaBytes(chave) });
    await chamar('POST', '/push/inscrever', { inscricao: sub.toJSON(), ...S.push.prefs });
    await chamar('POST', '/push/teste', { endpoint: sub.endpoint }).catch(() => {});
    S.push.inscrito = true; avisar('Notificações ativadas'); return true;
  } catch (e) { avisar('Não deu para ativar: ' + e.message); return false; }
}
async function salvarPrefsPush() {
  guardar.por('mapv-push-prefs', S.push.prefs);
  const sub = await inscricaoAtual().catch(() => null);
  if (sub) await chamar('POST', '/push/inscrever', { inscricao: sub.toJSON(), ...S.push.prefs }).catch(() => {});
}
function blocoPushAjustes() {
  const sit = situacaoPush();
  return `<span class="rotulo">Notificações neste aparelho</span>
    <div class="push-ajustes">
      ${sit.pode ? `<p class="push-estado">${S.push.inscrito ? '<b class="ouro">Ativadas</b> para ' + esc(S.nome) : 'Desativadas'}</p>` : `<p class="push-estado">${sit.texto}</p>`}
      <p class="push-estado">Todos recebem: eventos marcados, alterados, cancelados e apagados; o resumo da véspera às 18h; e o lembrete 1 hora antes.</p>
      ${sit.pode && !S.push.inscrito ? `<button type="button" class="botao botao-ouro" data-push>Ativar notificações</button>` : ''}
    </div>`;
}
let falhasPush = 0;
// Abre a tela de ativação, sem como fechar, enquanto o aparelho não estiver recebendo avisos. Devolve true se abriu.
function exigirPush() {
  if (S.push.inscrito) return false;
  const sit = situacaoPush();
  const navegadorSemSuporte = S.modo === 'api' && !sit.pode && !sit.ios && !pushSuportado();
  if (navegadorSemSuporte || (S.modo === 'demo' && guardar.ler('mapv-previa-push', false))) return false;
  const passos = (lista) => `<ol class="passos-push">${lista.map((t) => `<li>${t}</li>`).join('')}</ol>`;
  let corpo;
  if (S.modo === 'demo') corpo = `<p class="push-txt">No site publicado, esta tela aparece para todos e só some depois que a pessoa ativa as notificações.</p>
      <button class="botao botao-ouro botao-largo" data-previa>Entendi, continuar na prévia</button>`;
  else if (sit.ios) corpo = `<p class="push-txt">No iPhone, os avisos só chegam com a agenda instalada na Tela de Início:</p>
      ${passos(['Toque em <b>Compartilhar</b> (o quadrado com a seta, embaixo no Safari).', 'Escolha <b>Adicionar à Tela de Início</b> e toque em Adicionar.', 'Feche o Safari e abra a <b>Agenda MAPV</b> pelo ícone novo.', 'Entre de novo e toque em <b>Ativar notificações</b>.'])}`;
  else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') corpo = `<p class="push-txt">As notificações deste site foram bloqueadas. Para liberar:</p>
      ${passos([ehIOS ? 'Abra <b>Ajustes</b> do iPhone › <b>Notificações</b> › <b>Agenda MAPV</b> e ligue <b>Permitir Notificações</b>.' : 'Toque no cadeado ao lado do endereço › <b>Permissões</b> › <b>Notificações</b> › <b>Permitir</b>.', 'Volte aqui e toque em <b>Tentar de novo</b>.'])}
      <button class="botao botao-ouro botao-largo" data-tentar>Tentar de novo</button>`;
  else corpo = `<p class="push-txt">Toque em ativar e depois em <b>Permitir</b>. Assim você fica sabendo na hora quando alguém marcar, alterar ou cancelar um evento, e recebe os lembretes.</p>
      <button class="botao botao-ouro botao-largo" data-ativar>Ativar notificações</button>
      ${falhasPush >= 2 ? '<button class="botao botao-vidro botao-largo" data-depois>Continuar sem avisos por agora</button>' : ''}`;
  abrirFolha(`<div class="painel-cab"><span class="det-ic">${icone('sino')}</span><h2>Ative as notificações</h2></div>${corpo}`, (p) => {
    p.querySelector('[data-previa]')?.addEventListener('click', () => { guardar.por('mapv-previa-push', true); fecharFolha(); });
    p.querySelector('[data-tentar]')?.addEventListener('click', () => { fecharFolha(true); exigirPush(); });
    p.querySelector('[data-depois]')?.addEventListener('click', () => fecharFolha());
    p.querySelector('[data-ativar]')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const ok = await ativarPush();
      if (ok) { fecharFolha(); desenhar(); } else { falhasPush++; fecharFolha(true); exigirPush(); }
    });
  }, true);
  return true;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.tipo === 'atualizar' && S.modo === 'api') carregar().catch(() => {}); });

// ================= Área do administrador =================
async function entrarAdmin() {
  let temSenha = true;
  try { temSenha = (await chamar('GET', '/admin/estado')).temSenha; } catch (e) { return avisar(e.message); }
  abrirFolha(`
    <div class="painel-cab"><span class="det-ic">${icone('chave')}</span><h2>${temSenha ? 'Entrar como administrador' : 'Criar senha do administrador'}</h2><button class="botao-redondo" data-fechar aria-label="Fechar">${icone('fechar')}</button></div>
    <p class="push-txt">${temSenha ? 'Digite a senha do administrador.' : 'Ainda não existe senha. Quem criar agora será o administrador. Guarde bem: ela não é o código da igreja.'}</p>
    <form novalidate>
      <label class="campo"><span>Senha do administrador</span><input class="entrada" name="senha" type="password" autocomplete="${temSenha ? 'current-password' : 'new-password'}" minlength="6" required autofocus></label>
      ${temSenha ? '' : '<label class="campo"><span>Repita a senha</span><input class="entrada" name="senha2" type="password" autocomplete="new-password" required></label>'}
      <p class="erro"></p>
      <button class="botao botao-ouro botao-largo" type="submit">${temSenha ? 'Entrar' : 'Criar senha e entrar'}</button>
    </form>`, (p) => {
    const f = p.querySelector('form'); const err = (t) => { f.querySelector('.erro').textContent = t; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const senha = f.senha.value;
      if (senha.length < 6) return err('A senha precisa ter pelo menos 6 caracteres.');
      if (!temSenha && senha !== f.senha2.value) return err('As duas senhas não são iguais.');
      try {
        if (!temSenha) await chamar('POST', '/admin/criar', { senha });
        S.adminSenha = senha;
        await chamar('POST', '/admin/entrar');
        guardar.por('mapv-adm', senha);
        fecharFolha(true); S.adminAba = 'resumo'; await carregarAdmin(); irPara('admin'); avisar('Você entrou como administrador');
      } catch (x) { S.adminSenha = null; err(x.message); }
    };
  });
}
async function carregarAdmin() { S.admin = await chamar('GET', '/admin/registros?dias=' + (S.adminDias || 30)); }
const quandoFoi = (ms) => {
  if (!ms) return 'nunca';
  const d = new Date(ms); const dia = iso(d); const h = `${d.getHours()}h${p2(d.getMinutes())}`;
  if (dia === hojeIso()) return `hoje, ${h}`;
  if (dia === iso(somaDias(new Date(), -1))) return `ontem, ${h}`;
  const n = Math.round((deIso(hojeIso()) - deIso(dia)) / 864e5);
  return n < 7 ? `${DIAS[d.getDay()]}, ${h}` : `${d.getDate()}/${d.getMonth() + 1}, ${h}`;
};
// --- textos claros para o registro ---
const TIPO_ACAO = {
  'Fez login': { tipo: 'entradas', cor: 'azul', verbo: 'fez login (entrou com o código da igreja)' },
  'Abriu a agenda': { tipo: 'entradas', cor: 'azul', verbo: 'abriu a agenda' },
  'Ativou as notificações': { tipo: 'entradas', cor: 'verde', verbo: 'ativou as notificações' },
  'Marcou um evento': { tipo: 'eventos', cor: 'ouro', verbo: 'marcou o evento' },
  'Alterou um evento': { tipo: 'eventos', cor: 'ouro', verbo: 'alterou o evento' },
  'Cancelou um dia de evento': { tipo: 'eventos', cor: 'vermelho', verbo: 'cancelou um dia do evento' },
  'Apagou um evento': { tipo: 'eventos', cor: 'vermelho', verbo: 'apagou o evento' },
  'Errou o código da igreja': { tipo: 'alertas', cor: 'vermelho', verbo: 'tentou entrar com o código errado' },
  'Errou a senha do administrador': { tipo: 'alertas', cor: 'vermelho', verbo: 'errou a senha do administrador' },
};
const infoAcao = (a) => TIPO_ACAO[a] || { tipo: 'admin', cor: 'cinza', verbo: a.charAt(0).toLowerCase() + a.slice(1) };
const comoEntrou = (ap) => {
  if (!ap) return '';
  const [so, modo] = ap.split(' · ');
  return modo === 'app instalado' ? `${so}, pelo ícone da agenda` : `${so}, pelo navegador ${modo}`;
};
const quandoLongo = (ms) => { const d = new Date(ms); return `${d.getDate()}/${d.getMonth() + 1} às ${d.getHours()}h${p2(d.getMinutes())}`; };

// junta tudo o que se sabe de cada líder
function situacaoLideres() {
  const { resumo = [], notificacoes = [], pessoas = [] } = S.admin;
  const lideres = S.admin.lideres?.length ? S.admin.lideres : S.lideres;
  const notif = Object.fromEntries(notificacoes.map((x) => [x.nome, x.n]));
  const ultAparelho = Object.fromEntries(pessoas.map((x) => [x.nome, x.aparelho]));
  return lideres.map((l) => {
    const nome = nomeLider(l);
    const linhas = resumo.filter((r) => r.nome === nome && !/^Errou/.test(r.acao));
    const conta = (acao) => linhas.find((r) => r.acao === acao)?.n || 0;
    const primeiro = linhas.length ? Math.min(...linhas.map((r) => r.primeiro)) : null;
    const ultimo = linhas.length ? Math.max(...linhas.map((r) => r.ultimo)) : null;
    const instalou = linhas.some((r) => r.instalado);
    const avisos = !!notif[nome];
    const estado = !primeiro ? 'nunca' : avisos ? 'ok' : 'semaviso';
    return { nome, primeiro, ultimo, instalou, avisos, estado, aparelho: ultAparelho[nome],
      logins: conta('Fez login'), aberturas: conta('Abriu a agenda'), marcou: conta('Marcou um evento'),
      alterou: conta('Alterou um evento') + conta('Cancelou um dia de evento'), apagou: conta('Apagou um evento') };
  });
}

function vistaAdmin() {
  if (!S.admin) return '<section><p class="push-txt">Carregando…</p></section>';
  const aba = S.adminAba || 'resumo';
  const gente = situacaoLideres();
  const ESTADO = { ok: ['ok', 'Usando, com avisos'], semaviso: ['atencao', 'Entrou, mas sem avisos'], nunca: ['nunca', 'Nunca entrou'] };
  const selo = (p) => `<span class="selo-est ${ESTADO[p.estado][0]}">${ESTADO[p.estado][1]}</span>`;
  const nomes = (lista) => lista.map((p) => `<button class="nome-chip" data-acao="adm-filtro" data-nome="${esc(p.nome)}">${esc(p.nome)}</button>`).join('');
  const hoje = hojeIso();
  const deHoje = S.admin.registros.filter((r) => iso(new Date(r.em)) === hoje);
  const abriramHoje = [...new Set(deHoje.filter((r) => r.nome && infoAcao(r.acao).tipo === 'entradas').map((r) => r.nome))];
  const eventosHoje = deHoje.filter((r) => infoAcao(r.acao).tipo === 'eventos').length;
  const erros7 = S.admin.registros.filter((r) => infoAcao(r.acao).tipo === 'alertas' && r.em > Date.now() - 7 * 864e5).length;

  let corpo = '';
  if (aba === 'resumo') {
    const grupo = (est) => gente.filter((p) => p.estado === est);
    corpo = `
      <div class="adm-contas">
        <div class="ok"><b>${grupo('ok').length}</b>usando a agenda, com avisos</div>
        <div class="atencao"><b>${grupo('semaviso').length}</b>entraram, mas sem avisos</div>
        <div class="nunca"><b>${grupo('nunca').length}</b>nunca entraram</div>
      </div>
      <div class="adm-cartao"><h3>Hoje</h3>
        <p>${abriramHoje.length ? `<b>${abriramHoje.length}</b> ${abriramHoje.length === 1 ? 'pessoa abriu' : 'pessoas abriram'} a agenda: ${abriramHoje.map(esc).join(', ')}.` : 'Ninguém abriu a agenda hoje ainda.'}</p>
        <p>${eventosHoje ? `<b>${eventosHoje}</b> ${eventosHoje === 1 ? 'mudança' : 'mudanças'} em eventos hoje (marcados, alterados ou apagados).` : 'Nenhum evento foi marcado ou mudado hoje.'}</p></div>
      ${erros7 ? `<div class="adm-cartao alerta"><h3>Atenção</h3><p><b>${erros7}</b> ${erros7 === 1 ? 'tentativa' : 'tentativas'} com código ou senha errados nos últimos 7 dias. <button class="link-inline" data-acao="adm-tipo-hist" data-tipo="alertas">Ver quais</button></p></div>` : ''}
      ${grupo('nunca').length ? `<div class="adm-cartao"><h3>Ainda não entraram</h3><p class="dica">Mande o link e o código da igreja para eles.</p><div class="nomes">${nomes(grupo('nunca'))}</div></div>` : ''}
      ${grupo('semaviso').length ? `<div class="adm-cartao"><h3>Entraram, mas não ativaram os avisos</h3><p class="dica">Eles não ficam sabendo quando um evento muda. Peça para abrirem a agenda pelo ícone e ativarem.</p><div class="nomes">${nomes(grupo('semaviso'))}</div></div>` : ''}
      ${grupo('ok').length ? `<div class="adm-cartao"><h3>Usando a agenda, com avisos</h3><div class="nomes">${nomes(grupo('ok'))}</div></div>` : ''}`;
  } else if (aba === 'pessoas') {
    corpo = `<div class="adm-pessoas">${gente.map((p) => `
      <div class="adm-ficha ${ESTADO[p.estado][0]}">
        <div class="ficha-cab"><b>${esc(p.nome)}</b>${selo(p)}</div>
        ${p.primeiro ? `<dl>
          <dt>Primeira vez</dt><dd>${quandoLongo(p.primeiro)}</dd>
          <dt>Última vez</dt><dd>${quandoFoi(p.ultimo)}</dd>
          <dt>Aparelho</dt><dd>${esc(comoEntrou(p.aparelho)) || '—'}</dd>
          <dt>Ícone instalado</dt><dd>${p.instalou ? 'Sim' : '<span class="nao">Não</span>'}</dd>
          <dt>Avisos</dt><dd>${p.avisos ? 'Ativos' : '<span class="nao">Desligados</span>'}</dd>
          <dt>Logins</dt><dd>${p.logins}</dd>
          <dt>Abriu a agenda</dt><dd>${p.aberturas} ${p.aberturas === 1 ? 'vez' : 'vezes'}</dd>
          <dt>Eventos</dt><dd>${p.marcou} marcados · ${p.alterou} alterados · ${p.apagou} apagados</dd>
        </dl>
        <button class="link-inline" data-acao="adm-filtro" data-nome="${esc(p.nome)}">Ver tudo o que ${esc(p.nome.split(' ').slice(1).join(' '))} fez</button>` : '<p class="dica">Ainda não abriu a agenda nenhuma vez.</p>'}
      </div>`).join('')}</div>
      <p class="nota-rodape">Contagens dos últimos 90 dias. "Abriu a agenda" conta no máximo uma vez a cada 30 minutos.</p>`;
  } else {
    const tipo = S.adminTipo || 'tudo';
    const filtrados = S.admin.registros.filter((r) => (!S.adminNome || r.nome === S.adminNome) && (tipo === 'tudo' || infoAcao(r.acao).tipo === tipo));
    const grupos = {};
    for (const r of filtrados) (grupos[iso(new Date(r.em))] ||= []).push(r);
    const linhas = Object.keys(grupos).map((d) => `<div class="dia-grupo"><h3>${d === hoje ? 'Hoje' : d === iso(somaDias(new Date(), -1)) ? 'Ontem' : capital(diaNome(d))}</h3>
      ${grupos[d].map((r) => { const t = new Date(r.em); const inf = infoAcao(r.acao); const [tit] = (r.detalhe || '').split(' — ');
        return `<div class="adm-reg"><i class="ponto ${inf.cor}"></i><span class="adm-hora">${t.getHours()}h${p2(t.getMinutes())}</span>
          <span class="adm-txt"><b>${esc(r.nome || 'Alguém')}</b> ${inf.verbo}${inf.tipo === 'eventos' && tit ? ` <b>“${esc(tit)}”</b>` : ''}
          ${r.detalhe && r.detalhe.includes(' — ') ? `<small>${esc(r.detalhe.split(' — ').slice(1).join(' — '))}</small>` : ''}
          <small class="adm-ap">${esc(comoEntrou(r.aparelho))}${r.local ? ' · ' + esc(r.local) : ''}</small></span></div>`; }).join('')}</div>`).join('');
    const chip = (t, rot) => `<button class="tipo-chip" aria-pressed="${tipo === t}" data-acao="adm-tipo" data-tipo="${t}">${rot}</button>`;
    corpo = `
      <div class="controles"><label class="filtro chip">${icone('pessoa', 'ic-p')}<select data-adm-nome aria-label="Pessoa">
        <option value="">Todas as pessoas</option>${gente.map((p) => `<option ${p.nome === S.adminNome ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label>
        <label class="filtro chip">${icone('dia', 'ic-p')}<select data-adm-dias aria-label="Período">${[7, 30, 90].map((n) => `<option value="${n}" ${n === (S.adminDias || 30) ? 'selected' : ''}>Últimos ${n} dias</option>`).join('')}</select></label></div>
      <div class="tipos">${chip('tudo', 'Tudo')}${chip('entradas', 'Entradas')}${chip('eventos', 'Eventos')}${chip('alertas', 'Alertas')}</div>
      ${linhas ? `<div class="bloco-lista adm-lista">${linhas}</div>` : '<div class="vazio placa">Nada registrado com esses filtros.</div>'}`;
  }
  const tab = (id, rot) => `<button role="tab" aria-selected="${aba === id}" data-acao="adm-aba" data-aba="${id}">${rot}</button>`;
  return `<section class="revela">
    <div class="visao-cab"><h1 class="visao-tit">Administrador<small>Quem está usando a agenda e o que foi feito</small></h1></div>
    <div class="adm-abas" role="tablist">${tab('resumo', 'Resumo')}${tab('pessoas', 'Pessoas')}${tab('historico', 'Histórico')}</div>
    ${corpo}
    <button class="ver-mais" data-acao="adm-sair">${icone('sair', 'ic-p')}Sair do modo administrador</button>
  </section>`;
}

function registrosDemo() {
  const agora = Date.now(); const h = 3600e3; const d = 864e5;
  const r = (t, nome, acao, detalhe, aparelho) => ({ em: agora - t, nome, acao, detalhe, aparelho, local: 'Porto Alegre' });
  const registros = [
    r(.2 * h, 'Pastor Nathan', 'Abriu a agenda', null, 'iPhone · app instalado'),
    r(1.1 * h, 'Pastora Lorrana', 'Marcou um evento', 'Ensaio do casamento — sex, 4/12 às 18h30 · Templo', 'iPhone · app instalado'),
    r(1.2 * h, 'Pastora Lorrana', 'Abriu a agenda', null, 'iPhone · app instalado'),
    r(3 * h, null, 'Errou o código da igreja', null, 'Android · Chrome'),
    r(5 * h, 'Pastor Heitor', 'Alterou um evento', 'Culto de jovens — sáb, 5/12 às 19h30 · Salão social', 'Android · app instalado'),
    r(5.1 * h, 'Pastor Heitor', 'Ativou as notificações', null, 'Android · app instalado'),
    r(5.2 * h, 'Pastor Heitor', 'Fez login', null, 'Android · app instalado'),
    r(1 * d + 2 * h, 'Apóstolo Alexandro', 'Abriu a agenda', null, 'iPhone · app instalado'),
    r(1 * d + 3 * h, 'Pastora Rita', 'Cancelou um dia de evento', 'Círculo de oração — ter, 8/12', 'Android · app instalado'),
    r(1 * d + 3.2 * h, 'Pastora Rita', 'Fez login', null, 'Android · app instalado'),
    r(2 * d, 'Apóstola Vanderleia', 'Marcou um evento', 'Reunião de pastores — seg, 7/12 às 9h · Gabinete pastoral', 'iPhone · Safari'),
    r(2 * d + .1 * h, 'Apóstola Vanderleia', 'Fez login', null, 'iPhone · Safari'),
    r(3 * d, 'Pastor Odair', 'Apagou um evento', 'Mutirão de limpeza — sáb, 12/12 às 8h · Templo', 'Windows · Chrome'),
    r(3 * d + .2 * h, 'Pastor Odair', 'Fez login', null, 'Windows · Chrome'),
    r(4 * d, 'Pastor Nathan', 'Ativou as notificações', null, 'iPhone · app instalado'),
    r(4 * d + .1 * h, 'Pastor Nathan', 'Fez login', null, 'iPhone · app instalado'),
    r(4 * d + 2 * h, 'Pastora Lorrana', 'Ativou as notificações', null, 'iPhone · app instalado'),
    r(4 * d + 2.1 * h, 'Pastora Lorrana', 'Fez login', null, 'iPhone · app instalado'),
    r(5 * d, 'Apóstolo Alexandro', 'Ativou as notificações', null, 'iPhone · app instalado'),
    r(5 * d + .1 * h, 'Apóstolo Alexandro', 'Fez login', null, 'iPhone · app instalado'),
    r(5 * d + 1 * h, 'Pastora Rita', 'Ativou as notificações', null, 'Android · app instalado'),
  ];
  const pessoas = {}; const resumo = {};
  for (const x of registros) {
    if (!x.nome) continue;
    const k = x.nome + '|' + x.acao; const q = resumo[k] ||= { nome: x.nome, acao: x.acao, n: 0, primeiro: x.em, ultimo: x.em, instalado: 0 };
    q.n++; q.primeiro = Math.min(q.primeiro, x.em); q.ultimo = Math.max(q.ultimo, x.em); if (/app instalado/.test(x.aparelho)) q.instalado = 1;
    const p = pessoas[x.nome] ||= { nome: x.nome, ultimo: 0, aparelho: x.aparelho }; if (x.em > p.ultimo) { p.ultimo = x.em; p.aparelho = x.aparelho; }
  }
  const notificacoes = ['Pastor Nathan', 'Pastora Lorrana', 'Pastor Heitor', 'Apóstolo Alexandro', 'Pastora Rita'].map((nome) => ({ nome, n: 1 }));
  return { registros, pessoas: Object.values(pessoas), resumo: Object.values(resumo), notificacoes, lideres: S.lideres };
}

function barraSelecao() {
  const sel = S.selRec; const a = sel.ini, b = sel.fim || sel.ini;
  const [x, y] = a && b ? (a < b ? [a, b] : [b, a]) : [a, b];
  const info = x ? periodo(x, y) : null;
  return `<div class="sel-barra">
    <p>${!x ? `<b>Toque no primeiro dia</b> do recesso.` : !sel.fim ? `Começa em <b>${info.texto}</b>. Agora <b>toque no último dia</b> (pode passar para o próximo mês).` : `Recesso de <b>${info.texto}</b>, ${info.dias} ${info.dias === 1 ? 'dia' : 'dias'}.`}</p>
    ${sel.fim ? `<label class="campo"><span>Nome</span><input class="entrada" data-rec-nome value="${esc(sel.nome || 'Recesso de fim de ano')}" maxlength="60"></label>` : ''}
    <div class="acoes"><button class="botao botao-vidro esq" data-acao="rec-cancelar">Cancelar</button>${sel.fim ? `<button class="botao botao-ouro" data-acao="rec-salvar">${sel.id ? 'Salvar novas datas' : 'Salvar recesso'}</button>` : ''}</div>
  </div>`;
}
async function salvarRecesso() {
  const sel = S.selRec; const nome = ($app.querySelector('[data-rec-nome]')?.value || '').trim() || 'Recesso';
  const [ini, fim] = sel.ini < sel.fim ? [sel.ini, sel.fim] : [sel.fim, sel.ini];
  const corpo = { title: nome, type: 'recesso', space: 'igreja', date: ini, end_date: fim, all_day: 1, start: null, end: null, recur: 'none' };
  S.selRec = null;
  await salvarEvento(sel.id ? { ...corpo, id: sel.id } : corpo, sel.id ? 'Recesso alterado' : 'Recesso marcado');
}

// ================= Cliques =================
$app.addEventListener('change', async (e) => {
  if (e.target.matches('[data-adm-nome]')) { S.adminNome = e.target.value; desenhar(); return; }
  if (e.target.matches('[data-adm-dias]')) { S.adminDias = +e.target.value; try { await carregarAdmin(); } catch (x) { avisar(x.message); } desenhar(); return; }
  if (!e.target.matches('[data-filtro]')) return;
  S.filtro = e.target.value; const y = window.scrollY; desenhar();
  $app.querySelector('main > section')?.classList.remove('revela'); window.scrollTo({ top: y });
});
$app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-acao]'); if (!el) return;
  const a = el.dataset.acao;
  if (a === 'vista') { e.preventDefault(); if (el.dataset.hoje) S.cursor = new Date(); if (S.vista !== el.dataset.v) irPara(el.dataset.v); else window.scrollTo({ top: 0, behavior: 'smooth' }); }
  else if (a === 'novo') formulario({}, el.dataset.data ? { date: el.dataset.data } : {});
  else if (a === 'trocar') escolherPessoa();
  else if (a === 'rec-iniciar') { S.selRec = { ini: null, fim: null }; desenhar(); }
  else if (a === 'rec-cancelar') { S.selRec = null; desenhar(); }
  else if (a === 'rec-salvar') salvarRecesso();
  else if (a === 'sel-rec') {
    const d = el.dataset.data; const sel = S.selRec;
    if (!sel.ini || sel.fim) { sel.ini = d; sel.fim = null; } else sel.fim = d;
    const y = window.scrollY; desenhar(); $app.querySelector('main > section')?.classList.remove('revela'); window.scrollTo({ top: y });
  }
  else if (a === 'adm-aba') { S.adminAba = el.dataset.aba; desenhar(); }
  else if (a === 'adm-filtro') { S.adminNome = el.dataset.nome; S.adminTipo = 'tudo'; S.adminAba = 'historico'; desenhar(); window.scrollTo({ top: 0 }); }
  else if (a === 'adm-tipo') { S.adminTipo = el.dataset.tipo; desenhar(); }
  else if (a === 'adm-tipo-hist') { S.adminNome = ''; S.adminTipo = el.dataset.tipo; S.adminAba = 'historico'; desenhar(); window.scrollTo({ top: 0 }); }
  else if (a === 'adm-sair') sairAdmin();
  else if (a === 'ativar-push') ativarPush().then(desenhar);
  else if (a === 'fechar-push') { guardar.por('mapv-push-fechado', true); desenhar(); }
  else if (a === 'novo-grade') {
    if (e.target !== el) return;
    const y = e.clientY - el.getBoundingClientRect().top; const m = 7 * 60 + Math.floor(y / 46 * 2) * 30;
    formulario({}, { date: el.dataset.data, start: `${p2(Math.floor(m / 60))}:${p2(m % 60)}`, end: `${p2(Math.min(23, Math.floor(m / 60) + 2))}:${p2(m % 60)}` });
  }
  else if (a === 'ver') verEvento(el.dataset.id, el.dataset.data);
  else if (a === 'dia') verDia(el.dataset.data);
  else if (a === 'ajustes') ajustes();
  else if (a === 'filtro') { S.filtro = el.dataset.f; const y = window.scrollY; desenhar(); $app.querySelector('main > section')?.classList.remove('revela'); window.scrollTo({ top: y }); }
  else if (a === 'lente') { S.diaLente = iso(somaDias(deIso(S.diaLente), +el.dataset.n)); const y = window.scrollY; desenhar(); $app.querySelector('main > section')?.classList.remove('revela'); window.scrollTo({ top: y }); }
  else if (a === 'abrir-mes') { S.cursor = new Date(S.cursor.getFullYear(), +el.dataset.m, 1, 12); irPara('mes'); }
  else if (a === 'passo') {
    const n = +el.dataset.n; const c = S.cursor;
    if (!n) S.cursor = new Date();
    else if (S.vista === 'mes') S.cursor = new Date(c.getFullYear(), c.getMonth() + n, 1, 12);
    else S.cursor = new Date(c.getFullYear() + n, c.getMonth(), 1, 12);
    desenhar();
  }
});

// ================= Entrada =================
function telaEntrar(temCodigo, erro = '') {
  $app.innerHTML = `<div class="entrar"><div class="entrar-cartao"><div class="entrar-miolo revela">
    <img src="/logo.png" alt="MAPV — Ministério Apostólico Palavra de Vida">
    <h1>Agenda da Igreja</h1>
    <p>${temCodigo ? 'Escolha seu nome e digite o código da igreja.' : 'Primeiro acesso: crie o código que todos vão usar para entrar.'}</p>
    <form novalidate>
      <label class="campo"><span>Quem é você?</span><select class="entrada" name="nome" required>${opcoesLideres(S.nome)}</select></label>
      <label class="campo"><span>${temCodigo ? 'Código da igreja' : 'Crie o código da igreja'}</span><input class="entrada" name="codigo" type="text" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="${temCodigo ? 'current-password' : 'new-password'}" minlength="4" required></label>
      <p class="erro">${esc(erro)}</p>
      <button class="botao botao-ouro" type="submit">${temCodigo ? 'Entrar' : 'Criar código e entrar'}<span class="bolha">${icone('depois', 'ic-p')}</span></button>
    </form>
    ${temCodigo ? '<p class="entrar-ajuda">Não sabe o código? Peça a um dos pastores.</p>' : ''}</div></div></div>`;
  const f = $app.querySelector('form');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const nome = f.nome.value.trim(); const codigo = f.codigo.value.trim();
    const err = (t) => { f.querySelector('.erro').textContent = t; };
    if (!nome) return err('Escolha seu nome: ele aparece em tudo que você marcar ou alterar.');
    if (codigo.length < 4) return err('O código precisa ter pelo menos 4 caracteres.');
    try {
      if (!temCodigo) await chamar('POST', '/criar-codigo', { codigo });
      S.nome = nome; S.codigo = codigo; guardar.por('mapv-nome', nome); guardar.por('mapv-codigo', codigo);
      S.acabouDeEntrar = true; await carregar(); S.acabouDeEntrar = false;
      await verificarPush(); garantirPessoa();
    } catch (x) { err(x.status === 401 ? 'Código incorreto. Confira com os outros pastores.' : x.message); }
  };
}
async function carregar() {
  const r = await chamar('GET', '/tudo');
  S.eventos = r.eventos; S.espacos = r.espacos; if (r.lideres?.length) S.lideres = r.lideres;
  guardar.por('mapv-cache', r);
  desenhar();
}

async function iniciar() {
  const v = location.hash.slice(1); if (['inicio', 'mes', 'ano'].includes(v)) S.vista = v;
  let saude = null;
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 4000);
    const r = await fetch('/api/saude', { signal: ctl.signal });
    saude = r.ok ? await r.json() : null;
  } catch { saude = null; }
  if (!saude?.ok) {
    // sem servidor: abre a prévia com eventos de exemplo (ou a última agenda salva, se estiver offline)
    const cache = guardar.ler('mapv-cache', null);
    if (cache && S.codigo && navigator.onLine === false) { S.eventos = cache.eventos; S.espacos = cache.espacos; desenhar(); avisar('Sem internet: mostrando a última agenda salva'); return; }
    S.modo = 'demo';
    const d = demo.carregar(); S.eventos = d.eventos; S.espacos = d.espacos; if (d.lideres) S.lideres = d.lideres;
    if (precisaInstalar()) return telaInstalar();
    desenhar(); garantirPessoa(); return;
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (precisaInstalar()) return telaInstalar();
  if (saude.lideres?.length) S.lideres = saude.lideres;
  if (!saude.temCodigo || !S.codigo) return telaEntrar(saude.temCodigo);
  if (S.adminSenha) chamar('GET', '/admin/verificar').catch((e) => { if (e.status === 403) { S.adminSenha = null; guardar.tirar('mapv-adm'); } });
  try { await carregar(); await verificarPush(); desenhar(); garantirPessoa(); } catch (e) { if (e.status === 401) telaEntrar(true, 'O código mudou. Entre de novo.'); else { avisar(e.message); const c = guardar.ler('mapv-cache', null); if (c) { S.eventos = c.eventos; S.espacos = c.espacos; desenhar(); } } }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
// mantém a agulha do "agora" andando
setInterval(() => { if (!folhaAtual && S.espacos.length && S.vista === 'inicio') { const y = window.scrollY; desenhar(); $app.querySelector('main > section')?.classList.remove('revela'); window.scrollTo({ top: y }); } }, 60000);
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (S.espacos.length && v !== S.vista && ['inicio', 'mes', 'ano'].includes(v)) { fecharFolha(true); irPara(v); } });
iniciar();
