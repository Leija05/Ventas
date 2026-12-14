import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Calculator, Lock, Printer, Unlock } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { CashShift } from '../../lib/types';
import ApiService from '../../services/api.service';
import { APP_CONFIG } from '../../config/appConfig';
import { useNotifications } from '../../context/NotificationContext';

interface CashRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShiftChanged?: () => void;
}

export const CashRegisterModal: React.FC<CashRegisterModalProps> = ({ isOpen, onClose, onShiftChanged }) => {
  const { notifySuccess } = useNotifications();
  const [shift, setShift] = useState<CashShift | null>(null);
  const [history, setHistory] = useState<CashShift[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form states
  const [openingCash, setOpeningCash] = useState('500');
  const [openNotes, setOpenNotes] = useState('');
  const [movType, setMovType] = useState<'in' | 'out'>('out');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');
  const [countedCash, setCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [cur, list] = await Promise.all([ApiService.getCurrentShift(), ApiService.listShifts(8)]);
      setShift(cur.shift);
      setHistory(list);
      if (cur.shift) {
        setCountedCash(String(cur.shift.expected_cash));
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudo cargar la información de caja.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) loadData();
  }, [isOpen]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const created = await ApiService.openShift(Number(openingCash || 0), openNotes);
      setShift(created);
      setOpenNotes('');
      notifySuccess('Caja Abierta', `Fondo inicial registrado: $${created.opening_cash.toFixed(2)}`);
      onShiftChanged?.();
      loadData();
    } catch (err: any) {
      setError(err?.message || 'No se pudo abrir la caja.');
    }
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const updated = await ApiService.addShiftMovement(movType, Number(movAmount), movReason);
      setShift(updated);
      setMovAmount('');
      setMovReason('');
      notifySuccess('Movimiento Guardado', `${movType === 'in' ? 'Entrada' : 'Retiro'} registrado en caja.`);
      loadData();
    } catch (err: any) {
      setError(err?.message || 'No se pudo registrar el movimiento.');
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const closed = await ApiService.closeShift(Number(countedCash || 0), closeNotes);
      setShift(null);
      setCloseNotes('');
      notifySuccess('Corte de Caja Completado', `Diferencia registrada: $${Number(closed.difference || 0).toFixed(2)}`);
      onShiftChanged?.();
      loadData();
    } catch (err: any) {
      setError(err?.message || 'No se pudo cerrar la caja.');
    }
  };

  const openShiftPdf = async (shiftId: number) => {
    try {
      const token = ApiService.getAuthToken();
      const res = await fetch(`${APP_CONFIG.API_BASE_URL}/pos/shifts/${shiftId}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error('Error generando PDF');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch (err: any) {
      setError(err?.message || 'No se pudo abrir el PDF del corte.');
    }
  };

  const liveDiff = shift ? Number(countedCash || 0) - shift.expected_cash : 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Control de Caja y Corte de Turno" maxWidth="640px">
      {loading && !shift ? (
        <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1.5rem 0' }}>Cargando estado de caja…</p>
      ) : !shift ? (
        <form onSubmit={handleOpenShift} style={{ display: 'grid', gap: 12 }}>
          <div style={{ padding: '1rem', borderRadius: 12, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 4 }}>
              <Unlock size={18} color="var(--accent-emerald)" /> Abrir nuevo turno de caja
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Registra el efectivo inicial en caja para calcular ventas, retiros y arqueo al final del día.
            </p>
          </div>

          <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
            Fondo inicial en efectivo ($)
            <input
              type="number"
              step="0.01"
              min="0"
              className="input"
              style={{ width: '100%', marginTop: 4, fontSize: '1.1rem', fontWeight: 800 }}
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              required
            />
          </label>

          <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
            Nota de apertura (opcional)
            <input
              className="input"
              style={{ width: '100%', marginTop: 4 }}
              value={openNotes}
              onChange={(e) => setOpenNotes(e.target.value)}
              placeholder="Ej. Turno matutino, cambio en monedas"
            />
          </label>

          <Button type="submit" icon={<Unlock size={15} />}>
            Abrir Caja
          </Button>
        </form>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Badge variant="emerald">Turno #{shift.id} Abierto · {shift.opened_by}</Badge>
            <button
              type="button"
              onClick={() => openShiftPdf(shift.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', padding: '0.4rem 0.75rem', borderRadius: 8, cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)' }}
            >
              <Printer size={14} /> Imprimir parcial PDF
            </button>
          </div>

          {/* Resumen numérico del turno */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <div style={{ padding: '0.75rem', borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>FONDO + VENTAS EFEC.</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>${(shift.opening_cash + shift.cash_sales).toFixed(2)}</div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700 }}>TARJETA / TRANSF.</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>${(shift.card_sales + shift.transfer_sales).toFixed(2)}</div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: 10, background: 'var(--pastel-blue-bg)', border: '1px solid var(--pastel-blue-border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--pastel-blue-text)', fontWeight: 800 }}>ESPERADO EN CAJA</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--pastel-blue-text)' }}>${shift.expected_cash.toFixed(2)}</div>
            </div>
          </div>

          {/* Movimientos de efectivo */}
          <form onSubmit={handleMovement} style={{ padding: '0.85rem', borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', display: 'grid', gap: 8 }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800 }}>Registrar entrada o retiro de efectivo</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 110px 1fr auto', gap: 6, alignItems: 'center' }}>
              <select className="input" value={movType} onChange={(e) => setMovType(e.target.value as 'in' | 'out')}>
                <option value="out">Retiro</option>
                <option value="in">Entrada</option>
              </select>
              <input type="number" step="0.01" min="0.01" className="input" placeholder="Monto" value={movAmount} onChange={(e) => setMovAmount(e.target.value)} required />
              <input className="input" placeholder="Motivo (ej. compra hielo, cambio)" value={movReason} onChange={(e) => setMovReason(e.target.value)} required />
              <Button type="submit" variant="secondary" icon={movType === 'in' ? <ArrowDownCircle size={14} /> : <ArrowUpCircle size={14} />}>
                Guardar
              </Button>
            </div>
          </form>

          {/* Cierre / Corte Z */}
          <form onSubmit={handleCloseShift} style={{ padding: '0.9rem', borderRadius: 10, border: '1px solid var(--border-highlight)', display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 800 }}>
              <Calculator size={16} /> Realizar Corte y Cerrar Caja
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                Efectivo contado físico ($)
                <input type="number" step="0.01" min="0" className="input" style={{ width: '100%', marginTop: 4, fontWeight: 800 }} value={countedCash} onChange={(e) => setCountedCash(e.target.value)} required />
              </label>
              <label style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                Notas del cierre
                <input className="input" style={{ width: '100%', marginTop: 4 }} value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} placeholder="Observaciones" />
              </label>
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: Math.abs(liveDiff) < 0.01 ? '#059669' : liveDiff > 0 ? '#0284C7' : '#DC2626' }}>
              Diferencia estimada: {liveDiff >= 0 ? `+$${liveDiff.toFixed(2)}` : `-$${Math.abs(liveDiff).toFixed(2)}`}
            </div>
            <Button type="submit" variant="primary" icon={<Lock size={15} />}>
              Cerrar Turno y Guardar Corte
            </Button>
          </form>
        </div>
      )}

      {error && <p style={{ color: '#DC2626', fontSize: '0.82rem', marginTop: 8 }}>{error}</p>}

      {history.filter((h) => h.status === 'closed').length > 0 && (
        <div style={{ marginTop: 16, borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-muted)', marginBottom: 8 }}>CORTES RECIENTES</div>
          <div style={{ display: 'grid', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
            {history
              .filter((h) => h.status === 'closed')
              .map((h) => (
                <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', padding: '0.5rem 0.7rem', borderRadius: 8, background: 'var(--bg-tertiary)' }}>
                  <div>
                    <strong>Corte #{h.id}</strong> · {String(h.closed_at || '').slice(0, 16).replace('T', ' ')} · Ventas ${h.total_sales.toFixed(2)}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700, color: (h.difference || 0) === 0 ? '#059669' : '#D97706' }}>
                      Dif: ${(h.difference || 0).toFixed(2)}
                    </span>
                    <button type="button" onClick={() => openShiftPdf(h.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-primary)' }} title="Ver PDF">
                      <Printer size={14} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </Modal>
  );
};
