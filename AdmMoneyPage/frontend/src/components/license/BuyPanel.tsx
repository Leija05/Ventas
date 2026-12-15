import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CreditCard, Landmark, MessageCircle, Check, Loader2, AlertCircle, Clock, BadgeCheck, ArrowLeft, ExternalLink } from 'lucide-react';
import { FALLBACK_PLANS, Order, PlansResponse, createOrder, fetchPlans, getOrder, priceLabel, saveOrder, savedOrder } from './purchase';

interface Props { initialPlan?: string; onToken: (token: string) => Promise<void> }

/** Compra de licencia: elegir plan, pagar con tarjeta o pedir por WhatsApp, y activarse solo al recibir el token. */
export const BuyPanel: React.FC<Props> = ({ initialPlan, onToken }) => {
  const [info, setInfo] = useState<PlansResponse | null>(null);
  const [plan, setPlan] = useState(initialPlan || 'anual');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<'' | 'tarjeta' | 'whatsapp'>('');
  const [error, setError] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [orderId, setOrderId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('pedido') || savedOrder());
  const activating = useRef(false);

  useEffect(() => { fetchPlans().then(setInfo).catch(() => setInfo(null)); }, []);
  useEffect(() => { if (initialPlan) setPlan(initialPlan); }, [initialPlan]);

  // Consulta el pedido cada 5 s; con el token entregado, activa el sistema solo.
  useEffect(() => {
    if (!orderId) return;
    let stop = false;
    const tick = async () => {
      try {
        const o = await getOrder(orderId, true);
        if (stop) return;
        setOrder(o);
        if (o.status === 'entregado' && o.token && !activating.current) {
          activating.current = true;
          saveOrder(null);
          try { await onToken(o.token); } catch (e: any) { activating.current = false; setError(e?.message || 'No se pudo activar.'); }
        }
      } catch (e: any) {
        if (!stop && /no encontrado/i.test(e?.message || '')) { saveOrder(null); setOrderId(null); setOrder(null); }
      }
    };
    tick();
    const t = setInterval(tick, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [orderId, onToken]);

  const plans = info?.plans ?? FALLBACK_PLANS;
  const chosen = plans.find((p) => p.id === plan) ?? plans[0];
  const cardOk = !!info?.card_enabled && chosen.card;
  const nameOk = name.trim().length >= 2;

  const start = async (method: 'tarjeta' | 'whatsapp') => {
    setBusy(method); setError('');
    // Abrimos la pestaña ya (evita bloqueo de ventanas) y la dirigimos cuando el servidor responda.
    const win = window.open('', '_blank');
    try {
      const o = await createOrder(chosen.id, method, name);
      saveOrder(o.id); setOrderId(o.id); setOrder(o);
      const url = method === 'tarjeta' ? o.checkout_url : o.whatsapp_url;
      if (win && url) win.location.href = url; else if (url) window.location.href = url;
    } catch (e: any) { win?.close(); setError(e?.message || 'No se pudo crear el pedido.'); }
    finally { setBusy(''); }
  };

  const cancel = () => { saveOrder(null); setOrderId(null); setOrder(null); setError(''); activating.current = false; };

  if (orderId) {
    const paid = order?.status === 'pagado' || order?.status === 'entregado';
    const steps = order?.method === 'tarjeta'
      ? [['Pedido creado', true], ['Pago confirmado', paid], ['Licencia entregada', order?.status === 'entregado']]
      : [['Mensaje enviado a tu proveedor', true], ['Transferencia confirmada', paid], ['Licencia entregada', order?.status === 'entregado']];
    return (
      <div className="lg-buy">
        <div className="lg-wait"><Loader2 size={22} className="lg-spin" /><div><b>Esperando tu licencia…</b><span>Esta pantalla se activará sola; puedes dejarla abierta.</span></div></div>
        <ul className="lg-steps">
          {steps.map(([label, ok], i) => (
            <li key={i} className={ok ? 'ok' : ''}>{ok ? <BadgeCheck size={18} /> : <Clock size={18} />}{label as string}</li>
          ))}
        </ul>
        {order?.method === 'whatsapp' && info?.transfer_info && <div className="lg-transfer"><b>Datos para transferir</b><pre>{info.transfer_info}</pre></div>}
        {order && (
          <div className="lg-two">
            {order.method === 'whatsapp' && <a className="lg-icon-btn" href={order.whatsapp_url} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Abrir WhatsApp otra vez</a>}
            {order.method === 'tarjeta' && order.status === 'pendiente' && <a className="lg-icon-btn" href={order.whatsapp_url} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Ya pagué, avisar</a>}
            <button className="lg-icon-btn" onClick={cancel}><ArrowLeft size={15} /> Cambiar de plan</button>
          </div>
        )}
        <p className="lg-hint">Pedido <code>{orderId}</code>. Si cerraste el pago con tarjeta sin terminar, elige tu plan de nuevo.</p>
        {error && <div className="lg-err" role="alert"><AlertCircle size={17} /><span>{error}</span></div>}
      </div>
    );
  }

  return (
    <div className="lg-buy">
      <div className="lg-plans">
        {plans.map((p) => (
          <button key={p.id} className={`lg-plan ${p.id === plan ? 'on' : ''}`} onClick={() => setPlan(p.id)} aria-pressed={p.id === plan}>
            {p.id === 'anual' && <i>Más elegido</i>}
            <b>{p.name}</b><span>{p.duration}</span><strong>{priceLabel(p)}</strong>
            {p.id === plan && <motion.em layoutId="plan-check" className="lg-plan-check"><Check size={13} /></motion.em>}
          </button>
        ))}
      </div>
      <label className="lg-label" htmlFor="lg-biz">Nombre de tu negocio</label>
      <input id="lg-biz" className="lg-input" style={{ marginTop: '.3rem' }} placeholder="Ej. Tacos El Güero" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <div className="lg-pay-title">Elige cómo pagar</div>
      <AnimatePresence>{error && (
        <motion.div className="lg-err" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
          <AlertCircle size={17} /><span>{error}</span>
        </motion.div>)}
      </AnimatePresence>
      <div className="lg-pay">
        <button className="lg-pay-opt" disabled={!!busy || !cardOk || !nameOk} onClick={() => start('tarjeta')}>
          <span className="lg-pay-ico">{busy === 'tarjeta' ? <Loader2 size={20} className="lg-spin" /> : <CreditCard size={20} />}</span>
          <b>Tarjeta</b><small>Pago seguro con Mercado Pago. Se confirma al instante.</small><ExternalLink size={14} className="lg-pay-go" />
        </button>
        <button className="lg-pay-opt wa" disabled={!!busy || !nameOk} onClick={() => start('whatsapp')}>
          <span className="lg-pay-ico">{busy === 'whatsapp' ? <Loader2 size={20} className="lg-spin" /> : <Landmark size={20} />}</span>
          <b>Transferencia</b><small>Te abrimos WhatsApp con tu negocio y plan para recibir los datos.</small><MessageCircle size={14} className="lg-pay-go" />
        </button>
      </div>
      {!nameOk && <p className="lg-hint">Escribe el nombre de tu negocio para continuar.</p>}
      {nameOk && !cardOk && <p className="lg-hint">{chosen.price === 0 ? 'La demo es gratuita: pídela por WhatsApp (opción Transferencia).' : 'El pago con tarjeta no está disponible por ahora; usa transferencia.'}</p>}
      <p className="lg-hint">Al pagar recibes tu licencia aquí mismo y el sistema se activa solo.</p>
    </div>
  );
};
