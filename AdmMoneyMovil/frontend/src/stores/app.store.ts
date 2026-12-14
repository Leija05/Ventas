import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import * as FileSystem from 'expo-file-system';
import { LayoutAnimation, Platform, UIManager } from 'react-native';
import {
  Expense,
  CookieProduct,
  Ingredient,
  CookieSale,
  Order,
  Promotion,
  OverallSummary,
  Customer,
  ScannedTicket,
  DailySummary,
  DailySummaryProduct
} from '../lib/types';
import { MobileApiService, setApiHost, setMobileAuthToken, LicenseStatus, MobileAuthUser, MobileAuthStatus } from '../services/api';
import { APP_CONFIG } from '../config/appConfig';
import { checkAndSendOrderDeliveryNotification } from '../services/notificationService';
import { triggerSaleCelebration } from './celebration.store';

const customStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      try {
        let val = typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
        if (!val && name === 'mipuesto_mobile_settings_v1' && typeof window !== 'undefined') {
          val = window.localStorage.getItem('admmoney_mobile_settings_v1');
        }
        return val;
      } catch {
        return null;
      }
    }
    try {
      if (!FileSystem.documentDirectory) return null;
      const fileUri = `${FileSystem.documentDirectory}${name}.json`;
      const fileInfo = await FileSystem.getInfoAsync(fileUri);
      if (!fileInfo.exists) {
        if (name === 'mipuesto_mobile_settings_v1') {
          const oldUri = `${FileSystem.documentDirectory}admmoney_mobile_settings_v1.json`;
          const oldInfo = await FileSystem.getInfoAsync(oldUri);
          if (oldInfo.exists) {
            return await FileSystem.readAsStringAsync(oldUri);
          }
        }
        return null;
      }
      return await FileSystem.readAsStringAsync(fileUri);
    } catch (e) {
      console.warn('Storage read error:', e);
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(name, value);
        }
      } catch {}
      return;
    }
    try {
      if (!FileSystem.documentDirectory) return;
      const fileUri = `${FileSystem.documentDirectory}${name}.json`;
      await FileSystem.writeAsStringAsync(fileUri, value);
    } catch (e) {
      console.warn('Storage write error:', e);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(name);
        }
      } catch {}
      return;
    }
    try {
      if (!FileSystem.documentDirectory) return;
      const fileUri = `${FileSystem.documentDirectory}${name}.json`;
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
    } catch (e) {
      console.warn('Storage delete error:', e);
    }
  },
};

interface AppState {
  expenses: Expense[];
  cookies: CookieProduct[];
  ingredients: Ingredient[];
  sales: CookieSale[];
  promotions: Promotion[];
  orders: Order[];
  customers: Customer[];
  scannedTickets: ScannedTicket[];
  summary: OverallSummary | null;
  isOnline: boolean;
  backendUrl: string;
  isLoading: boolean;
  theme: 'light' | 'dark';
  currency: string;
  swipeEnabled: boolean;
  hapticsEnabled: boolean;
  highPrecisionOcr: boolean;
  dailyClosingReminder: boolean;
  stockAlertsEnabled: boolean;
  orderRemindersEnabled: boolean;
  businessName: string;
  businessSlogan: string;
  businessLogo: string;
  license: LicenseStatus | null;
  licenseChecked: boolean;
  authToken: string | null;
  currentUser: MobileAuthUser | null;
  authStatus: MobileAuthStatus | null;
  authChecked: boolean;
  loadLicense: () => Promise<void>;
  activateLicense: (token: string) => Promise<void>;
  loadAuth: () => Promise<void>;
  setupAdmin: (payload: { username: string; password: string; full_name: string; pin?: string; business_name?: string }) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  pinLogin: (pin: string) => Promise<void>;
  logout: () => void;
  loadBusiness: () => Promise<void>;
  ticketFooterText: string;
  privacyMode: boolean;
  autoCategorizeAi: boolean;
  monthlyGoal: number;
  whatsappPhone1: string;
  whatsappPhone2: string;
  whatsappLabel1: string;
  whatsappLabel2: string;
  defaultQrPhone: 'phone1' | 'phone2';

