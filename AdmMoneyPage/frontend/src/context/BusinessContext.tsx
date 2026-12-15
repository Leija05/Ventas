import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { deviceHeaders } from '../lib/deviceKey';
import { APP_CONFIG } from '../config/appConfig';

export interface Business { name: string; slogan: string; phone: string; logo: string; email: string; report_weekly: boolean; report_monthly: boolean }
export interface LicenseStatus { active: boolean; install_code: string; customer: string | null; plan?: string | null; expires: string | null; days_left?: number | null; message: string }

const DEFAULT_BUSINESS: Business = { name: 'Mi Puesto', slogan: 'Comida y antojitos', phone: '', logo: '', email: '', report_weekly: false, report_monthly: false };

interface Ctx {
  business: Business;
  license: LicenseStatus | null;
  licenseError: boolean;
  activate: (token: string) => Promise<void>;
  saveBusiness: (data: Partial<Business>) => Promise<void>;
  reload: () => Promise<void>;
}

const BusinessContext = createContext<Ctx | null>(null);

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo completar la operación.');
  return body as T;
}

export const BusinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [business, setBusiness] = useState<Business>(DEFAULT_BUSINESS);
  const [license, setLicense] = useState<LicenseStatus | null>(null);
  const [licenseError, setLicenseError] = useState(false);

  const reload = useCallback(async () => {
    try {
      const status = await call<LicenseStatus>('/license/status');
      setLicense(status);
      setLicenseError(false);
      if (status.active) setBusiness(await call<Business>('/business'));
    } catch {
      setLicenseError(true);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { document.title = `${business.name} — Punto de venta`; }, [business.name]);

  const activate = async (token: string) => {
    setLicense(await call<LicenseStatus>('/license/activate', { method: 'POST', body: JSON.stringify({ token }) }));
    await reload();
  };

  const saveBusiness = async (data: Partial<Business>) => {
    setBusiness(await call<Business>('/business', { method: 'PUT', body: JSON.stringify(data) }));
  };

  return (
    <BusinessContext.Provider value={{ business, license, licenseError, activate, saveBusiness, reload }}>
      {children}
    </BusinessContext.Provider>
  );
};

export function useBusiness(): Ctx {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness debe usarse dentro de BusinessProvider');
  return ctx;
}
