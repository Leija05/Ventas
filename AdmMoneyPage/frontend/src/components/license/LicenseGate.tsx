import React, { useState } from 'react';
import { KeyRound, Copy, Check } from 'lucide-react';
import { useBusiness } from '../../context/BusinessContext';
import { Button } from '../ui/Button';

/** Muestra la pantalla de activación hasta que el sistema tenga un token válido. */
export const LicenseGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { license, licenseError, activate, reload } = useBusiness();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  if (license?.active) return <>{children}</>;

  const card: React.CSSProperties = {
    maxWidth: 460, width: '100%', padding: '2rem', borderRadius: 20,
    background: 'var(--bg-card, #fff)', border: '1px solid var(--border-color, #e5e7eb)',
    boxShadow: '0 20px 40px rgba(0,0,0,0.12)', color: 'var(--text-main, #111)',
  };

  const submit = async () => {
    setBusy(true); setError('');
    try { await activate(token.trim()); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const copy = async () => {
    if (!license) return;
    try { await navigator.clipboard.writeText(license.install_code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* sin portapapeles */ }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', background: 'var(--bg-main, #f8fafc)' }}>
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <KeyRound size={26} />
          <h1 style={{ fontSize: '1.35rem', margin: 0 }}>Activa tu sistema</h1>
        </div>

        {licenseError || !license ? (
          <>
            <p>No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.</p>
            <Button onClick={reload}>Reintentar</Button>
          </>
        ) : (
          <>
            <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>
              1. Envía este código de instalación a tu proveedor.<br />
              2. Pega aquí el token de activación que te entregue.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '0.75rem 1rem', borderRadius: 12, border: '1px dashed var(--border-color, #cbd5e1)', margin: '1rem 0' }}>
              <code style={{ fontSize: '1.05rem', fontWeight: 700, letterSpacing: 1 }}>{license.install_code}</code>
              <button onClick={copy} aria-label="Copiar código" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
                {copied ? <Check size={18} /> : <Copy size={18} />}
              </button>
            </div>
            <textarea
              className="textarea"
              rows={4}
              placeholder="Pega aquí tu token (MP1.…)"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.8rem' }}
            />
            {(error || (license.message && license.message !== 'Falta activar el sistema.')) && (
              <p style={{ color: '#DC2626', fontSize: '0.85rem' }}>{error || license.message}</p>
            )}
            <Button onClick={submit} disabled={busy || token.trim().length < 10} style={{ width: '100%', marginTop: 8 }}>
              {busy ? 'Activando…' : 'Activar'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