  setCurrency: (currency: string) => void;
  setSwipeEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setHighPrecisionOcr: (enabled: boolean) => void;
  setDailyClosingReminder: (enabled: boolean) => void;
  setStockAlertsEnabled: (enabled: boolean) => void;
  setOrderRemindersEnabled: (enabled: boolean) => void;
  setBusinessName: (name: string) => void;
  setTicketFooterText: (text: string) => void;
  setPrivacyMode: (enabled: boolean) => void;
  setAutoCategorizeAi: (enabled: boolean) => void;
  setMonthlyGoal: (goal: number) => void;
  setWhatsappPhone1: (phone: string) => void;
  setWhatsappPhone2: (phone: string) => void;
  setWhatsappLabel1: (label: string) => void;
  setWhatsappLabel2: (label: string) => void;
  setDefaultQrPhone: (choice: 'phone1' | 'phone2') => void;
  saveWhatsAppSettings: (settings: {
    phone1: string;
    phone2: string;
    label1?: string;
    label2?: string;
    defaultQrPhone?: 'phone1' | 'phone2';
  }) => void;

  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  setBackendUrl: (url: string) => void;
  checkConnection: () => Promise<boolean>;
  loadAllData: () => Promise<void>;
  addExpense: (data: Partial<Expense>) => Promise<Expense>;
  updateExpense: (id: number, data: Partial<Expense>) => Promise<Expense>;
  deleteExpense: (id: number) => Promise<void>;
  addCookieSale: (data: {
    cookie_id: number;
    quantity: number;
    unit_price?: number;
    customer_name?: string;
    payment_method?: string;
    notes?: string;
    promotion_id?: number;
    promotion_name?: string;
    discount_amount?: number;
    order_id?: number;
    sale_date?: string;
  }) => Promise<CookieSale>;
  deleteCookieSale: (id: number) => Promise<void>;
  updateCookieSale: (id: number, data: Partial<CookieSale>) => Promise<CookieSale>;
  addCookieProduct: (data: Partial<CookieProduct>) => Promise<CookieProduct>;
  updateCookieProduct: (id: number, data: Partial<CookieProduct>) => Promise<CookieProduct>;
  deleteCookieProduct: (id: number) => Promise<void>;
  bakeCookieBatch: (cookieId: number, batches?: number) => Promise<any>;
  adjustCookieStock: (cookieId: number, newStock: number) => Promise<void>;
  addIngredient: (data: Partial<Ingredient>) => Promise<Ingredient>;
  updateIngredient: (id: number, data: Partial<Ingredient>) => Promise<Ingredient>;
  deleteIngredient: (id: number) => Promise<void>;
  addPromotion: (data: Partial<Promotion>) => Promise<Promotion>;
  updatePromotion: (id: number, data: Partial<Promotion>) => Promise<Promotion>;
  togglePromotion: (id: number) => Promise<Promotion>;
  deletePromotion: (id: number) => Promise<void>;
  addOrder: (data: Partial<Order>) => Promise<Order>;
  updateOrder: (id: number, data: Partial<Order>) => Promise<Order>;
  deleteOrder: (id: number) => Promise<void>;
  addCustomer: (data: Partial<Customer>) => Promise<Customer>;
  deleteCustomer: (id: number) => Promise<void>;
  addScannedTicket: (ticket: ScannedTicket) => void;
  deleteScannedTicket: (id: string | number) => void;
  updateScannedTicket: (id: string | number, data: Partial<ScannedTicket>) => void;
  computeDailySummary: (dateStr?: string) => DailySummary;
  fetchDailySummary: (dateStr?: string) => Promise<DailySummary>;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
  expenses: [],
  cookies: [],
  ingredients: [],
  sales: [],
  promotions: [],
  orders: [],
  customers: [],
  scannedTickets: [],
  summary: null,
  isOnline: false,
  backendUrl: APP_CONFIG.DEFAULT_API_HOST,
  isLoading: false,
  theme: 'light',
  currency: 'MXN',
  swipeEnabled: true,
  hapticsEnabled: true,
  highPrecisionOcr: true,
  dailyClosingReminder: true,
  stockAlertsEnabled: true,
  orderRemindersEnabled: true,
  businessName: 'Mi Puesto',
  businessSlogan: 'Comida y antojitos',
  businessLogo: '',
  license: null,
  licenseChecked: false,
  authToken: null,
  currentUser: null,
  authStatus: null,
  authChecked: false,
  ticketFooterText: '¡Gracias por tu compra, vuelve pronto!',

