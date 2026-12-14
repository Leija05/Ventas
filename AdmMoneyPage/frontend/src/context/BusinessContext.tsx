import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { AuthStatus, AuthUser, BusinessMode } from '../lib/types';
import ApiService from '../services/api.service';

export interface Business {
  name: string;
  slogan: string;
  phone: string;
  logo: string;
  business_mode?: BusinessMode;
  currency?: string;
  country_code?: string;
  timezone?: string;
  folio_prefix?: string;
  onboarding_completed?: boolean;
}

export interface LicenseStatus {
  active: boolean;
  install_code: string;
  customer: string | null;
  expires: string | null;
  message: string;
}

const DEFAULT_BUSINESS: Business = {
  name: 'Mi Puesto',
  slogan: 'Comida y antojitos',
  phone: '',
  logo: '',
  business_mode: 'fast_food',
  currency: 'MXN',
  country_code: '52',
  timezone: 'America/Mexico_City',
  folio_prefix: 'MP',
  onboarding_completed: false,
};

interface SetupPayload {
  username: string;
  password: string;
  full_name: string;
  pin?: string;
  business_name?: string;
  business_slogan?: string;
  business_phone?: string;
  business_mode?: BusinessMode;
  currency?: string;
  country_code?: string;
}

interface Ctx {
  business: Business;
  license: LicenseStatus | null;
  licenseError: boolean;
  authStatus: AuthStatus | null;
  currentUser: AuthUser | null;
  authReady: boolean;
  activate: (token: string) => Promise<void>;
  saveBusiness: (data: Partial<Business>) => Promise<void>;
  setupAdmin: (payload: SetupPayload) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  pinLogin: (pin: string) => Promise<void>;
  logout: () => void;
  reload: () => Promise<void>;
}

const BusinessContext = createContext<Ctx | null>(null);

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = ApiService.getAuthToken();
  const res = await fetch(`${APP_CONFIG.API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'No se pudo completar la operación.');
  return body as T;
}

export const BusinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [business, setBusiness] = useState<Business>(DEFAULT_BUSINESS);
  const [license, setLicense] = useState<LicenseStatus | null>(null);
  const [licenseError, setLicenseError] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const reload = useCallback(async () => {
    try {
      const status = await call<LicenseStatus>('/license/status');
      setLicense(status);
      setLicenseError(false);

      if (status.active) {
        const [biz, aStatus] = await Promise.all([
          call<Business>('/business').catch(() => DEFAULT_BUSINESS),
          ApiService.getAuthStatus().catch(() => ({ initialized: false, users_count: 0 })),
        ]);
        setBusiness(biz);
        setAuthStatus(aStatus);

        if (aStatus.initialized && ApiService.getAuthToken()) {
          try {
            const me = await ApiService.getMe();
            setCurrentUser(me);
          } catch {
            ApiService.setAuthToken(null);
            setCurrentUser(null);
          }
        } else {
          setCurrentUser(null);
        }
      }
    } catch {
      setLicenseError(true);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    document.title = `${business.name} — Punto de venta`;
  }, [business.name]);

  const activate = async (token: string) => {
    setLicense(await call<LicenseStatus>('/license/activate', { method: 'POST', body: JSON.stringify({ token }) }));
    await reload();
  };

  const saveBusiness = async (data: Partial<Business>) => {
    setBusiness(await call<Business>('/business', { method: 'PUT', body: JSON.stringify(data) }));
  };

  const setupAdmin = async (payload: SetupPayload) => {
    const res = await ApiService.setupAdmin(payload);
    ApiService.setAuthToken(res.access_token);
    setCurrentUser(res.user);
    setAuthStatus({ initialized: true, users_count: 1 });
    await reload();
  };

  const login = async (username: string, password: string) => {
    const res = await ApiService.login(username, password);
    ApiService.setAuthToken(res.access_token);
    setCurrentUser(res.user);
  };

  const pinLogin = async (pin: string) => {
    const res = await ApiService.pinLogin(pin);
    ApiService.setAuthToken(res.access_token);
    setCurrentUser(res.user);
  };

  const logout = () => {
    ApiService.setAuthToken(null);
    setCurrentUser(null);
  };

  return (
    <BusinessContext.Provider
      value={{
        business,
        license,
        licenseError,
        authStatus,
        currentUser,
        authReady,
        activate,
        saveBusiness,
        setupAdmin,
        login,
        pinLogin,
        logout,
        reload,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
};

export function useBusiness(): Ctx {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness debe usarse dentro de BusinessProvider');
  return ctx;
}
