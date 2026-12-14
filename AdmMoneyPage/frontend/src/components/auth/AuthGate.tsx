import React, { useState } from 'react';
import { Lock, KeyRound, ShieldCheck, Store, UserPlus, Sparkles } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { BusinessMode } from '../../lib/types';
import { Button } from '../ui/Button';

interface AuthGateProps {
  children: React.ReactNode;
  onOpenSalesLanding?: () => void;
}

const BUSINESS_MODES: Array<{ id: BusinessMode; title: string; desc: string }> = [
  { id: 'fast_food', title: 'Comida Rápida / Puesto', desc: 'Mostrador ágil, comandas y corte de caja.' },
  { id: 'bakery_orders', title: 'Repostería & Pedidos', desc: 'Entregas programadas, lotes y recetas.' },
  { id: 'cafe', title: 'Cafetería / Barra', desc: 'Vitrina activa, promos y menú QR.' },
];

export const AuthGate: React.FC<AuthGateProps> = ({ children, onOpenSalesLanding }) => {
  const { authStatus, currentUser, authReady, business, setupAdmin, login, pinLogin } = useBusiness();

  const [modeTab, setModeTab] = useState<'password' | 'pin'>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [fullName, setFullName] = useState('');
  const [bizName, setBizName] = useState(business.name || 'Mi Puesto');
  const [bizPhone, setBizPhone] = useState(business.phone || '');
  const [bizMode, setBizMode] = useState<BusinessMode>(business.business_mode || 'fast_food');
  const [currency, setCurrency] = useState(business.currency || 'MXN');
  const [countryCode, setCountryCode] = useState(business.country_code || '52');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!authReady) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-muted)' }}>Cargando sesión…</span>
      </div>
    );
  }

  if (currentUser) return <>{children}</>;

  const needsSetup = authStatus && !authStatus.initialized;

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await setupAdmin({
        username: username.trim(),
        password,
        full_name: fullName.trim() || 'Dueño',
        pin: pin.trim() || undefined,
        business_name: bizName.trim(),
        business_phone: bizPhone.trim(),
        business_mode: bizMode,
        currency,
        country_code: countryCode,
      });
    } catch (err: any) {
      setError(err?.message || 'No se pudo completar la configuración inicial.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (modeTab === 'pin') {
        await pinLogin(pin.trim());
      } else {
        await login(username.trim(), password);
      }
    } catch (err: any) {
      setError(err?.message || 'Credenciales inválidas.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', background: 'var(--bg-primary)' }}>
      <div
        style={{
          width: '100%',
          maxWidth: needsSetup ? 560 : 430,
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 18,
          padding: '2rem',
          boxShadow: '0 20px 45px rgba(15, 23, 42, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--pastel-blue-bg)', color: 'var(--pastel-blue-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {needsSetup ? <UserPlus size={20} /> : <Lock size={20} />}
            </div>
            <div>
              <h1 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 800, color: 'var(--text-main)' }}>
                {needsSetup ? 'Configura tu negocio y cuenta' : business.name}
              </h1>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {needsSetup ? 'Paso único inicial para proteger tu caja y reportes' : 'Inicia sesión con tu usuario o PIN de cajero'}
              </p>
            </div>
          </div>
        </div>

        {needsSetup ? (
          <form onSubmit={handleSetup} style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Nombre del negocio
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={bizName} onChange={(e) => setBizName(e.target.value)} required />
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                WhatsApp pedidos (10 dígitos)
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={bizPhone} onChange={(e) => setBizPhone(e.target.value)} placeholder="Ej. 8112345678" />
              </label>
            </div>

            <div>
              <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: 6 }}>
                Enfoque del negocio
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem' }}>
                {BUSINESS_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBizMode(m.id)}
                    style={{
                      textAlign: 'left',
                      padding: '0.65rem 0.75rem',
                      borderRadius: 10,
                      border: bizMode === m.id ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: bizMode === m.id ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>{m.title}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Moneda
                <select className="input" style={{ width: '100%', marginTop: 4 }} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="MXN">MXN ($)</option>
                  <option value="USD">USD ($)</option>
                  <option value="COP">COP ($)</option>
                  <option value="ARS">ARS ($)</option>
                  <option value="PEN">PEN (S/)</option>
                </select>
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Prefijo país WhatsApp
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={countryCode} onChange={(e) => setCountryCode(e.target.value)} placeholder="52" />
              </label>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Tu nombre (Dueño)
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ej. Carlos Pérez" required />
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Usuario administrador
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin" required minLength={3} autoCapitalize="none" />
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Contraseña (mín. 6)
                <input type="password" className="input" style={{ width: '100%', marginTop: 4 }} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
              </label>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                PIN rápido opcional (4 dígitos)
                <input type="password" inputMode="numeric" maxLength={6} className="input" style={{ width: '100%', marginTop: 4 }} value={pin} onChange={(e) => setPin(e.target.value)} placeholder="1234" />
              </label>
            </div>

            {error && <p style={{ color: '#DC2626', fontSize: '0.82rem', margin: 0 }}>{error}</p>}

            <Button type="submit" disabled={busy} icon={<ShieldCheck size={16} />} style={{ width: '100%', marginTop: 4 }}>
              {busy ? 'Guardando configuración…' : 'Guardar y entrar al sistema'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleLogin} style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: 'var(--bg-tertiary)', padding: 4, borderRadius: 10 }}>
              <button
                type="button"
                onClick={() => { setModeTab('password'); setError(''); }}
                style={{
                  padding: '0.5rem',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  background: modeTab === 'password' ? 'var(--bg-card)' : 'transparent',
                  color: modeTab === 'password' ? 'var(--text-main)' : 'var(--text-muted)',
                }}
              >
                Usuario
              </button>
              <button
                type="button"
                onClick={() => { setModeTab('pin'); setError(''); }}
                style={{
                  padding: '0.5rem',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  background: modeTab === 'pin' ? 'var(--bg-card)' : 'transparent',
                  color: modeTab === 'pin' ? 'var(--text-main)' : 'var(--text-muted)',
                }}
              >
                PIN Rápido
              </button>
            </div>

            {modeTab === 'password' ? (
              <>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  Usuario
                  <input className="input" style={{ width: '100%', marginTop: 4 }} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Tu usuario" autoFocus required />
                </label>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  Contraseña
                  <input type="password" className="input" style={{ width: '100%', marginTop: 4 }} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
                </label>
              </>
            ) : (
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                PIN de acceso (4-6 dígitos)
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  className="input"
                  style={{ width: '100%', marginTop: 4, fontSize: '1.2rem', letterSpacing: '0.35em', textAlign: 'center', fontWeight: 800 }}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  autoFocus
                  required
                />
              </label>
            )}

            {error && <p style={{ color: '#DC2626', fontSize: '0.82rem', margin: 0 }}>{error}</p>}

            <Button type="submit" disabled={busy} icon={<KeyRound size={16} />} style={{ width: '100%' }}>
              {busy ? 'Validando…' : 'Entrar'}
            </Button>
          </form>
        )}

        {onOpenSalesLanding && (
          <div style={{ marginTop: '1.15rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Store size={14} /> ¿Quieres conocer el sistema?
            </span>
            <button
              type="button"
              onClick={onOpenSalesLanding}
              style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Sparkles size={13} /> Ver planes y beneficios
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