  loadLicense: async () => {
    try {
      const license = await MobileApiService.getLicenseStatus();
      set({ license, licenseChecked: true });
      if (license.active) {
        await get().loadBusiness();
        await get().loadAuth();
      } else {
        set({ authChecked: true });
      }
    } catch {
      set({ licenseChecked: true, authChecked: true });
    }
  },
  activateLicense: async (token: string) => {
    const license = await MobileApiService.activateLicense(token);
    set({ license });
    await get().loadBusiness();
    await get().loadAuth();
  },
  loadAuth: async () => {
    try {
      const status = await MobileApiService.getAuthStatus();
      set({ authStatus: status });
      const existingToken = get().authToken;
      if (status.initialized && existingToken) {
        setMobileAuthToken(existingToken);
        try {
          const me = await MobileApiService.getMe();
          set({ currentUser: me, authChecked: true });
          return;
        } catch {
          setMobileAuthToken(null);
          set({ authToken: null, currentUser: null, authChecked: true });
          return;
        }
      }
      set({ currentUser: null, authChecked: true });
    } catch {
      set({ authChecked: true });
    }
  },
  setupAdmin: async (payload) => {
    const res = await MobileApiService.setupAdmin(payload);
    setMobileAuthToken(res.access_token);
    set({
      authToken: res.access_token,
      currentUser: res.user,
      authStatus: { initialized: true, users_count: 1 },
      authChecked: true,
    });
    await get().loadBusiness();
  },
  login: async (username, password) => {
    const res = await MobileApiService.login(username, password);
    setMobileAuthToken(res.access_token);
    set({ authToken: res.access_token, currentUser: res.user, authChecked: true });
  },
  pinLogin: async (pin) => {
    const res = await MobileApiService.pinLogin(pin);
    setMobileAuthToken(res.access_token);
    set({ authToken: res.access_token, currentUser: res.user, authChecked: true });
  },
  logout: () => {
    setMobileAuthToken(null);
    set({ authToken: null, currentUser: null });
  },
  loadBusiness: async () => {
    try {
      const b = await MobileApiService.getBusiness();
      set({ businessName: b.name, businessSlogan: b.slogan, businessLogo: b.logo, currency: b.currency || 'MXN' });
    } catch {
      // se conserva lo último guardado en el teléfono
    }
  },
  privacyMode: false,
  autoCategorizeAi: true,
  monthlyGoal: 15000,
  whatsappPhone1: '',
  whatsappPhone2: '',
  whatsappLabel1: 'Pedidos Línea 1',
  whatsappLabel2: 'Pedidos Línea 2',
  defaultQrPhone: 'phone1',

  setCurrency: (currency: string) => set({ currency }),
  setSwipeEnabled: (swipeEnabled: boolean) => set({ swipeEnabled }),
  setHapticsEnabled: (hapticsEnabled: boolean) => set({ hapticsEnabled }),
  setHighPrecisionOcr: (highPrecisionOcr: boolean) => set({ highPrecisionOcr }),
  setDailyClosingReminder: (dailyClosingReminder: boolean) => set({ dailyClosingReminder }),
  setStockAlertsEnabled: (stockAlertsEnabled: boolean) => set({ stockAlertsEnabled }),
  setOrderRemindersEnabled: (orderRemindersEnabled: boolean) => {
    set({ orderRemindersEnabled });
    if (orderRemindersEnabled) {
      checkAndSendOrderDeliveryNotification(get().orders, true).catch(() => {});
    }
  },
  setBusinessName: (businessName: string) => {
    set({ businessName });
    if (businessName.trim()) MobileApiService.saveBusiness({ name: businessName.trim() }).catch(() => {});
  },
  setTicketFooterText: (ticketFooterText: string) => set({ ticketFooterText }),
  setPrivacyMode: (privacyMode: boolean) => set({ privacyMode }),
  setAutoCategorizeAi: (autoCategorizeAi: boolean) => set({ autoCategorizeAi }),
  setMonthlyGoal: (monthlyGoal: number) => set({ monthlyGoal }),
  setWhatsappPhone1: (whatsappPhone1: string) => set({ whatsappPhone1 }),
  setWhatsappPhone2: (whatsappPhone2: string) => set({ whatsappPhone2 }),
  setWhatsappLabel1: (whatsappLabel1: string) => set({ whatsappLabel1 }),
  setWhatsappLabel2: (whatsappLabel2: string) => set({ whatsappLabel2 }),
  setDefaultQrPhone: (defaultQrPhone: 'phone1' | 'phone2') => set({ defaultQrPhone }),
  saveWhatsAppSettings: ({ phone1, phone2, label1, label2, defaultQrPhone }) => {
    set((state) => ({
      whatsappPhone1: phone1.trim(),
      whatsappPhone2: phone2.trim(),
      whatsappLabel1: label1 && label1.trim() ? label1.trim() : (state.whatsappLabel1 || 'Pedidos Línea 1'),
      whatsappLabel2: label2 && label2.trim() ? label2.trim() : (state.whatsappLabel2 || 'Pedidos Línea 2'),
      defaultQrPhone: defaultQrPhone || state.defaultQrPhone || 'phone1',
    }));
  },

