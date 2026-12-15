import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, KeyRound, Copy, Check, ShieldCheck, Zap, WifiOff, RefreshCw, AlertCircle, Loader2, ArrowRight, Store, Receipt, BarChart3, Lock } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { Landing } from './Landing';
import { BuyPanel } from './BuyPanel';
import './license.css';

const WORDS = ['arrancar.', 'vender.', 'crecer.', 'cobrar.'];
const FEATURES = [
  { icon: Receipt, title: 'Ventas rápidas', text: 'Cobra y emite tickets en segundos.' },
  { icon: BarChart3, title: 'Reportes claros', text: 'Sabe cuánto ganas cada día.' },
  { icon: Store, title: 'Tu negocio', text: 'Con tu nombre, logo y productos.' },
];

/** Pantalla de activación: se muestra hasta que el sistema tenga una licencia válida. */
export const LicenseGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { business, license, licenseError, activate, reload } = useBusiness();
  const reduce = useReducedMotion();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [shake, setShake] = useState(0);
  const returning = typeof window !== 'undefined' && (new URLSearchParams(window.location.search).has('pedido') || !!(() => { try { return localStorage.getItem('mp-order'); } catch { return null; } })());
  const [view, setView] = useState<'landing' | 'activate'>(returning ? 'activate' : 'landing');
  const [tab, setTab] = useState<'token' | 'buy'>(returning ? 'buy' : 'token');
  const [planPick, setPlanPick] = useState<string | undefined>();
  const [wi, setWi] = useState(0);
  const [total, setTotal] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const sparks = useMemo(() => Array.from({ length: 14 }, (_, i) => ({
    left: `${(i * 73) % 100}%`, top: `${40 + ((i * 37) % 55)}%`, delay: `${(i * 0.7) % 6}s`, dur: `${5 + (i % 5)}s`,
  })), []);

  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(false), 1500);
    return () => clearTimeout(t);
  }, [celebrate]);

  useEffect(() => { const t = setInterval(() => setWi((n) => (n + 1) % WORDS.length), 2600); return () => clearInterval(t); }, []);
  useEffect(() => {
    let n = 0; const t = setInterval(() => { n = (n + 1) % 6; setTotal([0, 45, 90, 135, 205, 260][n]); }, 1400);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (license && !license.active && license.message && license.message !== 'Falta activar el sistema.') setView('activate');
  }, [license]);

  if (license?.active && !celebrate) return <>{children}</>;
  if (view === 'landing' && !celebrate) return <Landing name={business.name} logo={business.logo} onActivate={(plan?: string) => { setView('activate'); setTab(plan ? 'buy' : 'token'); setPlanPick(plan); window.scrollTo(0, 0); }} />;

  const submit = async () => {
    if (busy || token.trim().length < 10) return;
    setBusy(true); setError('');
    try { setCelebrate(true); await activate(token.trim()); }
    catch (e: any) { setCelebrate(false); setError(e.message || 'No se pudo activar.'); setShake((n) => n + 1); }
    finally { setBusy(false); }
  };

  const copy = async () => {
    if (!license) return;
    try { await navigator.clipboard.writeText(license.install_code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* sin portapapeles */ }
  };

  const msg = error || (license && license.message && license.message !== 'Falta activar el sistema.' ? license.message : '');
  const item = (i: number) => reduce ? {} : { initial: { opacity: 0, y: 22 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.1 + i * 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } };

  return (
    <div className="lg-root">
      <div className="lg-grid" /><div className="lg-blob a" /><div className="lg-blob b" /><div className="lg-blob c" />
      {sparks.map((s, i) => <span key={i} className="lg-spark" style={{ left: s.left, top: s.top, animationDelay: s.delay, animationDuration: s.dur }} />)}

      <button className="lg-back" onClick={() => setView('landing')}><ArrowLeft size={16} /> Volver al inicio</button>
      <div className="lg-wrap">
        <div className="lg-hero">
          <motion.div className="lg-brand" {...item(0)}>
            <span className="lg-logo">
              {business.logo ? <img src={business.logo} alt="" /> : <Store size={24} color="#fff" />}
            </span>
            <span style={{ fontSize: '1.15rem' }}>{business.name}</span>
          </motion.div>
          <motion.div className="lg-pill" {...item(1)}><span className="lg-dot" /> Licencia pendiente de activación</motion.div>
          <motion.h1 className="lg-h1" {...item(2)}>Tu punto de venta,<br /><span className="lg-grad">listo para </span>
            <span className="lg-word"><AnimatePresence mode="wait"><motion.span key={wi} className="lg-grad" initial={{ y: 28, opacity: 0, filter: 'blur(6px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }} exit={{ y: -28, opacity: 0, filter: 'blur(6px)' }} transition={{ duration: 0.4 }}>{WORDS[wi]}</motion.span></AnimatePresence></span></motion.h1>
          <motion.p className="lg-sub" {...item(3)}>Activa tu licencia en dos pasos y empieza a vender, controlar tu inventario y ver tus ganancias desde hoy.</motion.p>
          <motion.div className="lg-ticket" {...item(3)} animate={reduce ? { opacity: 1, y: 0 } : { opacity: 1, y: [0, -10, 0], rotate: [-2, 1, -2] }} transition={{ opacity: { duration: 0.6, delay: 0.4 }, y: { duration: 6, repeat: Infinity, ease: 'easeInOut' }, rotate: { duration: 6, repeat: Infinity, ease: 'easeInOut' } }}>
            <div className="lg-tk-h"><Receipt size={14} /> Ticket #0042</div>
            <div className="lg-tk-r"><span>2 × Burrito</span><span>$90</span></div>
            <div className="lg-tk-r"><span>1 × Refresco</span><span>$25</span></div>
            <div className="lg-tk-t"><span>Total</span><motion.b key={total} initial={{ scale: 1.3, color: '#4ade80' }} animate={{ scale: 1, color: '#fff' }}>${total}</motion.b></div>
          </motion.div>
          <div className="lg-feats">
            {FEATURES.map((f, i) => (
              <motion.div className="lg-feat" key={f.title} {...item(4 + i)}>
                <f.icon size={20} /><b>{f.title}</b>{f.text}
              </motion.div>
            ))}
          </div>
        </div>

        <div onMouseMove={(e) => { if (reduce) return; const r = e.currentTarget.getBoundingClientRect(); setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 6, y: ((e.clientY - r.top) / r.height - 0.5) * -6 }); }}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          style={{ transform: `perspective(900px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg)`, transition: 'transform .2s ease-out' }}>
        <motion.div
          className="lg-card"
          initial={reduce ? false : { opacity: 0, y: 40, scale: 0.96 }}
          animate={shake && !reduce ? { opacity: 1, y: 0, scale: 1, x: [0, -10, 10, -8, 8, 0] } : { opacity: 1, y: 0, scale: 1, x: 0 }}
          key={shake}
          transition={{ duration: shake ? 0.45 : 0.7, delay: shake ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence mode="wait">
            {celebrate ? (
              <motion.div key="ok" className="lg-success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                <svg className="lg-ring" viewBox="0 0 100 100" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="50" cy="50" r="46" stroke="#4ade80" transform="rotate(-90 50 50)" />
                  <path d="M30 52 L44 66 L71 36" stroke="#4ade80" />
                </svg>
                <h2>{busy ? 'Verificando licencia…' : '¡Sistema activado!'}</h2>
                <p>{busy ? 'Un momento por favor.' : 'Preparando tu punto de venta…'}</p>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }}>
                <div className="lg-key"><KeyRound size={28} color="#fff" /></div>
                <h2>Activa tu sistema</h2>
                <p>Necesitamos validar tu licencia para desbloquear el punto de venta.</p>

                {licenseError ? (
                  <>
                    <div className="lg-err" role="alert"><WifiOff size={18} /><span>No se pudo conectar con el servidor. Revisa tu conexión (el servidor gratuito puede tardar ~1 minuto en despertar) e intenta de nuevo.</span></div>
                    <button className="lg-btn" onClick={reload}><RefreshCw size={18} /> Reintentar</button>
                  </>
                ) : !license ? (
                  <>
                    <div className="lg-step"><span className="lg-num">1</span> Conectando…</div>
                    <div className="lg-skel" /><div className="lg-skel" style={{ marginTop: 12, height: 96 }} />
                  </>
                ) : (
                  <>
                    <div className="lg-tabs" role="tablist">
                      <button role="tab" aria-selected={tab === 'buy'} className={tab === 'buy' ? 'on' : ''} onClick={() => setTab('buy')}>{tab === 'buy' && <motion.span layoutId="lgtab" className="lg-pill-bg" />}Comprar licencia</button>
                      <button role="tab" aria-selected={tab === 'token'} className={tab === 'token' ? 'on' : ''} onClick={() => setTab('token')}>{tab === 'token' && <motion.span layoutId="lgtab" className="lg-pill-bg" />}Ya tengo mi token</button>
                    </div>
                    {tab === 'buy' ? (
                      <BuyPanel initialPlan={planPick} onToken={async (t) => { setCelebrate(true); try { await activate(t); } catch (e) { setCelebrate(false); throw e; } }} />
                    ) : (
                  <>
                    <div className="lg-step"><span className="lg-num">1</span> Envía este código a tu proveedor</div>
                    <div className="lg-code">
                      <code>{license.install_code}</code>
                      <button className="lg-icon-btn" onClick={copy} aria-label="Copiar código de instalación">
                        {copied ? <><Check size={15} /> Copiado</> : <><Copy size={15} /> Copiar</>}
                      </button>
                    </div>

                    <div className="lg-step"><span className="lg-num">2</span> Pega tu token de activación</div>
                    <textarea
                      className="lg-ta" rows={4} spellCheck={false} placeholder="MP1.…"
                      value={token} onChange={(e) => setToken(e.target.value)}
                      onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit(); }}
                    />
                    <AnimatePresence>
                      {msg && (
                        <motion.div className="lg-err" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                          <AlertCircle size={17} /><span>{msg}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <button className="lg-btn" onClick={submit} disabled={busy || token.trim().length < 10}>
                      {busy ? <><Loader2 size={18} className="lg-spin" /> Activando…</> : <><Zap size={18} /> Activar ahora <ArrowRight size={18} /></>}
                    </button>
                    <div className="lg-foot"><Lock size={13} /> Licencia firmada digitalmente <ShieldCheck size={13} /> Solo funciona en este equipo</div>
                  </>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
        </div>
      </div>
    </div>
  );
};
