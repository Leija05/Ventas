import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  BarChart3,
  Calculator,
  Check,
  ChefHat,
  Coffee,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Flame,
  KeyRound,
  Layers,
  Lock,
  MessageSquare,
  Minus,
  Moon,
  PackageCheck,
  Plus,
  QrCode,
  Receipt,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useScroll } from 'framer-motion';
import { APP_CONFIG } from '../config/appConfig';
import { useBusiness } from '../context/BusinessContext';
import '../styles/sales-landing.css';

interface SalesLandingPageProps {
  onEnterApp: () => void;
  isLicensed: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

interface SimProduct {
  id: number;
  name: string;
  price: number;
  cost: number;
}

interface PlanItem {
  key: string;
  name: string;
  price: number;
  duration: string;
  tagline: string;
  featured: boolean;
  cta: string;
  features: string[];
}

interface SellerInfo {
  seller_name: string;
  seller_whatsapp: string;
  bank_name: string;
  bank_clabe: string;
  bank_holder: string;
  stripe_url: string;
  mercadopago_url: string;
  current_install_code: string;
}

interface CreatedLicenseOrder {
  folio: string;
  plan_name: string;
  price: number;
  duration: string;
  business_name: string;
  install_code: string;
  payment_method: string;
  whatsapp_message: string;
  whatsapp_url: string;
  payment_url?: string;
}

const SIM_PRODUCTS: SimProduct[] = [
  { id: 1, name: 'Orden Tacos x3', price: 75, cost: 26 },
  { id: 2, name: 'Burrito Especial', price: 95, cost: 34 },
  { id: 3, name: 'Agua Fresca 1L', price: 40, cost: 11 },
];

const NICHE_MODES = [
  {
    id: 'fast_food',
    label: 'Comida Rápida & Puestos',
    icon: Flame,
    headline: 'Cobra en 2 toques y controla la caja de cada turno.',
    summary:
      'Diseñado para taquerías, burritos, tortas, hamburguesas y food trucks. Ticket multi-producto, cálculo automático de cambio, corte Z en PDF y pedidos por QR sin comisiones.',
    highlights: [
      'Mostrador táctil multi-producto con cálculo de cambio al instante',
      'Corte de caja por turno con arqueo, retiros y reporte PDF',
      'PIN rápido de 4 dígitos para que tus cajeros entren sin ver utilidades del dueño',
      'Comandas ordenadas en cocina sin perder mensajes en WhatsApp',
    ],
  },
  {
    id: 'bakery_orders',
    label: 'Repostería & Pedidos',
    icon: ChefHat,
    headline: 'Calcula lotes, merma y entregas futuras sin desperdicio.',
    summary:
      'Ideal para pastelerías, galletas, meal-prep y comida por encargo. Consolida todos tus pedidos de la semana en una sola lista de compras e insumos necesarios.',
    highlights: [
      'Escalador de lotes (Batch Scaler) con ajuste automático por merma técnica',
      'Hoja consolidada de producción por fecha de entrega',
      'Control de anticipos, saldos pendientes y recordatorios de entrega',
      'Detección de cuello de botella: cuántas piezas puedes producir con tu stock hoy',
    ],
  },
  {
    id: 'cafe',
    label: 'Cafetería & Barra',
    icon: Coffee,
    headline: 'Promociones automáticas, vitrina viva y menú digital en mesa.',
    summary:
      'Pensado para cafeterías, barras de postres y snacks. Aplica combos (3x, 2x1, % OFF) en mostrador y en tu menú QR web con descuento automático de insumos.',
    highlights: [
      'Stock vivo en vitrina con reposición por lote preparado',
      'Motor de promociones automáticas en mostrador y menú web QR',
      'Tickets digitales con enlace seguro de 30 días y envío directo por WhatsApp',
      'Costo promedio ponderado (CPP) cada vez que compras materia prima',
    ],
  },
];

const PLANS: PlanItem[] = [
  {
    key: 'demo',
    name: 'Demo',
    price: 0,
    duration: '7 días',
    tagline: 'Prueba el sistema completo con tu catálogo real antes de pagar.',
    featured: false,
    cta: 'Solicitar Demo',
    features: [
      'POS mostrador + corte de caja',
      'Recetario con costo y margen',
      'Menú web QR y pedidos WhatsApp',
      'App móvil Android + versión Web',
    ],
  },
  {
    key: 'trimestral',
    name: 'Trimestral',
    price: 899,
    duration: '3 meses',
    tagline: 'Ideal para arrancar tu puesto o validar una nueva sucursal.',
    featured: false,
    cta: 'Adquirir Trimestral',
    features: [
      'Todo lo incluido en el sistema',
      'Escáner IA de tickets de compra',
      'Roles Dueño, Cajero y Cocina',
      'Soporte de puesta en marcha',
    ],
  },
  {
    key: 'anual',
    name: 'Anual',
    price: 2799,
    duration: '12 meses',
    tagline: 'La opción más rentable: ahorra 22% frente al pago trimestral.',
    featured: true,
    cta: 'Adquirir Plan Anual',
    features: [
      'Todo el ecosistema Web + Móvil',
      'Actualizaciones continuas incluidas',
      'Tickets PDF con marca y logo propio',
      'Prioridad en soporte técnico',
    ],
  },
  {
    key: 'permanente',
    name: 'Permanente',
    price: 5499,
    duration: 'Pago único',
    tagline: 'Licencia perpetua ligada a tu instalación sin rentas futuras.',
    featured: false,
    cta: 'Adquirir Permanente',
    features: [
      'Sin vencimiento ni mensualidades',
      'Control total de tus datos y backups',
      'Personalización de marca y moneda',
      'Activación criptográfica Ed25519',
    ],
  },
];

const COMPARISON_ROWS = [
  {
    topic: 'Control de ganancias',
    before: 'Mezclas ventas con el dinero de compras y no sabes cuánto ganaste limpio.',
    after: 'Separa ventas, Fondo de Reinversión de insumos, gastos fijos y ganancia neta.',
  },
  {
    topic: 'Pedidos en línea',
    before: 'Pagas 25% a 35% de comisión a apps o pierdes pedidos entre chats sueltos.',
    after: 'Menú QR propio (/pedir) con cálculo de promos, folio único y 0% comisiones.',
  },
  {
    topic: 'Corte de caja',
    before: 'Cuentas billetes en libreta al cerrar y no cuadran retiros ni transferencias.',
    after: 'Apertura con fondo, retiros registrados, arqueo exacto y PDF de corte por turno.',
  },
  {
    topic: 'Inventario e insumos',
    before: 'Te quedas sin materia prima a media jornada o calculas costos al tanteo.',
    after: 'Costo promedio ponderado, alertas de punto de reorden y cuello de botella en vivo.',
  },
  {
    topic: 'Gastos y tickets',
    before: 'Acomodas tickets de papel en bolsas y nunca los pasas a cuentas.',
    after: 'Escaneas el ticket con cámara e IA y se registra el comercio, total e insumos.',
  },
  {
    topic: 'Seguridad del equipo',
    before: 'Todos ven tus márgenes o cualquiera puede borrar ventas registradas.',
    after: 'Roles Dueño, Cajero y Cocina con PIN rápido y bitácora de auditoría.',
  },
];

const FAQS = [
  {
    q: '¿Cómo funciona la compra y generación de mi token de activación?',
    a: 'Eliges tu plan aquí, llenas el formulario con tu código de instalación y método de pago (SPEI, Tarjeta o Demo). Se genera un resumen listo para enviar a nuestro WhatsApp y recibir tu token firmado (MP1.…) en minutos.',
  },
  {
    q: '¿Mis clientes tienen que descargar alguna app para hacer pedidos?',
    a: 'No. Tus clientes solo escanean tu código QR o abren tu enlace web desde el navegador de su celular, arman su pedido con promociones en vivo y confirman por WhatsApp.',
  },
  {
    q: '¿Funciona en computadora y también en celular Android?',
    a: 'Sí. Incluye la aplicación web responsiva para caja o escritorio y la aplicación móvil nativa para Android conectadas en tiempo real al mismo servidor.',
  },
  {
    q: '¿Puedo personalizarlo con el nombre, logo, moneda y WhatsApp de mi negocio?',
    a: 'Sí. Desde el asistente inicial o en Configuración cambias tu nombre comercial, lema, logo, prefijo de folios, código de país para WhatsApp y moneda, reflejándose en tickets PDF y menú QR.',
  },
  {
    q: '¿Qué pasa si tengo cajeros o personal de cocina?',
    a: 'Puedes crear cuentas con rol de Cajero (cobra, abre/cierra caja y atiende pedidos sin ver utilidades netas ni borrar historial) y rol de Cocina (ve pedidos por preparar y cambia estados).',
  },
];

export const SalesLandingPage: React.FC<SalesLandingPageProps> = ({
  onEnterApp,
  isLicensed,
  theme,
  onToggleTheme,
}) => {
  const { activate, license } = useBusiness();
  const [simTab, setSimTab] = useState<'pos' | 'qr'>('pos');
  const [simCart, setSimCart] = useState<Record<number, number>>({ 1: 2, 3: 1 });
  const [activeMode, setActiveMode] = useState<string>('fast_food');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // ROI Calculator
  const [dailyOrders, setDailyOrders] = useState<number>(12);
  const [avgTicket, setAvgTicket] = useState<number>(150);

  // Seller Info & Checkout Modal
  const [sellerInfo, setSellerInfo] = useState<SellerInfo | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PlanItem | null>(null);
  const [checkoutForm, setCheckoutForm] = useState({
    business_name: '',
    contact_name: '',
    contact_phone: '',
    install_code: '',
    payment_method: 'Transferencia SPEI',
    notes: '',
  });
  const [createdOrder, setCreatedOrder] = useState<CreatedLicenseOrder | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [activatingToken, setActivatingToken] = useState(false);
  const [activationMsg, setActivationMsg] = useState('');

  useEffect(() => {
    fetch(`${APP_CONFIG.API_BASE_URL}/public/seller-info`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setSellerInfo(data);
          if (data.current_install_code) {
            setCheckoutForm((prev) => ({ ...prev, install_code: prev.install_code || data.current_install_code }));
          }
        }
      })
      .catch(() => {});
  }, []);

  const updateSimQty = (id: number, delta: number) => {
    setSimCart((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta),
    }));
  };

  const simTotals = SIM_PRODUCTS.reduce(
    (acc, p) => {
      const qty = simCart[p.id] || 0;
      acc.units += qty;
      acc.revenue += qty * p.price;
      acc.reinvest += qty * p.cost;
      return acc;
    },
    { units: 0, revenue: 0, reinvest: 0 }
  );
  const simProfit = simTotals.revenue - simTotals.reinvest;
  const currentMode = NICHE_MODES.find((m) => m.id === activeMode) || NICHE_MODES[0];

  const monthlyAppCommission = Math.round(dailyOrders * avgTicket * 30 * 0.28);
  const yearlySavings = monthlyAppCommission * 12;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const openCheckout = (plan: PlanItem) => {
    setSelectedPlan(plan);
    setCreatedOrder(null);
    setCheckoutError('');
    setActivationMsg('');
    setCheckoutForm((prev) => ({
      ...prev,
      install_code: prev.install_code || license?.install_code || sellerInfo?.current_install_code || '',
      payment_method: plan.key === 'demo' ? 'Prueba Gratis 7 Días' : 'Transferencia SPEI',
    }));
  };

  const submitLicenseOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setCheckoutBusy(true);
    setCheckoutError('');

    const fallbackCode = checkoutForm.install_code.trim().toUpperCase() || license?.install_code || 'PENDIENTE';
    const buildClientFallback = (): CreatedLicenseOrder => {
      const folio = `#LIC-${Math.floor(1000 + Math.random() * 9000)}`;
      const msg = [
        `SOLICITUD DE LICENCIA MIPUESTO (${folio})`,
        `Plan: ${selectedPlan.name} (${selectedPlan.duration}) - $${selectedPlan.price} MXN`,
        `Negocio: ${checkoutForm.business_name.trim()}`,
        `Contacto: ${checkoutForm.contact_name.trim()} (${checkoutForm.contact_phone.trim()})`,
        `Metodo de pago: ${checkoutForm.payment_method}`,
        `Codigo de instalacion: ${fallbackCode}`,
        checkoutForm.notes.trim() ? `Notas: ${checkoutForm.notes.trim()}` : '',
        'Envio este resumen para activar mi licencia.',
      ]
        .filter(Boolean)
        .join('\n');
      const waRaw = (sellerInfo?.seller_whatsapp || '').replace(/\D/g, '');
      const waUrl = waRaw
        ? `https://wa.me/${waRaw.length === 10 ? `52${waRaw}` : waRaw}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      return {
        folio,
        plan_name: selectedPlan.name,
        price: selectedPlan.price,
        duration: selectedPlan.duration,
        business_name: checkoutForm.business_name.trim(),
        install_code: fallbackCode,
        payment_method: checkoutForm.payment_method,
        whatsapp_message: msg,
        whatsapp_url: waUrl,
        payment_url:
          checkoutForm.payment_method.includes('Tarjeta')
            ? sellerInfo?.mercadopago_url || sellerInfo?.stripe_url || ''
            : '',
      };
    };

    try {
      const res = await fetch(`${APP_CONFIG.API_BASE_URL}/public/license-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: selectedPlan.key,
          business_name: checkoutForm.business_name.trim(),
          contact_name: checkoutForm.contact_name.trim(),
          contact_phone: checkoutForm.contact_phone.trim(),
          install_code: fallbackCode,
          payment_method: checkoutForm.payment_method,
          notes: checkoutForm.notes.trim(),
        }),
      });
      if (res.ok) {
        setCreatedOrder(await res.json());
      } else {
        setCreatedOrder(buildClientFallback());
      }
    } catch {
      setCreatedOrder(buildClientFallback());
    } finally {
      setCheckoutBusy(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      /* sin portapapeles */
    }
  };

  const handleDirectActivate = async () => {
    if (!tokenInput.trim()) return;
    setActivatingToken(true);
    setActivationMsg('');
    try {
      await activate(tokenInput.trim());
      setActivationMsg('Licencia activada correctamente. Ya puedes entrar al sistema.');
    } catch (err: any) {
      setActivationMsg(err?.message || 'No se pudo validar el token.');
    } finally {
      setActivatingToken(false);
    }
  };

  const primaryEntryLabel = isLicensed ? 'Ir al Sistema' : 'Activar Licencia';

  return (
    <div className="sales-root">
      {/* Top Single-Line Navbar */}
      <header className="sales-nav-wrap">
        <nav className="sales-nav">
          <div className="sales-brand">
            <span className="sales-brand-mark">
              <Store size={18} strokeWidth={2} />
            </span>
            <span>MiPuesto POS</span>
          </div>

          <div className="sales-nav-links">
            <button type="button" className="sales-nav-link" onClick={() => scrollToSection('enfoque')}>
              Enfoque
            </button>
            <button type="button" className="sales-nav-link" onClick={() => scrollToSection('beneficios')}>
              Beneficios
            </button>
            <button type="button" className="sales-nav-link" onClick={() => scrollToSection('ahorro')}>
              Ahorro
            </button>
            <button type="button" className="sales-nav-link" onClick={() => scrollToSection('planes')}>
              Planes
            </button>
            <button type="button" className="sales-nav-link" onClick={() => scrollToSection('faq')}>
              Preguntas
            </button>
          </div>

          <div className="sales-nav-actions">
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label="Cambiar tema"
            >
              {theme === 'dark' ? <Sun size={17} color="#FDE047" /> : <Moon size={17} />}
            </button>
            <button type="button" className="sales-btn-primary" onClick={onEnterApp} style={{ padding: '0.52rem 1rem', fontSize: '0.84rem' }}>
              {primaryEntryLabel}
              <ArrowRight size={15} />
            </button>
          </div>
        </nav>
      </header>

      <main className="sales-container">
        {/* 1. Split Hero with Live Interactive POS & QR Simulator */}
        <section className="sales-hero">
          <motion.div
            initial="enter"
            animate="enter"
            className="sales-hero-content"
            style={{
              opacity: 0,
              transition: {
                type: "spring",
                stiffness: 100,
                damping: 30,
              },
            }}
          >
            <div>
              <div className="sales-eyebrow">
                <Layers size={13} /> POS + Costeo + Pedidos WhatsApp
              </div>
              <h1 className="sales-h1">
                Cobra rápido, costea recetas y vende sin comisiones.
              </h1>
              <p className="sales-hero-sub">
                Controla ventas de mostrador, corte de caja, inventario de insumos y pedidos por código QR desde web y celular.
              </p>
              <div className="sales-cta-row">
                <button type="button" className="sales-btn-primary" onClick={() => scrollToSection('planes')}>
                  Elegir Plan y Activar
                  <ArrowRight size={16} />
                </button>
                <button type="button" className="sales-btn-secondary" onClick={onEnterApp}>
                  {primaryEntryLabel}
                </button>
              </div>
            </div>
          </motion.div>

          {/* Interactive Dual UI Preview */}
          <div className="sales-sim-card" aria-label="Simulador interactivo del sistema">
            <div className="sales-sim-chrome">
              <div className="sales-sim-dots">
                <span />
                <span />
                <span />
              </div>
              <div className="sales-sim-tabs">
                <button type="button" className={`sales-sim-tab ${simTab === 'pos' ? 'active' : ''}`} onClick={() => setSimTab('pos')}>
                  POS & Utilidad
                </button>
                <button type="button" className={`sales-sim-tab ${simTab === 'qr' ? 'active' : ''}`} onClick={() => setSimTab('qr')}>
                  Pedido QR WhatsApp
                </button>
              </div>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--sl-accent)' }}>
                {simTotals.units} pzas
              </span>
            </div>

            {simTab === 'pos' ? (
              <div className="sales-sim-body">
                <div className="sales-sim-items">
                  {SIM_PRODUCTS.map((item) => {
                    const qty = simCart[item.id] || 0;
                    return (
                      <div key={item.id} className={`sales-sim-item ${qty > 0 ? 'selected' : ''}`}>
                        <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-main)' }}>{item.name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 8 }}>
                          ${item.price.toFixed(2)} · Costo ${item.cost}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <button
                            type="button"
                            onClick={() => updateSimQty(item.id, -1)}
                            aria-label={`Quitar ${item.name}`}
                            style={{ width: 26, height: 26, borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--bg-card)', color: 'var(--text-main)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Minus size={13} />
                          </button>
                          <strong style={{ fontSize: '0.88rem' }}>{qty}</strong>
                          <button
                            type="button"
                            onClick={() => updateSimQty(item.id, 1)}
                            aria-label={`Agregar ${item.name}`}
                            style={{ width: 26, height: 26, borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--bg-card)', color: 'var(--text-main)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="sales-sim-metrics">
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                      Total Ticket
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)' }}>
                      ${simTotals.revenue.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                      Fondo Insumos
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#D97706' }}>
                      ${simTotals.reinvest.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                      Ganancia Limpia
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                      +${simProfit.toFixed(2)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', paddingTop: 2 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={15} color="#059669" /> Descuento automático de inventario y corte de caja
                  </span>
                  <span style={{ fontWeight: 700, color: 'var(--sl-accent)' }}>
                    Margen {simTotals.revenue > 0 ? Math.round((simProfit / simTotals.revenue) * 100) : 0}%
                  </span>
                </div>
              </div>
            ) : (
              <div className="sales-sim-body">
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  Así llega el pedido cuando tu cliente escanea el QR (/pedir):
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: '0.9rem',
                    borderRadius: 10,
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: '0.75rem',
                    lineHeight: 1.5,
                    color: 'var(--text-main)',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {[
                    'MI PUESTO - PEDIDO EN LINEA',
                    'Folio: #MP-4821',
                    '',
                    ...SIM_PRODUCTS.filter((p) => (simCart[p.id] || 0) > 0).map(
                      (p) => `- ${simCart[p.id]}x ${p.name} ($${p.price.toFixed(2)} c/u)`
                    ),
                    '',
                    `Total contra entrega: $${simTotals.revenue.toFixed(2)} MXN`,
                    'Comision pagada a apps: $0.00',
                  ].join('\n')}
                </pre>
              </div>
            )}
          </div>
        </section>

        {/* 2. Adaptable Focus by Business Mode */}
        <section id="enfoque" className="sales-section">
          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            viewport={{ once: true, amount: 0.2 }}
            style={{ opacity: 0 }}
          >
            <div className="sales-section-head">
              <h2 className="sales-h2">Un sistema que se adapta a la forma en que vendes</h2>
              <p className="sales-lead">
                Configura tu enfoque operativo desde el inicio y trabaja solo con el flujo que acelera tu negocio.
              </p>
            </div>
          </motion.div>

          <div className="sales-mode-tabs">
            {NICHE_MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`sales-mode-tab ${activeMode === m.id ? 'active' : ''}`}
                  onClick={() => setActiveMode(m.id)}
                >
                  <Icon size={16} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="sales-mode-panel">
            <div>
              <h3 style={{ fontSize: '1.3rem', fontWeight: 800, margin: '0 0 0.65rem 0', color: 'var(--text-main)' }}>
                {currentMode.headline}
              </h3>
              <p style={{ fontSize: '0.94rem', lineHeight: 1.65, color: 'var(--text-muted)', margin: '0 0 1.25rem 0' }}>
                {currentMode.summary}
              </p>
              <button type="button" className="sales-btn-secondary" onClick={() => openCheckout(PLANS[0])}>
                Probar 7 días gratis
                <ArrowRight size={15} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: '0.7rem', alignContent: 'center' }}>
              {currentMode.highlights.map((h) => (
                <div
                  key={h}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.65rem',
                    padding: '0.7rem 0.9rem',
                    borderRadius: 10,
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    color: 'var(--text-main)',
                  }}
                >
                  <Check size={16} color="#2563EB" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{h}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Asymmetric Bento Grid of All Benefits */}
        <section id="beneficios" className="sales-section">
          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            viewport={{ once: true, amount: 0.2 }}
            style={{ opacity: 0, transition: { duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}}
          >
            <div className="sales-section-head">
              <h2 className="sales-h2">Todo lo que incluye para operar y escalar tu negocio</h2>
              <p className="sales-lead">
                Cada módulo trabaja conectado: cada venta protege tu capital de materia prima, actualiza tu caja y alimenta tus reportes.
              </p>
            </div>
          </motion.div>

          <div className="sales-bento">
            <article className="sales-bento-card span-2 accent-surface">
              <div>
                <div className="sales-icon-box" style={{ marginBottom: '0.9rem', background: '#2563EB', color: '#FFFFFF', borderColor: '#2563EB' }}>
                  <ShoppingBag size={20} />
                </div>
                <h3 className="sales-card-title">Punto de Venta Multi-Producto y Corte de Caja</h3>
                <p className="sales-card-text">
                  Agrega varios artículos al mismo ticket, aplica promociones, cobra en efectivo (con cálculo de cambio), tarjeta o transferencia, y realiza tu apertura y corte de turno con arqueo exacto y comprobante PDF.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Calculator size={14} color="#2563EB" /> Arqueo por turno</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><CreditCard size={14} color="#2563EB" /> Efectivo, Tarjeta y Transferencia</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><FileText size={14} color="#2563EB" /> Tickets PDF térmicos 80mm</span>
              </div>
            </article>

            <article className="sales-bento-card">
              <div>
                <div className="sales-icon-box" style={{ marginBottom: '0.9rem' }}>
                  <QrCode size={20} />
                </div>
                <h3 className="sales-card-title">Menú Digital QR y Pedidos a WhatsApp</h3>
                <p className="sales-card-text">
                  Tus clientes escanean el QR, arman su pedido con promociones vigentes y reciben un folio único listo para confirmar en tu WhatsApp sin pagar comisiones. Incluye lista negra anti-bromas.
                </p>
              </div>
            </article>

            <article className="sales-bento-card tinted">
              <div>
                <div className="sales-icon-box" style={{ marginBottom: '0.9rem' }}>
                  <Wallet size={20} />
                </div>
                <h3 className="sales-card-title">Fondo de Reinversión Protegido</h3>
                <p className="sales-card-text">
                  Calcula automáticamente cuánto dinero debes apartar para reponer ingredientes y empaques vs. cuánto es ganancia limpia después de gastos fijos.
                </p>
              </div>
            </article>

            <article className="sales-bento-card">
              <div>
                <div className="sales-icon-box" style={{ marginBottom: '0.9rem' }}>
                  <ScanLine size={20} />
                </div>
                <h3 className="sales-card-title">Escáner IA de Tickets de Compra</h3>
                <p className="sales-card-text">
                  Fotografía notas de supermercado o proveedores: el sistema detecta comercio, fecha, artículos, método de pago y categoría para registrar el gasto al instante.
                </p>
              </div>
            </article>

            <article className="sales-bento-card tinted">
              <div>
                <div className="sales-icon-box" style={{ marginBottom: '0.9rem' }}>
                  <PackageCheck size={20} />
                </div>
                <h3 className="sales-card-title">Almacén, Recetas y Capacidad</h3>
                <p className="sales-card-text">
                  Recetas por unidad o lote con porcentaje de merma, Costo Promedio Ponderado (CPP) al comprar stock, alertas de reorden y cálculo de cuello de botella.
                </p>
              </div>
            </article>

            <article className="sales-bento-card span-3">
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div className="sales-icon-box">
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="sales-card-title" style={{ marginBottom: 4 }}>
                    Control de Equipo (Dueño, Cajero, Cocina), Directorio de Clientes y App Web + Android
                  </h3>
                  <p className="sales-card-text">
                    Cada colaborador entra con su usuario o PIN de 4 dígitos, las operaciones sensibles quedan auditadas y puedes revisar tus gráficas desde cualquier navegador o celular Android.
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.9rem', flexShrink: 0, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  <Lock size={14} color="#2563EB" /> Roles + PIN
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  <Smartphone size={14} color="#2563EB" /> Web + Android
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                  <BarChart3 size={14} color="#2563EB" /> Analítica Real
                </span>
              </div>
            </article>
          </div>
        </section>

        {/* 4. ROI Calculator & Comparison */}
        <section id="ahorro" className="sales-section">
          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            viewport={{ once: true, amount: 0.2 }}
            style={{ opacity: 0, transition: { duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}}
          >
            <div className="sales-section-head">
              <h2 className="sales-h2">Calcula cuánto ahorras al recibir pedidos propios</h2>
              <p className="sales-lead">
                Mueve tus promedios diarios y estima cuánto dinero deja de irse en comisiones de plataformas externas.
              </p>
            </div>
          </motion.div>

          <div className="sales-roi-grid" style={{ marginBottom: '2rem' }}>
            <motion.div
              whileInView={{ opacity: 1, x: 0 }}
              style={{ opacity: 0, transition: { duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}}
            >
              <div style={{ display: 'grid', gap: '1rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                  Pedidos diarios propios por QR / WhatsApp: <strong>{dailyOrders}</strong>
                  <input
                    type="range"
                    min={2}
                    max={60}
                    value={dailyOrders}
                    onChange={(e) => setDailyOrders(Number(e.target.value))}
                    style={{ width: '100%', marginTop: 6, accentColor: '#2563EB' }}
                  />
                </label>
                <label style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                  Ticket promedio por pedido: <strong>${avgTicket} MXN</strong>
                  <input
                    type="range"
                    min={50}
                    max={500}
                    step={10}
                    value={avgTicket}
                    onChange={(e) => setAvgTicket(Number(e.target.value))}
                    style={{ width: '100%', marginTop: 6, accentColor: '#2563EB' }}
                  />
                </label>
              </div>
            </motion.div>

            <motion.div
              whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
              style={{ opacity: 0, transition: { duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}}
            >
              <div className="sales-roi-result">
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Ahorro estimado al mes (vs. ~28% comisión)
                  </div>
                  <div style={{ fontSize: '2rem', fontWeight: 900, color: '#059669' }}>
                    +${monthlyAppCommission.toLocaleString('es-MX')} MXN / mes
                  </div>
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  En un año conservas aproximadamente <strong style={{ color: 'var(--text-main)' }}>${yearlySavings.toLocaleString('es-MX')} MXN</strong> extra en tu caja.
                </div>
              </div>
            </motion.div>
          </div>

          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            style={{ opacity: 0, transition: { duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}}
          >
            <div className="sales-compare-wrap">
              <div className="sales-compare-row header">
                <div>Área operativa</div>
                <div>Sin sistema</div>
                <div style={{ color: 'var(--sl-accent)' }}>Con MiPuesto POS</div>
              </div>
              {COMPARISON_ROWS.map((row) => (
                <div key={row.topic} className="sales-compare-row">
                  <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>{row.topic}</div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: 'var(--text-muted)' }}>
                    <X size={15} color="#DC2626" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{row.before}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: 'var(--text-main)', fontWeight: 600 }}>
                    <Check size={15} color="#059669" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{row.after}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

 {/* 5. License Plans & Interactive Checkout */}
        <section id="planes" className="sales-section">
          <motion.div
            initial="enter"
            animate="enter"
            className="sales-plan-hero"
            style={{
              opacity: 0,
              transition: {
                type: "spring",
                stiffness: 100,
                damping: 30,
              },
            }}
          >
            <div className="sales-section-head">
              <div className="sales-eyebrow">
                <Receipt size={13} /> Licenciamiento y Compra Directa
              </div>
              <h2 className="sales-h2">Elige tu plan y genera tu orden de activación al instante</h2>
              <p className="sales-lead">
                Selecciona cualquier plan para completar tus datos, ver opciones de pago y enviar tu código de instalación directo a WhatsApp para recibir tu token.
              </p>
            </div>
          </motion.div>

          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            viewport={{ once: true, amount: 0.2 }}
            style={{ opacity: 0, transition: { duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}}
          >
            <div className="sales-pricing-grid">
              {PLANS.map((plan, index) => (
                <div key={plan.key} className={`sales-plan-card ${plan.featured ? 'featured' : ''}`}>
                  <motion.div
                    whileInView={{ opacity: 1, x: 0 }}
                    style={{ opacity: 0, transition: { duration: 0.6, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <h3 style={{ fontSize: '1.12rem', fontWeight: 800, margin: 0 }}>{plan.name}</h3>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: 999,
                            background: plan.featured ? 'var(--sl-accent)' : 'var(--bg-tertiary)',
                            color: plan.featured ? '#FFFFFF' : 'var(--text-muted)',
                          }}
                        >
                          {plan.duration}
                        </span>
                      </div>

                      <div style={{ fontSize: '1.65rem', fontWeight: 900, margin: '0.4rem 0 0.5rem 0', color: 'var(--text-main)' }}>
                        {plan.price === 0 ? 'Gratis' : `$${plan.price.toLocaleString('es-MX')}`}
                        {plan.price > 0 && <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}> MXN</span>}
                      </div>

                      <p style={{ fontSize: '0.84rem', lineHeight: 1.5, color: 'var(--text-muted)', margin: '0 0 1rem 0' }}>
                        {plan.tagline}
                      </p>
                      <div style={{ display: 'grid', gap: '0.5rem' }}>
                        {plan.features.map((f) => (
                          <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.82rem', color: 'var(--text-main)' }}>
                            <Check size={14} color="#2563EB" style={{ flexShrink: 0 }} />
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>

                  <button
                    type="button"
                    onClick={() => openCheckout(plan)}
                    className={plan.featured ? 'sales-btn-primary' : 'sales-btn-secondary'}
                    style={{ width: '100%' }}
                  >
                    {plan.cta}
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* 6. Minimalist FAQ & Final CTA */}
        <section id="faq" className="sales-section">
          <motion.div
            whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
            viewport={{ once: true, amount: 0.2 }}
            style={{ opacity: 0, transition: { duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}}
          >
            <div className="sales-section-head">
              <h2 className="sales-h2">Preguntas frecuentes</h2>
            </div>
          </motion.div>

          <motion.div
            style={{ borderTop: '1px solid var(--border-subtle)', marginBottom: '3.5rem' }}
          >
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <motion.div
                  key={item.q}
                  whileInView={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}}
                  style={{ opacity: 0, transition: { duration: 0.4, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}}
                >
                  <div key={item.q} className="sales-faq-item">
                    <button
                      type="button"
                      className="sales-faq-btn"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span>{item.q}</span>
                      {isOpen ? <Minus size={17} /> : <Plus size={17} />}
                    </button>
                    {isOpen && <div className="sales-faq-ans">{item.a}</div>}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>

          <motion.div
            style={{
              padding: '2.25rem',
              borderRadius: 16,
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1.25rem',
            }}
          >
            <div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 0.35rem 0' }}>
                ¿Listo para ordenar tus ventas, costos y pedidos?
              </h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Solicita tu demo de 7 días o adquiere tu licencia en minutos.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button type="button" className="sales-btn-primary" onClick={() => openCheckout(PLANS[2])}>
                <MessageSquare size={16} />
                Adquirir Licencia
              </button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Checkout & Token Activation Modal */}
      {selectedPlan && (
        <div className="sales-modal-backdrop" onClick={() => setSelectedPlan(null)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                  {createdOrder ? `Orden ${createdOrder.folio} generada` : `Adquirir ${selectedPlan.name}`}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {selectedPlan.duration} · {selectedPlan.price === 0 ? 'Gratis' : `$${selectedPlan.price.toLocaleString('es-MX')} MXN`}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedPlan(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }} aria-label="Cerrar">
                <X size={20} />
              </button>
            </div>

            {!createdOrder ? (
              <form onSubmit={submitLicenseOrder} style={{ display: 'grid', gap: '0.85rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Nombre del negocio *
                    <input
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={checkoutForm.business_name}
                      onChange={(e) => setCheckoutForm({ ...checkoutForm, business_name: e.target.value })}
                      placeholder="Ej. Tacos El Güero"
                      required
                    />
                  </label>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Tu nombre *
                    <input
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={checkoutForm.contact_name}
                      onChange={(e) => setCheckoutForm({ ...checkoutForm, contact_name: e.target.value })}
                      placeholder="Ej. Juan Pérez"
                      required
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Tu WhatsApp (10 dígitos) *
                    <input
                      type="tel"
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={checkoutForm.contact_phone}
                      onChange={(e) => setCheckoutForm({ ...checkoutForm, contact_phone: e.target.value })}
                      placeholder="8112345678"
                      required
                    />
                  </label>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Código de instalación
                    <input
                      className="input"
                      style={{ width: '100%', marginTop: 4, fontFamily: 'JetBrains Mono, monospace' }}
                      value={checkoutForm.install_code}
                      onChange={(e) => setCheckoutForm({ ...checkoutForm, install_code: e.target.value })}
                      placeholder="1A2B-3C4D-5E6F-7A8B"
                    />
                  </label>
                </div>

                <div>
                  <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>
                    Método de pago
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                    {(selectedPlan.key === 'demo'
                      ? ['Prueba Gratis 7 Días']
                      : ['Transferencia SPEI', 'Tarjeta / Link de Pago']
                    ).map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        className={`sales-pay-option ${checkoutForm.payment_method === pm ? 'active' : ''}`}
                        onClick={() => setCheckoutForm({ ...checkoutForm, payment_method: pm })}
                      >
                        {pm.includes('Tarjeta') ? <CreditCard size={15} /> : <Banknote size={15} />}
                        <span>{pm}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Notas adicionales (opcional)
                  <input
                    className="input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={checkoutForm.notes}
                    onChange={(e) => setCheckoutForm({ ...checkoutForm, notes: e.target.value })}
                    placeholder="Ej. Giro de mi negocio, dudas o comprobante"
                  />
                </label>

                {checkoutError && <p style={{ color: '#DC2626', fontSize: '0.82rem', margin: 0 }}>{checkoutError}</p>}

                <button type="submit" disabled={checkoutBusy} className="sales-btn-primary" style={{ width: '100%' }}>
                  {checkoutBusy ? 'Generando orden…' : 'Generar Orden y Continuar a WhatsApp'}
                  <ArrowRight size={15} />
                </button>
              </form>
            ) : (
              <div style={{ display: 'grid', gap: '0.95rem' }}>
                {createdOrder.price > 0 && sellerInfo?.bank_clabe && (
                  <div style={{ padding: '0.85rem', borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}>
                    <div style={{ fontWeight: 800, marginBottom: 4 }}>Datos para Transferencia SPEI</div>
                    <div>Banco: <strong>{sellerInfo.bank_name || 'Transferencia'}</strong></div>
                    <div>Titular: <strong>{sellerInfo.bank_holder || sellerInfo.seller_name}</strong></div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                      <span>CLABE: <code>{sellerInfo.bank_clabe}</code></span>
                      <button type="button" onClick={() => copyText('clabe', sellerInfo.bank_clabe)} style={{ background: 'none', border: 'none', color: 'var(--sl-accent)', cursor: 'pointer', fontWeight: 700, fontSize: '0.78rem' }}>
                        {copiedKey === 'clabe' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                )}

                {createdOrder.payment_url && (
                  <a
                    href={createdOrder.payment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="sales-btn-secondary"
                    style={{ width: '100%' }}
                  >
                    <ExternalLink size={15} />
                    Ir a Pagar en Línea (${createdOrder.price.toLocaleString('es-MX')} MXN)
                  </a>
                )}

                <div style={{ padding: '0.85rem', borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-muted)' }}>FICHA PARA GENERAR TU TOKEN</span>
                    <button
                      type="button"
                      onClick={() => copyText('msg', createdOrder.whatsapp_message)}
                      style={{ background: 'none', border: 'none', color: 'var(--sl-accent)', cursor: 'pointer', fontWeight: 700, fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Copy size={13} /> {copiedKey === 'msg' ? 'Copiado' : 'Copiar ficha'}
                    </button>
                  </div>
                  <pre style={{ margin: 0, fontSize: '0.75rem', fontFamily: 'JetBrains Mono, monospace', whiteSpace: 'pre-wrap', color: 'var(--text-main)' }}>
                    {createdOrder.whatsapp_message}
                  </pre>
                </div>

                <a href={createdOrder.whatsapp_url} target="_blank" rel="noreferrer" className="sales-btn-primary" style={{ width: '100%' }}>
                  <MessageSquare size={16} />
                  Enviar por WhatsApp y Solicitar Token
                </a>

                {!isLicensed && (
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.9rem', display: 'grid', gap: 8 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <KeyRound size={15} /> ¿Ya recibiste tu token (MP1.…)? Actívalo aquí:
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        style={{ flex: 1, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.78rem' }}
                        placeholder="Pega tu token MP1.…"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                      />
                      <button type="button" onClick={handleDirectActivate} disabled={activatingToken || tokenInput.trim().length < 10} className="sales-btn-secondary">
                        {activatingToken ? 'Validando…' : 'Activar'}
                      </button>
                    </div>
                    {activationMsg && (
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: activationMsg.includes('correctamente') ? '#059669' : '#DC2626' }}>
                        {activationMsg}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
