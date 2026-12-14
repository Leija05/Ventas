import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import {
  Store, ArrowRight, Moon, Sun, Flame, CakeSlice, Coffee, Check, Plus, Minus, ShieldCheck, Zap, BarChart3,
  QrCode, Boxes, WalletCards, Smartphone, ChevronDown, Sparkles, Receipt, Users, FileText,
} from 'lucide-react';
import { FALLBACK_PLANS, PlanInfo, fetchPlans, priceLabel } from './purchase';
import './landing.css';

interface Props { name: string; logo?: string; onActivate: (plan?: string) => void }

const money = (n: number) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

/** Revela el contenido al entrar en pantalla. */
const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string }> = ({ children, delay = 0, className }) => {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: '-60px' });
  const reduce = useReducedMotion();
  return (
    <motion.div ref={ref} className={className} initial={reduce ? false : { opacity: 0, y: 28 }}
      animate={seen ? { opacity: 1, y: 0 } : undefined} transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
};

/** Número que cuenta hasta su valor. */
const Counter: React.FC<{ to: number; prefix?: string; suffix?: string }> = ({ to, prefix = '', suffix = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!seen) return;
    const t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 1400); setV(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [seen, to]);
  return <span ref={ref}>{prefix}{v.toLocaleString('es-MX')}{suffix}</span>;
};

const PRODUCTS = [
  { n: 'Orden Tacos x3', p: 75, c: 26 }, { n: 'Burrito Especial', p: 95, c: 34 }, { n: 'Agua Fresca 1L', p: 40, c: 11 },
];

const NICHES = [
  { id: 'rapida', icon: Flame, tab: 'Comida rápida y puestos', title: 'Cobra en 2 toques y controla la caja de cada turno.',
    points: ['Mostrador táctil multi-producto con cambio al instante', 'Corte de caja por turno, sin hojas ni calculadora', 'Tickets en PDF con tu nombre y tu logo'] },
  { id: 'reposteria', icon: CakeSlice, tab: 'Repostería y pedidos', title: 'Recibe pedidos por QR y produce por lotes sin perder el hilo.',
    points: ['Menú QR: tus clientes piden por WhatsApp', 'Producción por lotes con costo real de insumos', 'Pedidos por entregar siempre a la vista'] },
  { id: 'cafe', icon: Coffee, tab: 'Cafetería y barra', title: 'Rota rápido en hora pico y cuida cada gramo de insumo.',
    points: ['Productos con insumos: el inventario baja solo al vender', 'Alertas de existencias bajas', 'Reporte de lo que más vendes por hora y por día'] },
];

const BENEFITS = [
  { icon: Zap, t: 'Venta en segundos', d: 'Interfaz táctil pensada para atender fila sin equivocarte.' },
  { icon: Boxes, t: 'Inventario automático', d: 'Cada venta descuenta insumos. Sabes qué comprar antes de que se acabe.' },
  { icon: BarChart3, t: 'Utilidad real', d: 'Precio menos costo por producto: ves tu ganancia limpia, no solo ventas.' },
  { icon: QrCode, t: 'Pedidos por QR', d: 'Menú digital y pedido directo a tu WhatsApp, sin comisiones por pedido.' },
  { icon: WalletCards, t: 'Caja y gastos', d: 'Registra gastos y cierra el día con cuentas claras.' },
  { icon: Smartphone, t: 'Web y celular', d: 'Misma información en tu computadora y en tu teléfono.' },
];

const PLANS = [
  { id: 'demo', name: 'Demo', len: '7 días', d: 'Pruébalo con tus propios productos.', feats: ['Todas las funciones', 'Ideal para decidir'], hot: false },
  { id: 'tri', name: 'Trimestral', len: '3 meses', d: 'Para arrancar sin compromiso largo.', feats: ['Todas las funciones', 'Actualizaciones incluidas'], hot: false },
  { id: 'sem', name: 'Semestral', len: '6 meses', d: 'El punto medio para negocios en marcha.', feats: ['Todas las funciones', 'Actualizaciones incluidas'], hot: false },
  { id: 'anual', name: 'Anual', len: '12 meses', d: 'La opción más elegida por puestos fijos.', feats: ['Todas las funciones', 'Actualizaciones incluidas', 'Renovación sencilla'], hot: true },
  { id: 'perm', name: 'Permanente', len: 'Para siempre', d: 'Paga una vez y úsalo siempre.', feats: ['Todas las funciones', 'Sin renovaciones'], hot: false },
];

