import { APP_CONFIG } from '../../config/appConfig';
import { deviceHeaders } from '../../lib/deviceKey';

export interface PlanInfo { id: string; name: string; duration: string; price: number; card: boolean }
export interface PlansResponse { plans: PlanInfo[]; card_enabled: boolean; whatsapp: string; currency: string; transfer_info?: string }
export interface Order { id: string; plan: string; amount: number; method: 'whatsapp' | 'tarjeta'; status: 'pendiente' | 'pagado' | 'entregado'; whatsapp_url: string; token?: string; checkout_url?: string }

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...deviceHeaders() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo completar la operación.');
  return body as T;
}

export const FALLBACK_PLANS: PlanInfo[] = [
  { id: 'demo', name: 'Demo', duration: '7 días', price: 0, card: false },
  { id: 'trimestral', name: 'Trimestral', duration: '3 meses', price: 450, card: false },
  { id: 'semestral', name: 'Semestral', duration: '6 meses', price: 800, card: false },
  { id: 'anual', name: 'Anual', duration: '12 meses', price: 1400, card: false },
  { id: 'permanente', name: 'Permanente', duration: 'Para siempre', price: 3500, card: false },
];

export const fetchPlans = () => call<PlansResponse>('/license/plans');
export const createOrder = (plan: string, method: 'whatsapp' | 'tarjeta', name: string) =>
  call<Order>('/license/orders', { method: 'POST', body: JSON.stringify({ plan, method, name, return_url: window.location.origin + window.location.pathname }) });
export const getOrder = (id: string, sync = false) => call<Order>(`/license/orders/${id}${sync ? '?sync=true' : ''}`);

export const priceLabel = (p: PlanInfo) => (p.price > 0 ? `$${p.price.toLocaleString('es-MX')} MXN` : 'Gratis');

const KEY = 'mp-order';
export const savedOrder = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const saveOrder = (id: string | null) => { try { id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY); } catch { /* sin storage */ } };
