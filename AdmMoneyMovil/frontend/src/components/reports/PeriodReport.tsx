import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MobileApiService, PeriodReportData } from '../../services/api';
import { radii, spacing, useThemeColors } from '../../theme';

type Period = 'day' | 'week' | 'month';
const TABS: [Period, string][] = [['day', 'Hoy'], ['week', 'Semana'], ['month', 'Mes']];
const money = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Reporte por día, semana o mes, con comparación, PDF, compartir por WhatsApp y envío por correo. */
export const PeriodReport: React.FC = () => {
  const c = useThemeColors();
  const [period, setPeriod] = useState<Period>('week');
  const [ref, setRef] = useState(new Date());
  const [r, setR] = useState<PeriodReportData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const query = useMemo(() => `period=${period}&date=${iso(ref)}`, [period, ref]);

  useEffect(() => {
    let alive = true; setError('');
    MobileApiService.getReport(query).then((d) => alive && setR(d)).catch(() => alive && setError('No se pudo cargar el reporte.'));
    return () => { alive = false; };
  }, [query]);

  const shift = (dir: number) => {
    const d = new Date(ref);
    if (period === 'day') d.setDate(d.getDate() + dir); else if (period === 'week') d.setDate(d.getDate() + 7 * dir); else d.setMonth(d.getMonth() + dir);
    setRef(d);
  };
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 4000); };
  const run = async (kind: 'pdf' | 'share' | 'mail') => {
    setBusy(true);
    try {
      if (kind === 'pdf') await Linking.openURL(MobileApiService.reportPdfUrl(query));
      else if (kind === 'share') await Share.share({ message: await MobileApiService.getReportText(query) });
      else { const o = await MobileApiService.sendReportEmail(query); flash(`Enviado a ${o.to}`); }
    } catch { flash(kind === 'mail' ? 'No se pudo enviar. Guarda tu correo en Ajustes del negocio.' : 'No se pudo completar la acción.'); }
    finally { setBusy(false); }
  };

  const max = Math.max(...(r?.series.map((s) => s.revenue) ?? [0]), 1);
  const delta = (pct: number | null, invert = false) => pct === null ? null : (
    <Text style={{ fontSize: 11, color: (invert ? pct <= 0 : pct >= 0) ? c.emerald : '#DC2626' }}>{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}% vs anterior</Text>);
  const Kpi = ({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) => (
    <View style={[s.kpi, { backgroundColor: c.bgTertiary }]}><Text style={[s.kpiLabel, { color: c.textDim }]}>{label}</Text><Text style={[s.kpiValue, { color: c.textMain }]}>{value}</Text>{extra}</View>);

  return (
    <View style={[s.card, { backgroundColor: c.bgCard, borderColor: c.borderSubtle }]}>
      <Text style={[s.title, { color: c.textMain }]}>Reporte por periodo</Text>
      <Text style={{ color: c.textMuted, marginBottom: spacing.sm }}>{r?.label ?? 'Cargando…'}</Text>
      <View style={[s.tabs, { backgroundColor: c.bgTertiary }]}>
        {TABS.map(([k, l]) => (
          <TouchableOpacity key={k} style={[s.tab, period === k && { backgroundColor: c.brand }]} onPress={() => { setPeriod(k); setRef(new Date()); }}>
            <Text style={{ color: period === k ? '#fff' : c.textMuted, fontWeight: '700' }}>{l}</Text>
          </TouchableOpacity>))}
      </View>
      <View style={s.nav}>
        <TouchableOpacity onPress={() => shift(-1)} style={[s.navBtn, { backgroundColor: c.bgTertiary }]}><Ionicons name="chevron-back" size={18} color={c.textMain} /></TouchableOpacity>
        <TouchableOpacity onPress={() => setRef(new Date())}><Text style={{ color: c.brand, fontWeight: '700' }}>Actual</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => shift(1)} style={[s.navBtn, { backgroundColor: c.bgTertiary }]}><Ionicons name="chevron-forward" size={18} color={c.textMain} /></TouchableOpacity>
      </View>
      {!!(error || note) && <Text style={{ color: error ? '#DC2626' : c.brand, marginBottom: 8 }}>{error || note}</Text>}
      {r && (
        <>
          <View style={s.kpis}>
            <Kpi label="VENTAS" value={money(r.totals.revenue)} extra={delta(r.change.revenue_pct)} />
            <Kpi label="GANANCIA" value={money(r.totals.profit)} extra={delta(r.change.profit_pct)} />
            <Kpi label="GASTOS" value={money(r.totals.expenses)} extra={delta(r.change.expenses_pct, true)} />
            <Kpi label="BALANCE" value={money(r.totals.net_balance)} extra={<Text style={{ fontSize: 11, color: c.textDim }}>{r.totals.sales_count} ventas · {r.totals.units} pzas</Text>} />
          </View>
          <View style={s.chart}>
            {r.series.map((d) => (
              <View key={d.date} style={s.barCol}>
                <View style={[s.bar, { height: `${Math.max((d.revenue / max) * 100, d.revenue ? 4 : 0)}%`, backgroundColor: c.brand }]} />
                {r.series.length <= 8 && <Text style={[s.barLabel, { color: c.textDim }]}>{d.label}</Text>}
              </View>))}
          </View>
          {r.best_day && <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 18 }}>Mejor día: {r.best_day.label} con {money(r.best_day.revenue)} · ticket promedio {money(r.totals.avg_ticket)}</Text>}
          <Text style={[s.h4, { color: c.textMain }]}>Más vendidos</Text>
          {r.top_products.length ? r.top_products.slice(0, 5).map((p) => (
            <View key={p.name} style={s.row}><Text style={{ flex: 1, color: c.textMain }} numberOfLines={1}>{p.name}</Text><Text style={{ color: c.textMuted }}>{p.quantity} pzas</Text><Text style={{ color: c.textMain, fontWeight: '700', width: 90, textAlign: 'right' }}>{money(p.revenue)}</Text></View>))
            : <Text style={{ color: c.textDim }}>Sin ventas en este periodo.</Text>}
          {r.payment_methods.length > 0 && <><Text style={[s.h4, { color: c.textMain }]}>Formas de pago</Text>
            {r.payment_methods.map((p) => <View key={p.method} style={s.row}><Text style={{ flex: 1, color: c.textMain }}>{p.method}</Text><Text style={{ color: c.textMain, fontWeight: '700' }}>{money(p.total)}</Text></View>)}</>}
          {r.expenses_by_category.length > 0 && <><Text style={[s.h4, { color: c.textMain }]}>Gastos por categoría</Text>
            {r.expenses_by_category.map((p) => <View key={p.category} style={s.row}><Text style={{ flex: 1, color: c.textMain }}>{p.category}</Text><Text style={{ color: c.textMain, fontWeight: '700' }}>{money(p.total)}</Text></View>)}</>}
        </>
      )}
      <View style={s.actions}>
        {([['pdf', 'document-text', 'PDF'], ['share', 'logo-whatsapp', 'Compartir'], ['mail', 'mail', 'Por correo']] as const).map(([k, icon, l]) => (
          <TouchableOpacity key={k} disabled={busy} onPress={() => run(k)} style={[s.act, { borderColor: c.borderSubtle, backgroundColor: c.bgTertiary }]}>
            {busy && k === 'mail' ? <ActivityIndicator size="small" /> : <Ionicons name={icon} size={16} color={c.brand} />}
            <Text style={{ color: c.textMain, fontWeight: '700', fontSize: 12 }}>{l}</Text>
          </TouchableOpacity>))}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radii.lg, borderWidth: 1, marginBottom: spacing.md },
  title: { fontSize: 18, fontWeight: '800' },
  tabs: { flexDirection: 'row', padding: 3, borderRadius: radii.md, marginBottom: spacing.sm },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radii.sm },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  navBtn: { width: 36, height: 32, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpi: { width: '48%', flexGrow: 1, padding: 12, borderRadius: radii.md, gap: 2 },
  kpiLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  kpiValue: { fontSize: 18, fontWeight: '800' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 120, marginTop: spacing.md },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '100%', maxWidth: 32, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  barLabel: { position: 'absolute', bottom: -16, fontSize: 9 },
  h4: { fontWeight: '800', marginTop: spacing.md, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  actions: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  act: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: radii.md, borderWidth: 1 },
});
