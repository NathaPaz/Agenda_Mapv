// Datas e repetição dos eventos — usado pelo site e pelo servidor (lembretes).
export const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const deIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export function datasDoEvento(ev, a, b) {
  const pula = new Set((ev.skips || '').split(',').filter(Boolean));
  const limite = ev.until && ev.until < b ? ev.until : b;
  const out = [];
  const add = (s) => { if (s >= a && s <= limite && !pula.has(s)) out.push(s); };
  const r = ev.recur || 'none';
  if (r === 'none') {
    if (ev.end_date && ev.end_date > ev.date) { // vários dias seguidos
      for (let d = deIso(ev.date), n = 0; iso(d) <= ev.end_date && n < 60; d = somaDias(d, 1), n++) add(iso(d));
    } else add(ev.date);
    return out;
  }
  const ini = deIso(ev.date);
  if (r === 'weekly' || r === 'biweekly') {
    const passo = r === 'weekly' ? 7 : 14;
    let d = ini;
    if (ev.date < a) { const dif = Math.floor((deIso(a) - ini) / 864e5); d = somaDias(ini, Math.floor(dif / passo) * passo); }
    for (let n = 0; iso(d) <= limite && n < 1000; d = somaDias(d, passo), n++) add(iso(d));
  } else if (r === 'monthly' || r === 'yearly') {
    const dia = ini.getDate(); const passo = r === 'monthly' ? 1 : 12;
    let k = 0;
    if (ev.date < a) { const A = deIso(a); k = Math.max(0, Math.floor(((A.getFullYear() - ini.getFullYear()) * 12 + A.getMonth() - ini.getMonth()) / passo) * passo); }
    for (let n = 0; n < 400; n++, k += passo) {
      const d = new Date(ini.getFullYear(), ini.getMonth() + k, dia, 12);
      if (d.getDate() !== dia) continue; // mês sem esse dia
      const s = iso(d); if (s > limite) break; add(s);
    }
  }
  return out;
}
