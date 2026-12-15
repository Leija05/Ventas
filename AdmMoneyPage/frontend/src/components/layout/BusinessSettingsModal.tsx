import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useBusiness } from '../../context/BusinessContext';

const MAX_LOGO_BYTES = 400 * 1024;

export const BusinessSettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { business, license, saveBusiness } = useBusiness();
  const [form, setForm] = useState(business);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (isOpen) { setForm(business); setError(''); } }, [isOpen, business]);

  const pickLogo = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setError('El logo debe ser PNG o JPG.');
    if (file.size > MAX_LOGO_BYTES) return setError('El logo pesa más de 400 KB.');
    const reader = new FileReader();
    reader.onload = () => { setError(''); setForm((f) => ({ ...f, logo: String(reader.result) })); };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!form.name.trim()) return setError('Escribe el nombre de tu negocio.');
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) return setError('El correo no parece válido.');
    if ((form.report_weekly || form.report_monthly) && !form.email.trim()) return setError('Escribe tu correo para recibir los reportes.');
    setSaving(true);
    try { await saveBusiness(form); onClose(); } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  };

  const field = (label: string, key: 'name' | 'slogan' | 'phone' | 'email', placeholder: string) => (
    <label style={{ display: 'block', marginBottom: 12, fontSize: '0.85rem', fontWeight: 600 }}>
      {label}
      <input className="input" style={{ width: '100%', marginTop: 4 }} value={form[key]} placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Mi negocio" maxWidth="480px"
      footer={<Button onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>}>
      {field('Nombre del negocio', 'name', 'Ej: Burritos Don Pepe')}
      {field('Lema o giro', 'slogan', 'Ej: Burritos y tacos')}
      {field('WhatsApp para pedidos (10 dígitos)', 'phone', 'Ej: 8681234567')}
      {field('Correo para recibir tus reportes', 'email', 'Ej: tunegocio@correo.com')}
      <div style={{ marginBottom: 12, fontSize: '0.85rem' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <input type="checkbox" checked={form.report_weekly} onChange={(e) => setForm({ ...form, report_weekly: e.target.checked })} />
          Recibir cada semana el reporte de la semana anterior (lunes)
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={form.report_monthly} onChange={(e) => setForm({ ...form, report_monthly: e.target.checked })} />
          Recibir cada mes el reporte del mes anterior (día 1)
        </label>
        {(form.report_weekly || form.report_monthly) && !form.email.trim() && <p style={{ color: '#B45309', marginTop: 6 }}>Escribe tu correo para recibirlos.</p>}
      </div>
      <div style={{ marginBottom: 12, fontSize: '0.85rem', fontWeight: 600 }}>
        Logo (PNG o JPG, máx. 400 KB)
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
          {form.logo && <img src={form.logo} alt="Logo" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover' }} />}
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => pickLogo(e.target.files?.[0])} />
          {form.logo && <button type="button" onClick={() => setForm({ ...form, logo: '' })}>Quitar</button>}
        </div>
      </div>
      {license?.customer && <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>Licencia de: {license.customer}{license.plan ? ` · plan ${license.plan}` : ''}{license.expires ? ` · vence ${license.expires}` : ' · permanente'}</p>}
      {error && <p style={{ color: '#DC2626', fontSize: '0.85rem' }}>{error}</p>}
    </Modal>
  );
};
