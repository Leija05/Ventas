import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, FileDown, MessageCircle, Mail, Copy, Check, TrendingUp, TrendingDown, Loader2 } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { deviceHeaders, openPdf } from '../../lib/deviceKey';
import './report.css';

interface Report {
  label: string; start: string; end: string;
  totals: { revenue: number; profit: number; margin_pct: number; sales_count: number; units: number; avg_ticket: number; expenses: number; net_balance: number };
  change: { revenue_pct: number | null; profit_pct: number | null; sales_pct: number | null; expenses_pct: number | null };
  series: { date: string; label: string; revenue: number; profit: number; sales: number }[];
  best_day: { label: string; revenue: number } | null;
  top_products: { name: string; quantity: number; revenue: number; profit: number }[];
  payment_methods: { method: string; total: number; count: number }[];
  expenses_by_category: { category: string; total: number }[];
  top_customers: { name: string; total: number; count: number }[];
}

type Period = 'day' | 'week' | 'month' | 'custom';
const TABS: [Period, string][] = [['day', 'Hoy'], ['week', 'Semana'], ['month', 'Mes'], ['custom', 'Rango']];
const money = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, { ...init, headers: { ...deviceHeaders() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo cargar el reporte.');
  return body as T;
}

const Delta: React.FC<{ pct: number | null; invert?: boolean }> = ({ pct, invert }) => {
  if (pct === null) return <span className="rp-delta">sin comparación</span>;
  const good = invert ? pct <= 0 : pct >= 0;
  return <span className={`rp-delta ${good ? 'good' : 'bad'}`}>{pct >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {Math.abs(pct).toFixed(0)}% vs anterior</span>;
};

export const PeriodReport: React.FC = () => {
  const [period, setPeriod] = useState<Period>('week');
  const [ref, setRef] = useState(() => new Date());
  const [from, setFrom] = useState(() => iso(new Date(Date.now() - 13 * 864e5)));
  const [to, setTo] = useState(() => iso(new Date()));
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  const query = useMemo(() => period === 'custom' ? `period=custom&start=${from}&end=${to}` : `period=${period}&date=${iso(ref)}`, [period, ref, from, to]);

  useEffect(() => {
    let alive = true; setError('');
    api<Report>(`/reports?${query}`).then((d) => alive && setR(d)).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [query]);

  const shift = (dir: number) => {
    const d = new Date(ref);
    if (period === 'day') d.setDate(d.getDate() + dir); else if (period === 'week') d.setDate(d.getDate() + 7 * dir); else d.setMonth(d.getMonth() + dir);
    setRef(d);
  };

  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 4000); };
  const act = useCallback(async (kind: 'pdf' | 'wa' | 'copy' | 'mail') => {
    setBusy(true);
    try {
      if (kind === 'pdf') await openPdf(`${APP_CONFIG.API_BASE_URL}/reports/pdf?${query}`);
      else if (kind === 'mail') { const o = await api<{ to: string }>(`/reports/send?${query.replace(/&start=.*/, '')}`, { method: 'POST' }); flash(`Enviado a ${o.to}`); }
      else {
        const { text } = await api<{ text: string }>(`/reports/text?${query}`);
        if (kind === 'wa') window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }
      }
    } catch (e: any) { flash(e.message || 'No se pudo completar la acción.'); } finally { setBusy(false); }
  }, [query]);

  const max = Math.max(...(r?.series.map((s) => s.revenue) ?? [0]), 1);
  const t = r?.totals;

  return (
    <section className="rp">
      <div className="rp-head">
        <div><h3>Reporte por periodo</h3><p>{r?.label ?? 'Cargando…'}</p></div>
        <div className="rp-tabs" role="tablist">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} className={period === k ? 'on' : ''} onClick={() => { setPeriod(k); setRef(new Date()); }}>{l}</button>)}
        </div>
      </div>

      <div className="rp-nav">
        {period !== 'custom' ? (<>
          <button onClick={() => shift(-1)} aria-label="Anterior"><ChevronLeft size={16} /></button>
          <button onClick={() => setRef(new Date())}>Actual</button>
          <button onClick={() => shift(1)} aria-label="Siguiente"><ChevronRight size={16} /></button>
        </>) : (<>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /> <span>a</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </>)}
        <div className="rp-actions">
          <button onClick={() => act('pdf')} disabled={busy}><FileDown size={15} /> PDF</button>
          <button onClick={() => act('wa')} disabled={busy}><MessageCircle size={15} /> WhatsApp</button>
          <button onClick={() => act('copy')} disabled={busy}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copiado' : 'Copiar'}</button>
          {period !== 'custom' && <button onClick={() => act('mail')} disabled={busy}>{busy ? <Loader2 size={15} className="rp-spin" /> : <Mail size={15} />} Enviarme por correo</button>}
        </div>
      </div>
      <AnimatePresence>{(note || error) && <motion.p className="rp-note" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{error || note}</motion.p>}</AnimatePresence>

      {r && t && (
        <motion.div key={query} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <div className="rp-kpis">
            <div className="rp-kpi"><small>Ventas</small><b>{money(t.revenue)}</b><Delta pct={r.change.revenue_pct} /></div>
            <div className="rp-kpi"><small>Ganancia</small><b>{money(t.profit)}</b><Delta pct={r.change.profit_pct} /></div>
            <div className="rp-kpi"><small>Gastos</small><b>{money(t.expenses)}</b><Delta pct={r.change.expenses_pct} invert /></div>
            <div className="rp-kpi"><small>Balance</small><b>{money(t.net_balance)}</b><span className="rp-delta">{t.sales_count} ventas · {t.units} pzas</span></div>
          </div>

          <div className="rp-chart" aria-label="Ventas por día">
            {r.series.map((s, i) => (
              <div key={s.date} className="rp-bar" title={`${s.label}: ${money(s.revenue)} (${s.sales} ventas)`}>
                <motion.i initial={{ height: 0 }} animate={{ height: `${Math.max((s.revenue / max) * 100, s.revenue ? 4 : 0)}%` }} transition={{ delay: Math.min(i * 0.02, 0.5), duration: 0.5 }} />
                {r.series.length <= 14 && <span>{s.label}</span>}
              </div>
            ))}
          </div>
          {r.best_day && <p className="rp-sub">Mejor día: <b>{r.best_day.label}</b> con {money(r.best_day.revenue)} · ticket promedio {money(t.avg_ticket)} · margen {t.margin_pct}%</p>}

          <div className="rp-cols">
            <div><h4>Más vendidos</h4>{r.top_products.length ? r.top_products.slice(0, 6).map((p) => (
              <div className="rp-row" key={p.name}><span>{p.name}</span><b>{p.quantity} pzas</b><em>{money(p.revenue)}</em></div>)) : <p className="rp-empty">Sin ventas en este periodo.</p>}</div>
            <div><h4>Formas de pago</h4>{r.payment_methods.map((p) => <div className="rp-row" key={p.method}><span>{p.method}</span><b>{p.count}</b><em>{money(p.total)}</em></div>)}
              {r.top_customers.length > 0 && <><h4>Mejores clientes</h4>{r.top_customers.map((p) => <div className="rp-row" key={p.name}><span>{p.name}</span><b>{p.count}</b><em>{money(p.total)}</em></div>)}</>}</div>
            <div><h4>Gastos por categoría</h4>{r.expenses_by_category.length ? r.expenses_by_category.map((p) => <div className="rp-row" key={p.category}><span>{p.category}</span><em>{money(p.total)}</em></div>) : <p className="rp-empty">Sin gastos.</p>}</div>
          </div>
        </motion.div>
      )}
    </section>
  );
};