  setTheme: (theme: 'light' | 'dark') => {
    try {
      if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
        UIManager.setLayoutAnimationEnabledExperimental(true);
      }
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
    set({ theme });
  },
  toggleTheme: () => {
    try {
      if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
        UIManager.setLayoutAnimationEnabledExperimental(true);
      }
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    } catch {}
    set((state) => ({ theme: state.theme === 'light' ? 'dark' : 'light' }));
  },

  setBackendUrl: (url: string) => {
    setApiHost(url);
    set({ backendUrl: url });
    get().checkConnection();
  },

  checkConnection: async () => {
    const online = await MobileApiService.checkHealth();
    set({ isOnline: online });
    return online;
  },

  loadAllData: async () => {
    set({ isLoading: true });
    try {
      const online = await get().checkConnection();
      if (online) {
        const [exp, cks, ings, sls, summ, prms, ords, custs] = await Promise.all([
          MobileApiService.getExpenses().catch(() => []),
          MobileApiService.getCookies().catch(() => []),
          MobileApiService.getIngredients().catch(() => []),
          MobileApiService.getSales().catch(() => []),
          MobileApiService.getSummary().catch(() => null),
          MobileApiService.getPromotions().catch(() => []),
          MobileApiService.getOrders().catch(() => []),
          MobileApiService.getCustomers().catch(() => []),
        ]);

        set({
          expenses: exp || [],
          cookies: cks || [],
          ingredients: ings || [],
          sales: sls || [],
          summary: summ || null,
          promotions: prms || [],
          orders: ords || [],
          customers: custs || [],
          isOnline: true,
        });

        if (ords && ords.length > 0) {
          checkAndSendOrderDeliveryNotification(ords, get().orderRemindersEnabled).catch(() => {});
        }
      } else {
        set({ isOnline: false });
      }
    } catch (err) {
      console.warn('Store load error:', err);
      set({ isOnline: false });
    } finally {
      set({ isLoading: false });
    }
  },

  addExpense: async (data: Partial<Expense>) => {
    const created = await MobileApiService.createExpense(data);
    set((state) => ({ expenses: [created, ...state.expenses] }));
    get().loadAllData();
    return created;
  },

  updateExpense: async (id: number, data: Partial<Expense>) => {
    const updated = await MobileApiService.updateExpense(id, data);
    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === id ? updated : e)),
    }));
    get().loadAllData();
    return updated;
  },

  deleteExpense: async (id: number) => {
    await MobileApiService.deleteExpense(id);
    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== id),
    }));
    get().loadAllData();
  },

  addCookieSale: async (data) => {
    const created = await MobileApiService.registerSale(data);
    set((state) => ({ sales: [created, ...state.sales] }));
    get().loadAllData();
    triggerSaleCelebration(created.total_revenue, '¡Venta Registrada!', `${data.quantity} productos cobrados exitosamente`);
    return created;
  },

  deleteCookieSale: async (id: number) => {
    await MobileApiService.deleteSale(id);
    set((state) => ({ sales: state.sales.filter((s) => s.id !== id) }));
    get().loadAllData();
  },

  updateCookieSale: async (id: number, data: Partial<CookieSale>) => {
    const updated = await MobileApiService.updateSale(id, data);
    set((state) => ({
      sales: state.sales.map((s) => (s.id === id ? updated : s)),
    }));
    get().loadAllData();
    return updated;
  },

  addCookieProduct: async (data: Partial<CookieProduct>) => {
    const created = await MobileApiService.createCookie(data);
    set((state) => ({ cookies: [...state.cookies, created] }));
    get().loadAllData();
    return created;
  },

  updateCookieProduct: async (id: number, data: Partial<CookieProduct>) => {
    const updated = await MobileApiService.updateCookie(id, data);
    set((state) => ({
      cookies: state.cookies.map((c) => (c.id === id ? updated : c)),
    }));
    get().loadAllData();
    return updated;
  },

  deleteCookieProduct: async (id: number) => {
    await MobileApiService.deleteCookie(id);
    set((state) => ({ cookies: state.cookies.filter((c) => c.id !== id) }));
    get().loadAllData();
  },

  bakeCookieBatch: async (cookieId: number, batches: number = 1) => {
    try {
      const res = await MobileApiService.bakeCookieBatch(cookieId, batches);
      set((state) => ({
        cookies: state.cookies.map((c) =>
          c.id === cookieId ? { ...c, stock_vitrina: res.new_stock_vitrina } : c
        ),
      }));
      MobileApiService.getIngredients()
        .then((ings) => set({ ingredients: ings }))
        .catch(() => {});
      return res;
    } catch {
      set((state) => {
        const target = state.cookies.find((c) => c.id === cookieId);
        const yieldCount = target?.batch_yield || 10;
        const add = batches * yieldCount;
        return {
          cookies: state.cookies.map((c) =>
            c.id === cookieId ? { ...c, stock_vitrina: (c.stock_vitrina || 0) + add } : c
          ),
        };
      });
      return { units_added: batches * 10, new_stock_vitrina: 10 };
    }
  },

  adjustCookieStock: async (cookieId: number, newStock: number) => {
    try {
      await MobileApiService.adjustCookieStock(cookieId, newStock);
    } catch {}
    set((state) => ({
      cookies: state.cookies.map((c) =>
        c.id === cookieId ? { ...c, stock_vitrina: newStock } : c
      ),
    }));
  },

  addIngredient: async (data: Partial<Ingredient>) => {
    const created = await MobileApiService.createIngredient(data);
    set((state) => ({ ingredients: [...state.ingredients, created] }));
    get().loadAllData();
    return created;
  },

  updateIngredient: async (id: number, data: Partial<Ingredient>) => {
    const updated = await MobileApiService.updateIngredient(id, data);
    set((state) => ({
      ingredients: state.ingredients.map((i) => (i.id === id ? updated : i)),
    }));
    get().loadAllData();
    return updated;
  },

  deleteIngredient: async (id: number) => {
    await MobileApiService.deleteIngredient(id);
    set((state) => ({ ingredients: state.ingredients.filter((i) => i.id !== id) }));
    get().loadAllData();
  },

  addPromotion: async (data: Partial<Promotion>) => {
    const created = await MobileApiService.createPromotion(data);
    set((state) => ({ promotions: [created, ...state.promotions] }));
    get().loadAllData();
    return created;
  },

  updatePromotion: async (id: number, data: Partial<Promotion>) => {
    const updated = await MobileApiService.updatePromotion(id, data);
    set((state) => ({
      promotions: state.promotions.map((p) => (p.id === id ? updated : p)),
    }));
    get().loadAllData();
    return updated;
  },

  togglePromotion: async (id: number) => {
    const updated = await MobileApiService.togglePromotion(id);
    set((state) => ({
      promotions: state.promotions.map((p) => (p.id === id ? updated : p)),
    }));
    get().loadAllData();
    return updated;
  },

  deletePromotion: async (id: number) => {
    await MobileApiService.deletePromotion(id);
    set((state) => ({ promotions: state.promotions.filter((p) => p.id !== id) }));
    get().loadAllData();
  },

  addOrder: async (data: Partial<Order>) => {
    const created = await MobileApiService.createOrder(data);
    set((state) => ({ orders: [created, ...state.orders] }));
    await get().loadAllData();
    if (data.payment_status === 'Pagado') {
      triggerSaleCelebration(created.total_amount, '¡Pedido Pagado!', `Cobraste el pedido de ${created.customer_name}`);
    }
    return created;
  },

  updateOrder: async (id: number, data: Partial<Order>) => {
    const updated = await MobileApiService.updateOrder(id, data);
    set((state) => ({
      orders: state.orders.map((o) => (o.id === id ? updated : o)),
    }));
    await get().loadAllData();
    if (data.payment_status === 'Pagado') {
      triggerSaleCelebration(updated.total_amount, '¡Pedido Pagado!', `Cobraste el pedido de ${updated.customer_name}`);
    }
    return updated;
  },

  deleteOrder: async (id: number) => {
    await MobileApiService.deleteOrder(id);
    set((state) => ({
      orders: state.orders.filter((o) => o.id !== id),
      sales: state.sales.filter((s) => (s as any).order_id !== id && (!s.notes || !s.notes.includes(`Pedido #${id}`))),
    }));
    await get().loadAllData();
  },

  addCustomer: async (data: Partial<Customer>) => {
    try {
      const created = await MobileApiService.createCustomer(data);
      set((state) => {
        const filtered = state.customers.filter((c) => c.name.toLowerCase() !== (data.name || '').toLowerCase());
        return { customers: [created, ...filtered] };
      });
      return created;
    } catch (err) {
      const fallback: Customer = {
        id: Date.now(),
        name: data.name || '',
        phone: data.phone || '',
        notes: data.notes || '',
        total_orders: 1,
        created_at: new Date().toISOString(),
      };
      set((state) => {
        const filtered = state.customers.filter((c) => c.name.toLowerCase() !== (data.name || '').toLowerCase());
        return { customers: [fallback, ...filtered] };
      });
      return fallback;
    }
  },

  deleteCustomer: async (id: number) => {
    try {
      await MobileApiService.deleteCustomer(id);
    } catch (e) {
      // Ignore
    }
    set((state) => ({ customers: state.customers.filter((c) => c.id !== id) }));
  },

  addScannedTicket: (ticket: ScannedTicket) => {
    set((state) => {
      const exists = state.scannedTickets.some((t) => t.id === ticket.id || (t.uri && t.uri === ticket.uri));
      if (exists) return state;
      return { scannedTickets: [ticket, ...state.scannedTickets] };
    });
  },

  deleteScannedTicket: (id: string | number) => {
    const sId = String(id);
    set((state) => ({
      scannedTickets: state.scannedTickets.filter((t) => String(t.id) !== sId && `exp-${t.id}` !== sId),
    }));
  },

  updateScannedTicket: (id: string | number, data: Partial<ScannedTicket>) => {
    const sId = String(id);
    set((state) => ({
      scannedTickets: state.scannedTickets.map((t) =>
        String(t.id) === sId || `exp-${t.id}` === sId ? { ...t, ...data } : t
      ),
    }));
  },

  computeDailySummary: (dateStr?: string) => {
    const targetDate = dateStr || new Date().toISOString().split('T')[0];
    const { sales, expenses } = get();

    const daySales = sales.filter((s) => s.sale_date === targetDate);
    const dayExpenses = expenses.filter((e) => e.date === targetDate);

    if (daySales.length === 0) {
      const expensesTotal = dayExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);
      const expensesCash = dayExpenses
        .filter((e) => (e.payment_method || '').toLowerCase().includes('efectivo'))
        .reduce((acc, e) => acc + (e.amount || 0), 0);

      return {
        has_sales: false,
        date: targetDate,
        sales_count: 0,
        total_units_sold: 0,
        total_revenue: 0,
        total_cost: 0,
        net_profit: 0,
        profit_margin_pct: 0,
        average_ticket: 0,
        cash_total: 0,
        transfer_total: 0,
        expenses_total: Math.round(expensesTotal * 100) / 100,
        expenses_cash: Math.round(expensesCash * 100) / 100,
        cash_balance: 0,
        net_balance_day: 0,
        products: [],
        sales: [],
      };
    }

    const totalUnitsSold = daySales.reduce((acc, s) => acc + (s.quantity || 0), 0);
    const totalRevenue = daySales.reduce((acc, s) => acc + (s.total_revenue || 0), 0);
    const totalCost = daySales.reduce((acc, s) => acc + (s.total_cost || 0), 0);
    const netProfit = daySales.reduce((acc, s) => acc + (s.net_profit || 0), 0);
    const profitMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    const averageTicket = daySales.length > 0 ? totalRevenue / daySales.length : 0;

    const cashTotal = daySales
      .filter((s) => (s.payment_method || '').toLowerCase().includes('efectivo'))
      .reduce((acc, s) => acc + (s.total_revenue || 0), 0);

    const transferTotal = daySales
      .filter((s) => !(s.payment_method || '').toLowerCase().includes('efectivo'))
      .reduce((acc, s) => acc + (s.total_revenue || 0), 0);

    const expensesTotal = dayExpenses.reduce((acc, e) => acc + (e.amount || 0), 0);
    const expensesCash = dayExpenses
      .filter((e) => (e.payment_method || '').toLowerCase().includes('efectivo'))
      .reduce((acc, e) => acc + (e.amount || 0), 0);

    const cashBalance = cashTotal - expensesCash;
    const netBalanceDay = totalRevenue - expensesTotal;

    const prodMap: Record<string, DailySummaryProduct> = {};
    for (const s of daySales) {
      const name = s.cookie_name || 'Producto';
      if (!prodMap[name]) {
        prodMap[name] = { name, quantity: 0, revenue: 0, profit: 0 };
      }
      prodMap[name].quantity += s.quantity || 0;
      prodMap[name].revenue += s.total_revenue || 0;
      prodMap[name].profit += s.net_profit || 0;
    }

    const products = Object.values(prodMap).sort((a, b) => b.quantity - a.quantity);

    return {
      has_sales: true,
      date: targetDate,
      sales_count: daySales.length,
      total_units_sold: totalUnitsSold,
      total_revenue: Math.round(totalRevenue * 100) / 100,
      total_cost: Math.round(totalCost * 100) / 100,
      net_profit: Math.round(netProfit * 100) / 100,
      profit_margin_pct: Math.round(profitMarginPct * 10) / 10,
      average_ticket: Math.round(averageTicket * 100) / 100,
      cash_total: Math.round(cashTotal * 100) / 100,
      transfer_total: Math.round(transferTotal * 100) / 100,
      expenses_total: Math.round(expensesTotal * 100) / 100,
      expenses_cash: Math.round(expensesCash * 100) / 100,
      cash_balance: Math.round(cashBalance * 100) / 100,
      net_balance_day: Math.round(netBalanceDay * 100) / 100,
      products,
      sales: daySales,
    };
  },

  fetchDailySummary: async (dateStr?: string) => {
    try {
      if (get().isOnline) {
        return await MobileApiService.getDailySummary(dateStr);
      }
    } catch (e) {
      console.warn('Failed to fetch remote daily summary, falling back to local computation:', e);
    }
    return get().computeDailySummary(dateStr);
  },
    }),
    {
      name: 'mipuesto_mobile_settings_v1',
      storage: createJSONStorage(() => customStorage),
      partialize: (state) => ({
        theme: state.theme,
        currency: state.currency,
        swipeEnabled: state.swipeEnabled,
        hapticsEnabled: state.hapticsEnabled,
        highPrecisionOcr: state.highPrecisionOcr,
        dailyClosingReminder: state.dailyClosingReminder,
        stockAlertsEnabled: state.stockAlertsEnabled,
        businessName: state.businessName,
        businessSlogan: state.businessSlogan,
        businessLogo: state.businessLogo,
        ticketFooterText: state.ticketFooterText,
        privacyMode: state.privacyMode,
        autoCategorizeAi: state.autoCategorizeAi,
        scannedTickets: state.scannedTickets,
        backendUrl: state.backendUrl,
        authToken: state.authToken,
        monthlyGoal: state.monthlyGoal,
        whatsappPhone1: state.whatsappPhone1,
        whatsappPhone2: state.whatsappPhone2,
        whatsappLabel1: state.whatsappLabel1,
        whatsappLabel2: state.whatsappLabel2,
        defaultQrPhone: state.defaultQrPhone,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.authToken) {
          setMobileAuthToken(state.authToken);
        }
        const envUrl = process.env.EXPO_PUBLIC_API_URL;
        if (Platform.OS === 'web' && envUrl) {
          setApiHost(envUrl);
        } else if (state?.backendUrl) {
          setApiHost(state.backendUrl);
        }
      },
    }
  )
);
