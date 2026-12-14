import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { CookieProduct, PosCheckoutPayload, Promotion } from '../../lib/types';
import { Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { PAYMENT_METHODS } from '../../lib/constants';
import { useBusiness } from '../../context/BusinessContext';

interface CookieSaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  cookies: CookieProduct[];
  promotions?: Promotion[];
  onCheckout?: (payload: PosCheckoutPayload) => Promise<void>;
  onRegisterSale?: (saleData: {
    cookie_id: number;
    quantity: number;
    unit_price?: number;
    customer_name?: string;
    payment_method?: string;
    notes?: string;
    promotion_id?: number;
    promotion_name?: string;
    discount_amount?: number;
  }) => Promise<void>;
  preselectedCookieId?: number;
}

export const CookieSaleModal: React.FC<CookieSaleModalProps> = ({
  isOpen,
  onClose,
  cookies,
  promotions = [],
  onCheckout,
  onRegisterSale,
  preselectedCookieId,
}) => {
  const { business } = useBusiness();
  const currency = business.currency || 'MXN';
  const [cart, setCart] = useState<Record<number, number>>({});
  const [search, setSearch] = useState('');
  const [selectedPromoId, setSelectedPromoId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState<string>('Cliente Mostrador');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [amountTendered, setAmountTendered] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedPromoId(null);
      setCustomerName('Cliente Mostrador');
      setPaymentMethod(PAYMENT_METHODS[0]);
      setAmountTendered('');
      setNotes('');
      if (preselectedCookieId) {
        setCart({ [preselectedCookieId]: 1 });
      } else {
        setCart({});
      }
    }
  }, [isOpen, preselectedCookieId]);

  const updateQty = (id: number, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([idStr, qty]) => {
        const prod = cookies.find((c) => c.id === Number(idStr));
        return prod ? { product: prod, quantity: qty } : null;
      })
      .filter(Boolean) as Array<{ product: CookieProduct; quantity: number }>;
  }, [cart, cookies]);

  const totalUnits = cartItems.reduce((acc, it) => acc + it.quantity, 0);
  const rawSubtotal = cartItems.reduce((acc, it) => acc + it.product.sale_price * it.quantity, 0);
  const totalCost = cartItems.reduce((acc, it) => acc + (it.product.recipe_cost || 0) * it.quantity, 0);

  const activePromos = promotions.filter((p) => p.is_active);
  const selectedPromo = activePromos.find((p) => p.id === selectedPromoId) || null;

  let discountAmount = 0;
  let isPromoEligible = false;

  if (selectedPromo && totalUnits > 0) {
    if (totalUnits >= selectedPromo.min_quantity && rawSubtotal >= selectedPromo.min_order_amount) {
      isPromoEligible = true;
      const avgPrice = rawSubtotal / totalUnits;
      if (selectedPromo.promo_type === 'combo_fixed_price') {
        const combos = Math.floor(totalUnits / selectedPromo.min_quantity);
        const normalVal = avgPrice * selectedPromo.min_quantity;
        discountAmount = combos * Math.max(0, normalVal - selectedPromo.discount_value);
      } else if (selectedPromo.promo_type === 'percentage') {
        discountAmount = rawSubtotal * (selectedPromo.discount_value / 100);
      } else if (selectedPromo.promo_type === 'fixed_amount') {
        discountAmount = Math.min(rawSubtotal, selectedPromo.discount_value);
      } else if (selectedPromo.promo_type === 'two_for_one') {
        const freeUnits = Math.floor(totalUnits / 2);
        discountAmount = freeUnits * avgPrice;
      }
    }
  }

  discountAmount = Math.round(discountAmount * 100) / 100;
  const totalRevenue = Math.max(0, Math.round((rawSubtotal - discountAmount) * 100) / 100);
  const netProfit = Math.round((totalRevenue - totalCost) * 100) / 100;
  const tenderedNum = Number(amountTendered || 0);
  const changeDue = paymentMethod === 'Efectivo' && tenderedNum > totalRevenue ? tenderedNum - totalRevenue : 0;

  const filteredCookies = cookies.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;

    try {
      setIsSubmitting(true);
      if (onCheckout) {
        await onCheckout({
          items: cartItems.map((it) => ({
            product_id: it.product.id,
            quantity: it.quantity,
            unit_price: it.product.sale_price,
          })),
          customer_name: customerName.trim() || 'Cliente Mostrador',
          payment_method: paymentMethod,
          amount_tendered: tenderedNum > 0 ? tenderedNum : undefined,
          notes: notes.trim(),
          promotion_id: isPromoEligible && selectedPromo ? selectedPromo.id : undefined,
          promotion_name: isPromoEligible && selectedPromo ? selectedPromo.name : undefined,
          discount_amount: isPromoEligible ? discountAmount : 0,
        });
      } else if (onRegisterSale && cartItems[0]) {
        await onRegisterSale({
          cookie_id: cartItems[0].product.id,
          quantity: cartItems[0].quantity,
          unit_price: cartItems[0].product.sale_price,
          customer_name: customerName.trim(),
          payment_method: paymentMethod,
          notes: notes.trim(),
          promotion_id: isPromoEligible ? selectedPromo?.id : undefined,
          promotion_name: isPromoEligible ? selectedPromo?.name : undefined,
          discount_amount: isPromoEligible ? discountAmount : 0,
        });
      }
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cobro en Mostrador (POS)"
      maxWidth="760px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} type="button">
            Cancelar
          </Button>
          <Button
            variant="amber"
            onClick={handleSubmit}
            disabled={isSubmitting || cartItems.length === 0}
            icon={<ShoppingBag size={16} />}
            type="submit"
          >
            {isSubmitting ? 'Cobrando...' : `Cobrar $${totalRevenue.toFixed(2)} ${currency}`}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1rem' }}>
        {/* Buscador y rejilla rápida de productos */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.6rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: 30 }}
                placeholder="Buscar producto para agregar al ticket..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={() => setCart({})}
                style={{ background: 'none', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '0.45rem 0.65rem', cursor: 'pointer', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', fontWeight: 700 }}
              >
                <Trash2 size={13} /> Limpiar
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: '0.55rem', maxHeight: 220, overflowY: 'auto', paddingRight: 4 }}>
            {filteredCookies.map((c) => {
              const qty = cart[c.id] || 0;
              return (
                <div
                  key={c.id}
                  style={{
                    padding: '0.65rem',
                    borderRadius: 10,
                    border: qty > 0 ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: qty > 0 ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-main)' }}>{c.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                      ${c.sale_price.toFixed(2)} {currency}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <button type="button" className="stepper-btn" style={{ width: 28, height: 28 }} onClick={() => updateQty(c.id, -1)}>
                      <Minus size={14} />
                    </button>
                    <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{qty}</span>
                    <button type="button" className="stepper-btn" style={{ width: 28, height: 28 }} onClick={() => updateQty(c.id, 1)}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Promociones rápidas */}
        {activePromos.length > 0 && (
          <div>
            <label className="form-label">Promoción / Descuento</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <button
                type="button"
                onClick={() => setSelectedPromoId(null)}
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: 8,
                  border: selectedPromoId === null ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: selectedPromoId === null ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  color: 'var(--text-main)',
                }}
              >
                Sin promoción
              </button>
              {activePromos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPromoId(p.id)}
                  style={{
                    padding: '0.35rem 0.7rem',
                    borderRadius: 8,
                    border: selectedPromoId === p.id ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: selectedPromoId === p.id ? 'var(--accent-primary-subtle)' : 'var(--bg-tertiary)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: 'var(--text-main)',
                  }}
                >
                  {p.name} ({p.badge_text})
                </button>
              ))}
            </div>
            {selectedPromo && !isPromoEligible && totalUnits > 0 && (
              <div style={{ fontSize: '0.74rem', color: '#DC2626', marginTop: 4 }}>
                Requiere mín. {selectedPromo.min_quantity} pzas y ${selectedPromo.min_order_amount.toFixed(2)} para aplicar.
              </div>
            )}
          </div>
        )}

        {/* Resumen del ticket + pago y cambio */}
        <div
          style={{
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 12,
            padding: '1rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 700 }}>ARTÍCULOS</div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{totalUnits} pzas</div>
            {discountAmount > 0 && (
              <div style={{ fontSize: '0.74rem', color: '#059669', fontWeight: 700 }}>Ahorro: -${discountAmount.toFixed(2)}</div>
            )}
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 700 }}>TOTAL A COBRAR</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--pastel-peach-text)' }}>
              ${totalRevenue.toFixed(2)} {currency}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--pastel-mint-text)', fontWeight: 700 }}>
              Utilidad estimada: +${netProfit.toFixed(2)}
            </div>
          </div>
          {paymentMethod === 'Efectivo' && (
            <div>
              <label style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 700, display: 'block' }}>
                PAGA CON ($)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  style={{ marginTop: 4, padding: '0.35rem 0.5rem', fontWeight: 800 }}
                  placeholder={totalRevenue.toFixed(2)}
                  value={amountTendered}
                  onChange={(e) => setAmountTendered(e.target.value)}
                />
              </label>
              {changeDue > 0 && (
                <div style={{ fontSize: '0.8rem', color: '#0284C7', fontWeight: 800, marginTop: 4 }}>
                  Cambio: ${changeDue.toFixed(2)} {currency}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Cliente</label>
            <input type="text" className="form-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Forma de Pago</label>
            <select className="form-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              {[...PAYMENT_METHODS, 'Tarjeta'].map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Notas</label>
            <input type="text" className="form-input" placeholder="Para llevar, mesa..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      </form>
    </Modal>
  );
};