const PLAN_KEY: Record<string, string> = { demo: 'demo', tri: 'trimestral', sem: 'semestral', anual: 'anual', perm: 'permanente' };

const FAQ = [
  ['¿Cómo compro mi licencia?', 'Elige tu plan y paga con tarjeta (Mercado Pago) o pídela por WhatsApp. Tu proveedor genera la licencia y llega sola a esta pantalla: el sistema se activa sin que pegues nada. Si prefieres, también puedes pegar un token manualmente.'],
  ['¿Funciona para cualquier tipo de negocio?', 'Sí. Puestos de comida, repostería, cafeterías y más. Configuras tu nombre, logo, productos e insumos, y el sistema se adapta.'],
  ['¿La licencia sirve en otro equipo?', 'No. Cada licencia queda ligada a tu código de instalación, por eso no se puede copiar a otro sistema.'],
  ['¿Qué pasa cuando vence?', 'El sistema te avisa y se bloquea hasta que renueves con un nuevo token. Tus datos no se borran.'],
  ['¿Puedo probarlo antes?', 'Sí, existe el plan Demo de 7 días para que lo pruebes con tu propio menú.'],
];

export const Landing: React.FC<Props> = ({ name, logo, onActivate }) => {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('lp-theme') === 'dark'; } catch { return false; } });
  const [qty, setQty] = useState([2, 0, 1]);
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<number | null>(0);
  const [ventas, setVentas] = useState(60);
  const [ticket, setTicket] = useState(85);
  const [costo, setCosto] = useState(35);
  const [scrolled, setScrolled] = useState(false);
  const [prices, setPrices] = useState<PlanInfo[]>(FALLBACK_PLANS);
  useEffect(() => { fetchPlans().then((r) => setPrices(r.plans)).catch(() => undefined); }, []);

  useEffect(() => { try { localStorage.setItem('lp-theme', dark ? 'dark' : 'light'); } catch { /* sin storage */ } }, [dark]);
  useEffect(() => { const f = () => setScrolled(window.scrollY > 12); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);

  const total = PRODUCTS.reduce((s, p, i) => s + p.p * qty[i], 0);
  const cost = PRODUCTS.reduce((s, p, i) => s + p.c * qty[i], 0);
  const margin = total ? Math.round(((total - cost) / total) * 100) : 0;
  const setQ = (i: number, d: number) => setQty((q) => q.map((v, j) => (j === i ? Math.max(0, v + d) : v)));

  const mensual = ventas * ticket * 30;
  const utilidad = Math.round(mensual * (1 - costo / 100));
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  const N = NICHES[tab];

  return (
    <div className={`lp ${dark ? 'dark' : ''}`}>
      <motion.div className="lp-progress" style={{ scaleX: bar }} />
      <header className={`lp-nav ${scrolled ? 'on' : ''}`}>
        <div className="lp-wrap lp-nav-in">
          <button className="lp-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <span className="lp-logo">{logo ? <img src={logo} alt="" /> : <Store size={20} color="#fff" />}</span>{name}
          </button>
          <nav className="lp-links">
            {[['enfoque', 'Enfoque'], ['beneficios', 'Beneficios'], ['ahorro', 'Ahorro'], ['planes', 'Planes'], ['faq', 'Preguntas']].map(([id, l]) => (
              <button key={id} onClick={() => go(id)}>{l}</button>
            ))}
          </nav>
          <div className="lp-nav-r">
            <button className="lp-round" onClick={() => setDark(!dark)} aria-label="Cambiar tema">{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
            <button className="lp-cta" onClick={() => onActivate()}>Activar licencia <ArrowRight size={16} /></button>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="lp-hero">
        <div className="lp-aurora"><i /><i /><i /></div>
        <div className="lp-wrap lp-hero-in">
          <div>
            <Reveal><span className="lp-badge"><Sparkles size={14} /> Punto de venta para negocios de comida</span></Reveal>
            <Reveal delay={0.08}><h1>Vende más rápido.<br /><span className="lp-grad">Gana con claridad.</span></h1></Reveal>
            <Reveal delay={0.16}><p className="lp-lead">Cobro, inventario, pedidos por QR y utilidad real en un solo sistema. Pensado para puestos, cafeterías y reposterías, con tu nombre y tu logo.</p></Reveal>
            <Reveal delay={0.24}>
              <div className="lp-actions">
                <button className="lp-cta big" onClick={() => onActivate()}>Activar licencia <ArrowRight size={18} /></button>
                <button className="lp-ghost" onClick={() => go('planes')}>Ver planes</button>
              </div>
              <ul className="lp-trust"><li><Check size={14} /> Sin instalar nada raro</li><li><Check size={14} /> Tus datos son tuyos</li><li><Check size={14} /> Soporte de tu proveedor</li></ul>
            </Reveal>
          </div>

          <Reveal delay={0.2} className="lp-mock-wrap">
            <motion.div className="lp-mock" animate={reduce ? undefined : { y: [0, -8, 0] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}>
              <div className="lp-mock-bar"><span /><span /><span /><b>Mostrador · pruébalo</b></div>
              <div className="lp-prods">
                {PRODUCTS.map((p, i) => (
                  <div key={p.n} className={`lp-prod ${qty[i] ? 'sel' : ''}`}>
                    <b>{p.n}</b><small>{money(p.p)} · costo {money(p.c)}</small>
                    <div className="lp-qty">
                      <button onClick={() => setQ(i, -1)} aria-label="Quitar"><Minus size={14} /></button>
                      <motion.span key={qty[i]} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{qty[i]}</motion.span>
                      <button onClick={() => setQ(i, 1)} aria-label="Agregar"><Plus size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="lp-sum">
                <div><small>Total ticket</small><motion.b key={total} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{money(total)}</motion.b></div>
                <div><small>Fondo insumos</small><b className="warn">{money(cost)}</b></div>
                <div><small>Ganancia limpia</small><motion.b className="good" key={total - cost} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>+{money(total - cost)}</motion.b></div>
              </div>
              <div className="lp-mock-foot"><ShieldCheck size={15} /> Descuento automático de inventario y corte de caja <em>Margen {margin}%</em></div>
            </motion.div>
          </Reveal>
        </div>
        <div className="lp-wrap lp-stats">
          {([[3, '', '', 'pasos para vender'], [100, '', '%', 'de tu marca'], [5, '', '', 'planes de licencia'], [0, '$', '', 'comisión por pedido']] as [number, string, string, string][]).map(([n, pre, suf, label], i) => (
            <Reveal key={label} delay={i * 0.08}><div className="lp-stat"><b><Counter to={n} prefix={pre} suffix={suf} /></b><span>{label}</span></div></Reveal>
          ))}
        </div>
      </section>

      {/* ENFOQUE */}
      <section id="enfoque" className="lp-sec">
        <div className="lp-wrap">
          <Reveal><h2>Un sistema que se adapta a la forma en que vendes</h2><p className="lp-sub">Elige tu enfoque y ve cómo trabaja el sistema para tu tipo de negocio.</p></Reveal>
          <Reveal delay={0.1}>
            <div className="lp-tabs" role="tablist">
              {NICHES.map((n, i) => (
                <button key={n.id} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
                  <n.icon size={16} /> {n.tab}{tab === i && <motion.i layoutId="tabline" className="lp-tabline" />}
                </button>
              ))}
            </div>
          </Reveal>
          <div className="lp-panel">
            <AnimatePresence mode="wait">
              <motion.div key={N.id} className="lp-panel-in" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
                <h3>{N.title}</h3>
                <ul>{N.points.map((p, i) => (
                  <motion.li key={p} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i + 0.1 }}><Check size={16} />{p}</motion.li>
                ))}</ul>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* BENEFICIOS */}
      <section id="beneficios" className="lp-sec alt">
        <div className="lp-wrap">
          <Reveal><h2>Todo lo que necesitas, nada que estorbe</h2><p className="lp-sub">Herramientas simples para el ritmo real de un negocio de comida.</p></Reveal>
          <div className="lp-grid3">
            {BENEFITS.map((b, i) => (
              <Reveal key={b.t} delay={(i % 3) * 0.08}>
                <div className="lp-card"><span className="lp-ico"><b.icon size={22} /></span><h4>{b.t}</h4><p>{b.d}</p></div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* AHORRO */}
      <section id="ahorro" className="lp-sec">
        <div className="lp-wrap lp-calc">
          <Reveal>
            <h2>Calcula tu utilidad mensual</h2>
            <p className="lp-sub">Mueve los controles con tus números. Es una estimación simple: ventas menos costo de insumos.</p>
            {([['Ventas por día', ventas, setVentas, 10, 400, ' ventas'], ['Ticket promedio', ticket, setTicket, 20, 400, ''], ['Costo de insumos', costo, setCosto, 10, 80, '%']] as const).map(([l, v, set, mn, mx, u]) => (
              <label key={l} className="lp-range"><span>{l}<b>{l === 'Ticket promedio' ? money(v) : `${v}${u}`}</b></span>
                <input type="range" min={mn} max={mx} value={v} onChange={(e) => (set as (n: number) => void)(+e.target.value)} /></label>
            ))}
          </Reveal>
          <Reveal delay={0.1}>
            <div className="lp-result">
              <small>Ventas al mes</small><motion.b key={mensual} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}>{money(mensual)}</motion.b>
              <hr />
              <small>Utilidad estimada</small><motion.strong key={utilidad} initial={{ scale: 1.06 }} animate={{ scale: 1 }}>{money(utilidad)}</motion.strong>
              <div className="lp-meter"><motion.i animate={{ width: `${100 - costo}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} /></div>
              <small>Margen {100 - costo}% · con costos claros decides mejor tus precios</small>
            </div>
          </Reveal>
        </div>
      </section>

      {/* PLANES */}
      <section id="planes" className="lp-sec alt">
        <div className="lp-wrap">
          <Reveal><h2>Elige la licencia que va contigo</h2><p className="lp-sub">Todas incluyen todas las funciones; solo cambia la duración. Paga con tarjeta o pide la tuya por WhatsApp y recibe tu licencia en la misma pantalla.</p></Reveal>
          <div className="lp-plans">
            {PLANS.map((p, i) => (
              <Reveal key={p.id} delay={i * 0.07}>
                <motion.div className={`lp-plan ${p.hot ? 'hot' : ''}`} whileHover={reduce ? undefined : { y: -8 }}>
                  {p.hot && <span className="lp-pop">Más elegido</span>}
                  <h4>{p.name}</h4><div className="lp-price">{priceLabel(prices.find((x) => x.id === PLAN_KEY[p.id]) ?? FALLBACK_PLANS[0])}</div><div className="lp-len">{p.len}</div><p>{p.d}</p>
                  <ul>{p.feats.map((f) => <li key={f}><Check size={14} />{f}</li>)}</ul>
                  <button className={p.hot ? 'lp-cta' : 'lp-ghost'} onClick={() => onActivate(PLAN_KEY[p.id])}>{p.id === 'demo' ? 'Pedir demo' : 'Comprar'}</button>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="lp-sec">
        <div className="lp-wrap lp-faq">
          <Reveal><h2>Preguntas frecuentes</h2></Reveal>
          {FAQ.map(([q, a], i) => (
            <Reveal key={q} delay={i * 0.05}>
              <div className={`lp-q ${open === i ? 'on' : ''}`}>
                <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{q}<ChevronDown size={18} /></button>
                <AnimatePresence initial={false}>
                  {open === i && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>{a}</motion.p>}
                </AnimatePresence>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CTA final */}
      <section className="lp-sec">
        <div className="lp-wrap">
          <Reveal>
            <div className="lp-final">
              <div className="lp-aurora small"><i /><i /></div>
              <h2>Listo para vender con orden</h2>
              <p>Activa tu licencia y empieza hoy con tu propio menú.</p>
              <button className="lp-cta big light" onClick={() => onActivate()}>Activar licencia <ArrowRight size={18} /></button>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="lp-foot"><div className="lp-wrap"><span><Receipt size={14} /> {name}</span><span><Users size={14} /> Punto de venta para negocios de comida</span><span><FileText size={14} /> Licencia firmada digitalmente</span></div></footer>
    </div>
  );
};
