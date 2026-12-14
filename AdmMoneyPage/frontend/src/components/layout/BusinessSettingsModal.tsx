import React, { useEffect, useState } from 'react';
import { Trash2, UserPlus, Users, Store } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useBusiness } from '../../context/BusinessContext';
import { AuthUser, BusinessMode, UserRole } from '../../lib/types';
import ApiService from '../../services/api.service';

const MAX_LOGO_BYTES = 400 * 1024;

export const BusinessSettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { business, license, currentUser, saveBusiness } = useBusiness();
  const [tab, setTab] = useState<'business' | 'team'>('business');
  const [form, setForm] = useState(business);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Team state
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [newUser, setNewUser] = useState({
    username: '',
    full_name: '',
    password: '',
    pin: '',
    role: 'cashier' as UserRole,
  });
  const [teamMsg, setTeamMsg] = useState('');

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    if (isOpen) {
      setForm(business);
      setError('');
      setTeamMsg('');
      if (isAdmin) {
        ApiService.listUsers().then(setUsers).catch(() => {});
      }
    }
  }, [isOpen, business, isAdmin]);

  const pickLogo = (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setError('El logo debe ser PNG o JPG.');
    if (file.size > MAX_LOGO_BYTES) return setError('El logo pesa más de 400 KB.');
    const reader = new FileReader();
    reader.onload = () => {
      setError('');
      setForm((f) => ({ ...f, logo: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!form.name.trim()) return setError('Escribe el nombre de tu negocio.');
    setSaving(true);
    try {
      await saveBusiness(form);
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setTeamMsg('');
    try {
      const created = await ApiService.createUser({
        username: newUser.username.trim(),
        full_name: newUser.full_name.trim(),
        password: newUser.password,
        pin: newUser.pin.trim() || undefined,
        role: newUser.role,
      });
      setUsers((prev) => [...prev, created]);
      setNewUser({ username: '', full_name: '', password: '', pin: '', role: 'cashier' });
      setTeamMsg(`Usuario "${created.username}" agregado.`);
    } catch (err: any) {
      setError(err?.message || 'No se pudo crear el usuario.');
    }
  };

  const handleDeleteUser = async (id: number) => {
    setError('');
    try {
      await ApiService.deleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar.');
    }
  };

  const field = (label: string, key: 'name' | 'slogan' | 'phone' | 'folio_prefix', placeholder: string) => (
    <label style={{ display: 'block', marginBottom: 10, fontSize: '0.82rem', fontWeight: 700 }}>
      {label}
      <input
        className="input"
        style={{ width: '100%', marginTop: 4 }}
        value={String(form[key] || '')}
        placeholder={placeholder}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Configuración del negocio"
      maxWidth="540px"
      footer={
        tab === 'business' && isAdmin ? (
          <Button onClick={save} disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        ) : undefined
      }
    >
      {isAdmin && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
          <button
            type="button"
            onClick={() => setTab('business')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '0.45rem 0.85rem',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: tab === 'business' ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
              color: tab === 'business' ? 'var(--accent-primary)' : 'var(--text-muted)',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <Store size={14} /> Negocio y giro
          </button>
          <button
            type="button"
            onClick={() => setTab('team')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '0.45rem 0.85rem',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: tab === 'team' ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
              color: tab === 'team' ? 'var(--accent-primary)' : 'var(--text-muted)',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <Users size={14} /> Equipo y PINs ({users.length})
          </button>
        </div>
      )}

      {tab === 'business' ? (
        <div>
          {field('Nombre del negocio', 'name', 'Ej: Tacos Don Pepe')}
          {field('Lema o giro', 'slogan', 'Ej: Tacos, burritos y bebidas')}
          {field('WhatsApp para pedidos (10 dígitos)', 'phone', 'Ej: 8112345678')}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              Enfoque operativo
              <select
                className="input"
                style={{ width: '100%', marginTop: 4 }}
                value={form.business_mode || 'fast_food'}
                onChange={(e) => setForm({ ...form, business_mode: e.target.value as BusinessMode })}
              >
                <option value="fast_food">Comida rápida</option>
                <option value="bakery_orders">Repostería / Pedidos</option>
                <option value="cafe">Cafetería / Barra</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              Moneda
              <select
                className="input"
                style={{ width: '100%', marginTop: 4 }}
                value={form.currency || 'MXN'}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              >
                <option value="MXN">MXN</option>
                <option value="USD">USD</option>
                <option value="COP">COP</option>
                <option value="ARS">ARS</option>
                <option value="PEN">PEN</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              Código país WA
              <input
                className="input"
                style={{ width: '100%', marginTop: 4 }}
                value={form.country_code || '52'}
                onChange={(e) => setForm({ ...form, country_code: e.target.value })}
                placeholder="52"
              />
            </label>
          </div>

          {field('Prefijo de folios (2-4 letras)', 'folio_prefix', 'MP')}

          <div style={{ marginBottom: 12, fontSize: '0.82rem', fontWeight: 700 }}>
            Logo (PNG o JPG, máx. 400 KB)
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
              {form.logo && <img src={form.logo} alt="Logo" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover' }} />}
              <input type="file" accept="image/png,image/jpeg" onChange={(e) => pickLogo(e.target.files?.[0])} />
              {form.logo && <button type="button" onClick={() => setForm({ ...form, logo: '' })}>Quitar</button>}
            </div>
          </div>

          {license?.customer && (
            <p style={{ fontSize: '0.78rem', opacity: 0.75, margin: '8px 0 0' }}>
              Licencia de: {license.customer}
              {license.expires ? ` · vence ${license.expires}` : ' · permanente'}
            </p>
          )}
        </div>
      ) : (
        <div>
          <form onSubmit={handleCreateUser} style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 10, background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', marginBottom: 14 }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>Agregar cajero, cocina o administrador</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input className="input" placeholder="Nombre completo" value={newUser.full_name} onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} required />
              <input className="input" placeholder="Usuario (ej. caja1)" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} required minLength={3} />
              <input type="password" className="input" placeholder="Contraseña (mín. 6)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required minLength={6} />
              <input type="password" inputMode="numeric" maxLength={6} className="input" placeholder="PIN rápido (4 dígitos)" value={newUser.pin} onChange={(e) => setNewUser({ ...newUser, pin: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select className="input" style={{ flex: 1 }} value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}>
                <option value="cashier">Cajero (Mostrador, Pedidos, Caja)</option>
                <option value="kitchen">Cocina (Solo Pedidos y Preparación)</option>
                <option value="admin">Administrador (Acceso Total)</option>
              </select>
              <Button type="submit" icon={<UserPlus size={14} />}>Agregar</Button>
            </div>
          </form>

          {teamMsg && <p style={{ color: '#059669', fontSize: '0.82rem', margin: '0 0 8px' }}>{teamMsg}</p>}

          <div style={{ display: 'grid', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
            {users.map((u) => (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.8rem', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--bg-card)' }}>
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {u.full_name} <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>@{u.username}</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Rol: {u.role === 'admin' ? 'Dueño / Admin' : u.role === 'cashier' ? 'Cajero' : 'Cocina'}
                    {u.has_pin ? ' · PIN activo' : ''}
                  </div>
                </div>
                {u.id !== currentUser?.id && (
                  <button type="button" onClick={() => handleDeleteUser(u.id)} style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer' }} title="Eliminar usuario">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <p style={{ color: '#DC2626', fontSize: '0.84rem', marginTop: 8 }}>{error}</p>}
    </Modal>
  );
};
