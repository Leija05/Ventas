import {
  Expense,
  Ingredient,
  CookieProduct,
  CookieSale,
  ReceiptScanResult,
  OverallSummary,
  Promotion,
  PromoCalculationRequest,
  PromoCalculationResult
} from '../lib/types';

// Fechas dinámicas
const todayStr = new Date().toISOString().split('T')[0];
const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
const twoDaysAgo = new Date(Date.now() - 172800000).toISOString().split('T')[0];

export const INITIAL_MOCK_INGREDIENTS: Ingredient[] = [];

// Receta maestra: 16 galletas por tanda
// Costo de ingredientes por tanda: $108.38 MXN ($6.77 por galleta)
// Costo de empaque individual: $2.90 MXN
// Costo total unitario empaquetado: $9.67 MXN
const OREO_RECIPE_INGREDIENTS = [];

export const INITIAL_MOCK_COOKIES: CookieProduct[] = [];

// Ventas registradas combinando Esquema Individual ($35.00) y Esquema Promoción 3 x $90 ($30.00 c/u)
export const INITIAL_MOCK_SALES: CookieSale[] = [];

export const INITIAL_MOCK_EXPENSES: Expense[] = [];

export const MOCK_RECEIPT_SCAN_SAMPLE: ReceiptScanResult = {
  merchant: 'Comercio de ejemplo',
  date: todayStr,
  total_amount: 1687.8,
  subtotal: 1455.0,
  tax: 232.8,
  items: [
    { name: 'Producto de ejemplo', quantity: 1, price: 100.0 },
  ],
  suggested_category: 'Insumos',
  confidence: 0.98,
  raw_text: 'COMERCIO DE EJEMPLO\nFECHA: 2026-10-12\nTOTAL: $1,687.80\n¡GRACIAS POR SU COMPRA!',
};

/**
 * Repositorio Reactivo en Memoria para Modo de Prueba (Demo)
 */
class MockDataRepository {
  private ingredients: Ingredient[] = [...INITIAL_MOCK_INGREDIENTS];
  private cookies: CookieProduct[] = [...INITIAL_MOCK_COOKIES];
  private sales: CookieSale[] = [...INITIAL_MOCK_SALES];
  private expenses: Expense[] = [...INITIAL_MOCK_EXPENSES];

  constructor() {
    this.loadFromStorage();
  }

  private saveToStorage() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('admmoney_mock_ingredients_v2', JSON.stringify(this.ingredients));
      localStorage.setItem('admmoney_mock_cookies_v2', JSON.stringify(this.cookies));
      localStorage.setItem('admmoney_mock_sales_v2', JSON.stringify(this.sales));
      localStorage.setItem('admmoney_mock_expenses_v2', JSON.stringify(this.expenses));
    } catch {
      // ignore
    }
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const ing = localStorage.getItem('admmoney_mock_ingredients_v2');
      const cks = localStorage.getItem('admmoney_mock_cookies_v2');
      const sls = localStorage.getItem('admmoney_mock_sales_v2');
      const exp = localStorage.getItem('admmoney_mock_expenses_v2');

      if (ing) this.ingredients = JSON.parse(ing);
      if (cks) this.cookies = JSON.parse(cks);
      if (sls) this.sales = JSON.parse(sls);
      if (exp) this.expenses = JSON.parse(exp);
    } catch {
      // ignore
    }
  }

  public resetToDefaults() {
    this.ingredients = [...INITIAL_MOCK_INGREDIENTS];
    this.cookies = [...INITIAL_MOCK_COOKIES];
    this.sales = [...INITIAL_MOCK_SALES];
    this.expenses = [...INITIAL_MOCK_EXPENSES];
    this.saveToStorage();
  }

  // --- Expenses ---
  public getExpenses(category?: string, search?: string): Expense[] {
    return this.expenses.filter((e) => {
      const matchesCat = !category || category === 'Todas' || e.category === category;
      const matchesSearch =
        !search ||
        e.title.toLowerCase().includes(search.toLowerCase()) ||
        (e.notes && e.notes.toLowerCase().includes(search.toLowerCase()));
      return matchesCat && matchesSearch;
    });
  }

  public createExpense(data: Partial<Expense>): Expense {
    const newExp: Expense = {
      id: Date.now(),
      title: data.title || 'Nuevo Gasto',
      amount: Number(data.amount) || 0,
      category: data.category || 'Otros Gastos',
      date: data.date || todayStr,
      payment_method: data.payment_method || 'Efectivo',
      notes: data.notes || '',
      receipt_url: data.receipt_url || '',
      created_at: new Date().toISOString(),
    };
    this.expenses = [newExp, ...this.expenses];
    this.saveToStorage();
    return newExp;
  }

  public deleteExpense(id: number): { message: string } {
    this.expenses = this.expenses.filter((e) => e.id !== id);
    this.saveToStorage();
    return { message: 'Gasto eliminado con éxito' };
  }

  // --- Cookies ---
  public getCookies(): CookieProduct[] {
    return [...this.cookies];
  }

  public createCookie(data: Partial<CookieProduct>): CookieProduct {
    const salePrice = Number(data.sale_price) || 35.0;
    const recipeCost = Number(data.recipe_cost) || 9.67;
    const profit = Math.max(0, salePrice - recipeCost);
    const margin = salePrice > 0 ? (profit / salePrice) * 100 : 0;

    const newCookie: CookieProduct = {
      id: Date.now(),
      name: data.name || 'Nueva Galleta',
      description: data.description || '',
      sale_price: salePrice,
      recipe_cost: recipeCost,
      profit_per_unit: Number(profit.toFixed(2)),
      profit_margin_pct: Number(margin.toFixed(2)),
      batch_yield: data.batch_yield || 16,
      ingredients: data.ingredients || OREO_RECIPE_INGREDIENTS,
      image_url:
        data.image_url ||
        'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20120%20120%27%3E%3Crect%20width=%27120%27%20height=%27120%27%20fill=%27%23FFEDD5%27/%3E%3Cpath%20d=%27M25%2062h70a35%2035%200%200%201-70%200z%27%20fill=%27%23F97316%27/%3E%3Crect%20x=%2720%27%20y=%2756%27%20width=%2780%27%20height=%278%27%20rx=%274%27%20fill=%27%23EA580C%27/%3E%3Cpath%20d=%27M50%2044c-6-8%206-10%200-18M64%2044c-6-8%206-10%200-18M78%2044c-6-8%206-10%200-18%27%20stroke=%27%23FDBA74%27%20stroke-width=%274%27%20fill=%27none%27%20stroke-linecap=%27round%27/%3E%3C/svg%3E',
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.cookies = [...this.cookies, newCookie];
    this.saveToStorage();
    return newCookie;
  }

  public deleteCookie(id: number): { message: string } {
    this.cookies = this.cookies.filter((c) => c.id !== id);
    this.saveToStorage();
    return { message: 'Galleta dada de baja' };
  }

  // --- Ingredients ---
  public getIngredients(): Ingredient[] {
    return [...this.ingredients];
  }

  public createIngredient(data: Partial<Ingredient>): Ingredient {
    const pkgCost = Number(data.package_cost) || 0;
    const pkgQty = Number(data.package_quantity) || 1;
    const unitCost = pkgQty > 0 ? pkgCost / pkgQty : 0;

    const newIng: Ingredient = {
      id: Date.now(),
      name: data.name || 'Nuevo Insumo',
      unit: data.unit || 'kg',
      package_cost: pkgCost,
      package_quantity: pkgQty,
      cost_per_unit: Number(unitCost.toFixed(2)),
      stock_quantity: Number(data.stock_quantity) || 0,
      supplier: data.supplier || 'Proveedor Local',
      updated_at: todayStr,
    };
    this.ingredients = [...this.ingredients, newIng];
    this.saveToStorage();
    return newIng;
  }

  public deleteIngredient(id: number): { message: string } {
    this.ingredients = this.ingredients.filter((i) => i.id !== id);
    this.saveToStorage();
    return { message: 'Insumo eliminado' };
  }

  // --- Sales ---
  public getSales(): CookieSale[] {
    return [...this.sales];
  }

  public registerSale(data: {
    cookie_id: number;
    quantity: number;
    unit_price?: number;
    customer_name?: string;
    payment_method?: string;
    notes?: string;
  }): CookieSale {
    const cookie = this.cookies.find((c) => c.id === data.cookie_id);
    const unitCost = cookie?.recipe_cost || 9.67;
    const qty = data.quantity || 1;

    // Detectar si aplica precio de lista o promoción automática 3x$90
    let unitPrice = data.unit_price;
    if (!unitPrice) {
      if (qty % 3 === 0) {
        unitPrice = 30.0; // Promoción 3 x $90 ($30 c/u)
      } else {
        unitPrice = cookie?.sale_price || 35.0;
      }
    }

    const totalRev = unitPrice * qty;
    const totalCst = unitCost * qty;
    const netProfit = totalRev - totalCst;

    const newSale: CookieSale = {
      id: Date.now(),
      cookie_id: data.cookie_id,
      cookie_name: cookie?.name || 'Galleta Artesanal Oreo & Chispas',
      quantity: qty,
      unit_price: unitPrice,
      unit_cost: unitCost,
      total_revenue: Number(totalRev.toFixed(2)),
      total_cost: Number(totalCst.toFixed(2)),
      net_profit: Number(netProfit.toFixed(2)),
      sale_date: todayStr,
      customer_name: data.customer_name || 'Cliente Mostrador',
      payment_method: data.payment_method || 'Efectivo',
      notes:
        data.notes ||
        (qty === 3 && unitPrice === 30.0
          ? 'Promoción 3 x $90.00 MXN'
          : `Venta de ${qty} pzas a $${unitPrice.toFixed(2)} c/u`),
      created_at: new Date().toISOString(),
    };
    this.sales = [newSale, ...this.sales];
    this.saveToStorage();
    return newSale;
  }

  // --- Dynamic Overall Summary Calculation ---
  public getOverallSummary(): OverallSummary {
    const totalAllExpenses = this.expenses.reduce((acc, e) => acc + e.amount, 0);
    const totalPersonalExpenses = this.expenses
      .filter((e) => e.category === 'Hogar y Personales')
      .reduce((acc, e) => acc + e.amount, 0);
    const totalBusinessExpenses = totalAllExpenses - totalPersonalExpenses;

    const totalCookieRevenue = this.sales.reduce((acc, s) => acc + s.total_revenue, 0);
    const totalCookieCost = this.sales.reduce((acc, s) => acc + s.total_cost, 0);
    const netCookieProfit = totalCookieRevenue - totalCookieCost;
    const overallNetBalance = totalCookieRevenue - totalAllExpenses;
    const cookieProfitMarginPct =
      totalCookieRevenue > 0 ? (netCookieProfit / totalCookieRevenue) * 100 : 0;
    const totalCookiesSold = this.sales.reduce((acc, s) => acc + s.quantity, 0);

    // Cookie performance & Ranking
    const cookiePerfMap: Record<
      number,
      {
        cookie_id: number;
        cookie_name: string;
        units_sold: number;
        revenue: number;
        profit: number;
        cost: number;
      }
    > = {};

    this.sales.forEach((s) => {
      if (!cookiePerfMap[s.cookie_id]) {
        cookiePerfMap[s.cookie_id] = {
          cookie_id: s.cookie_id,
          cookie_name: s.cookie_name,
          units_sold: 0,
          revenue: 0,
          profit: 0,
          cost: 0,
        };
      }
      cookiePerfMap[s.cookie_id].units_sold += s.quantity;
      cookiePerfMap[s.cookie_id].revenue += s.total_revenue;
      cookiePerfMap[s.cookie_id].profit += s.net_profit;
      cookiePerfMap[s.cookie_id].cost += s.total_cost;
    });

    const cookiePerformance = Object.values(cookiePerfMap)
      .map((item) => ({
        cookie_id: item.cookie_id,
        cookie_name: item.cookie_name,
        units_sold: item.units_sold,
        revenue: Number(item.revenue.toFixed(2)),
        profit: Number(item.profit.toFixed(2)),
        avg_price: item.units_sold > 0 ? Number((item.revenue / item.units_sold).toFixed(2)) : 0,
        avg_cost: item.units_sold > 0 ? Number((item.cost / item.units_sold).toFixed(2)) : 0,
        margin_pct:
          item.revenue > 0 ? Number(((item.profit / item.revenue) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.units_sold - a.units_sold);

    const topSellingCookie =
      cookiePerformance[0]?.cookie_name ||
      'Galleta Artesanal Oreo & Chispas de Chocolate';

    // Category breakdown
    const catMap: Record<string, { amount: number; count: number }> = {};
    this.expenses.forEach((e) => {
      if (!catMap[e.category]) catMap[e.category] = { amount: 0, count: 0 };
      catMap[e.category].amount += e.amount;
      catMap[e.category].count += 1;
    });

    const categoryBreakdown = Object.entries(catMap).map(([category, val]) => ({
      category,
      amount: Number(val.amount.toFixed(2)),
      count: val.count,
    }));

    // Daily Trend
    const dailyTrend = [
      { date: 'Lun', expenses: 400, cookie_revenue: 350, cookie_profit: 253.3 },
      { date: 'Mar', expenses: 650, cookie_revenue: 540, cookie_profit: 381 },
      { date: 'Mié', expenses: 380, cookie_revenue: 630, cookie_profit: 440 },
      { date: 'Jue', expenses: 890, cookie_revenue: 400, cookie_profit: 280 },
      { date: 'Vie', expenses: 350, cookie_revenue: 720, cookie_profit: 506.6 },
      { date: 'Sáb', expenses: 850, cookie_revenue: 1200, cookie_profit: 850 },
      {
        date: 'Hoy',
        expenses: Number(totalAllExpenses.toFixed(2)),
        cookie_revenue: Number(totalCookieRevenue.toFixed(2)),
        cookie_profit: Number(netCookieProfit.toFixed(2)),
      },
    ];

    return {
      total_personal_expenses: Number(totalPersonalExpenses.toFixed(2)),
      total_business_expenses: Number(totalBusinessExpenses.toFixed(2)),
      total_all_expenses: Number(totalAllExpenses.toFixed(2)),
      total_cookie_revenue: Number(totalCookieRevenue.toFixed(2)),
      total_cookie_cost: Number(totalCookieCost.toFixed(2)),
      net_cookie_profit: Number(netCookieProfit.toFixed(2)),
      overall_net_balance: Number(overallNetBalance.toFixed(2)),
      cookie_profit_margin_pct: Number(cookieProfitMarginPct.toFixed(2)),
      total_cookies_sold: totalCookiesSold,
      top_selling_cookie: topSellingCookie,
      category_breakdown: categoryBreakdown,
      daily_trend: dailyTrend,
      cookie_performance: cookiePerformance,
    };
  }

  // --- Mock OCR Receipt Scanner ---
  public scanReceipt(fileOrName?: string): ReceiptScanResult {
    return {
      ...MOCK_RECEIPT_SCAN_SAMPLE,
      merchant:
        fileOrName && fileOrName.toLowerCase().includes('walmart')
          ? 'Walmart Supercenter'
          : fileOrName && fileOrName.toLowerCase().includes('oxxo')
          ? 'Cadena Comercial OXXO'
          : 'Comercio de ejemplo',
      date: todayStr,
    };
  }

  // --- Mock V2.0 Orders & Baking Pipeline ---
  private mockOrders: any[] = [];

  public getOrders(): any[] {
    return [...this.mockOrders];
  }

  public createOrder(data: any): any {
    const newId = this.mockOrders.length > 0 ? Math.max(...this.mockOrders.map(o => o.id)) + 1 : 1;
    const items = data.items || [];
    const total_amount = items.reduce((acc: number, it: any) => acc + (it.subtotal || it.unit_price * it.quantity), 0);
    const total_cost = items.reduce((acc: number, it: any) => acc + (it.unit_cost * it.quantity), 0);
    const order = {
      ...data,
      id: newId,
      total_amount,
      total_cost,
      net_profit: total_amount - total_cost,
      whatsapp_message: `Hola ${data.customer_name}, tu pedido para el ${data.delivery_date} es por $${total_amount} MXN.`,
      whatsapp_url: `https://wa.me/${(data.customer_phone || '').replace(/\D/g, '')}`,
      stock_deducted: false,
      created_at: new Date().toISOString()
    };
    this.mockOrders.unshift(order);
    return order;
  }

  public updateOrder(id: number, data: any): any {
    const idx = this.mockOrders.findIndex(o => o.id === id);
    if (idx !== -1) {
      this.mockOrders[idx] = { ...this.mockOrders[idx], ...data };
      return this.mockOrders[idx];
    }
    return null;
  }

  public deleteOrder(id: number): boolean {
    const len = this.mockOrders.length;
    this.mockOrders = this.mockOrders.filter(o => o.id !== id);
    return this.mockOrders.length < len;
  }

  public getBakingSheet(): any {
    const active = this.mockOrders.filter(o => ["Pendiente", "En Preparación", "Listo"].includes(o.status));
    const dayMap: Record<string, Record<string, number>> = {};
    const prods = ["Galleta Artesanal Oreo & Chispas de Chocolate", "Chispas Clásicas NY Style", "Nutella Stuffed Bomb"];

    active.forEach(o => {
      if (!dayMap[o.delivery_date]) dayMap[o.delivery_date] = {};
      o.items.forEach((it: any) => {
        dayMap[o.delivery_date][it.product_name] = (dayMap[o.delivery_date][it.product_name] || 0) + it.quantity;
      });
    });

    const days = Object.entries(dayMap).map(([d, pMap]) => ({
      delivery_date: d,
      day_name: new Date(d).toLocaleDateString('es-MX', { weekday: 'long' }),
      quantities_by_product: pMap,
      total_day_units: Object.values(pMap).reduce((a, b) => a + b, 0)
    }));

    return {
      days,
      product_columns: prods,
      grand_totals_by_product: {
        "Galleta Artesanal Oreo & Chispas de Chocolate": 9,
        "Chispas Clásicas NY Style": 18,
        "Nutella Stuffed Bomb": 10
      },
      total_all_units: 37,
      consolidated_ingredients: [
        { ingredient_name: "Mantequilla sin sal", total_required: 309.8, unit: "g", current_stock: 4000, is_sufficient: true },
        { ingredient_name: "Harina de trigo", total_required: 482.0, unit: "g", current_stock: 10000, is_sufficient: true },
        { ingredient_name: "Chispas de chocolate", total_required: 172.1, unit: "g", current_stock: 5000, is_sufficient: true },
        { ingredient_name: "Empaques individuales", total_required: 37, unit: "pza", current_stock: 150, is_sufficient: true }
      ]
    };
  }

  public getBatchScaler(productId: number, targetUnits: number, wastePct: number = 2.0): any {
    const cookie = this.cookies.find(c => c.id === productId) || this.cookies[0];
    const wasteFactor = 1.0 + (wastePct / 100);
    const items = (cookie.ingredients || []).map((ing: any) => {
      const scaled = Number(((ing.quantity / (cookie.batch_yield || 16)) * targetUnits * wasteFactor).toFixed(2));
      const cost = Number(((ing.cost / (cookie.batch_yield || 16)) * targetUnits * wasteFactor).toFixed(2));
      return {
        name: ing.name,
        required_quantity: scaled,
        unit: ing.unit || "g",
        unit_cost: 0.18,
        total_cost: cost,
        stock_available: 500,
        is_sufficient: 500 >= scaled,
        missing_quantity: Math.max(0, scaled - 500)
      };
    });

    const totalCost = items.reduce((a: number, b: any) => a + b.total_cost, 0);
    const rev = (cookie.sale_price || 35) * targetUnits;

    return {
      cookie_id: cookie.id,
      cookie_name: cookie.name,
      target_units: targetUnits,
      waste_pct: wastePct,
      total_raw_weight_g: targetUnits * 75 * wasteFactor,
      items,
      estimated_total_cost: Number(totalCost.toFixed(2)),
      estimated_unit_cost: Number((totalCost / targetUnits).toFixed(2)),
      projected_revenue: rev,
      projected_profit: Number((rev - totalCost).toFixed(2)),
      can_fulfill_from_stock: items.every((i: any) => i.is_sufficient)
    };
  }

  public getProductionCapacity(): any {
    return {
      capacities: this.cookies.map(c => ({
        product_id: c.id,
        product_name: c.name,
        max_producible_units: 48,
        limiting_ingredient: {
          ingredient_name: "Mantequilla sin sal",
          unit: "kg",
          available_stock: 4.0,
          required_per_unit: 0.08,
          max_units_possible: 48
        },
        all_ingredients_healthy: true
      })),
      critical_alerts: [],
      packaging_capacities: [
        { name: "Caja Kraft 6 pzas", stock_quantity: 45, unit: "pza", status: "ok" },
        { name: "Empaque individual", stock_quantity: 150, unit: "pza", status: "ok" }
      ]
    };
  }

  public recordStockPurchase(ingredientId: number, data: any): any {
    const ing = this.ingredients.find(i => i.id === ingredientId);
    if (ing) {
      const prevStock = ing.stock_quantity || 0;
      const prevCost = ing.cost_per_unit || 0;
      const newStock = prevStock + data.quantity;
      const newCpp = newStock > 0 ? (prevStock * prevCost + data.total_cost) / newStock : 0;
      ing.stock_quantity = newStock;
      ing.cost_per_unit = Number(newCpp.toFixed(2));
      return { ...ing };
    }
    return null;
  }

  // --- PROMOCIONES Y COMBOS ---
  private promotions: Promotion[] = [
    {
      id: 1,
      name: "Trío Dulce (3 Galletas x $90)",
      description: "Lleva 3 galletas artesanales de cualquier sabor por un precio especial de $90.",
      promo_type: "combo_fixed_price",
      discount_value: 90.0,
      target_type: "all_products",
      target_product_ids: [],
      min_quantity: 3,
      min_order_amount: 0.0,
      is_active: true,
      badge_text: "3 x $90",
      icon: "cookie",
      color_tag: "#F59E0B"
    },
    {
      id: 2,
      name: "Docena Consentida (15% OFF)",
      description: "15% de descuento al llevar 12 o más galletas para compartir con la familia o equipo.",
      promo_type: "percentage",
      discount_value: 15.0,
      target_type: "all_products",
      target_product_ids: [],
      min_quantity: 12,
      min_order_amount: 0.0,
      is_active: true,
      badge_text: "15% OFF",
      icon: "sparkles",
      color_tag: "#EC4899"
    },
    {
      id: 3,
      name: "Descuento Especial en Carrito ($30 OFF)",
      description: "Descuento directo de $30 MXN en pedidos o compras mayores a $250 MXN.",
      promo_type: "fixed_amount",
      discount_value: 30.0,
      target_type: "order_total",
      target_product_ids: [],
      min_quantity: 1,
      min_order_amount: 250.0,
      is_active: true,
      badge_text: "-$30 MXN",
      icon: "gift",
      color_tag: "#10B981"
    },
    {
      id: 4,
      name: "2x1 en Chispas Clásicas NY",
      description: "Lleva 2 galletas Chispas Clásicas NY y paga solo 1.",
      promo_type: "two_for_one",
      discount_value: 1.0,
      target_type: "specific_products",
      target_product_ids: [2],
      min_quantity: 2,
      min_order_amount: 0.0,
      is_active: true,
      badge_text: "2x1",
      icon: "flame",
      color_tag: "#8B5CF6"
    }
  ];

  public getPromotions(activeOnly: boolean = false): Promotion[] {
    return activeOnly ? this.promotions.filter(p => p.is_active) : [...this.promotions];
  }

  public createPromotion(data: Partial<Promotion>): Promotion {
    const nextId = this.promotions.length > 0 ? Math.max(...this.promotions.map(p => p.id)) + 1 : 1;
    const newPromo: Promotion = {
      id: nextId,
      name: data.name || 'Nueva Promoción',
      description: data.description || '',
      promo_type: data.promo_type || 'percentage',
      discount_value: Number(data.discount_value || 0),
      target_type: data.target_type || 'all_products',
      target_product_ids: data.target_product_ids || [],
      target_category: data.target_category,
      min_quantity: Number(data.min_quantity || 1),
      min_order_amount: Number(data.min_order_amount || 0),
      is_active: data.is_active !== undefined ? data.is_active : true,
      badge_text: data.badge_text || 'PROMO',
      icon: data.icon || 'tag',
      color_tag: data.color_tag || '#F59E0B',
      created_at: new Date().toISOString()
    };
    this.promotions.unshift(newPromo);
    return newPromo;
  }

  public updatePromotion(id: number, data: Partial<Promotion>): Promotion {
    const idx = this.promotions.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Promoción no encontrada');
    this.promotions[idx] = { ...this.promotions[idx], ...data };
    return this.promotions[idx];
  }

  public togglePromotion(id: number): Promotion {
    const promo = this.promotions.find(p => p.id === id);
    if (!promo) throw new Error('Promoción no encontrada');
    promo.is_active = !promo.is_active;
    return { ...promo };
  }

  public deletePromotion(id: number): boolean {
    const idx = this.promotions.findIndex(p => p.id === id);
    if (idx !== -1) {
      this.promotions.splice(idx, 1);
      return true;
    }
    return false;
  }

  public calculatePromotion(req: PromoCalculationRequest): PromoCalculationResult {
    const promo = this.promotions.find(p => p.id === req.promotion_id);
    const subtotal = req.order_subtotal !== undefined
      ? req.order_subtotal
      : req.items.reduce((s, it) => s + (it.unit_price * it.quantity), 0);

    if (!promo || !promo.is_active) {
      return {
        promotion_id: req.promotion_id,
        promotion_name: promo?.name || 'Desconocida',
        is_applicable: false,
        reason: 'La promoción no está activa o no existe',
        original_subtotal: subtotal,
        discount_amount: 0,
        final_total: subtotal
      };
    }

    if (subtotal < promo.min_order_amount) {
      return {
        promotion_id: promo.id,
        promotion_name: promo.name,
        is_applicable: false,
        reason: `Monto mínimo de compra requerido: $${promo.min_order_amount}`,
        original_subtotal: subtotal,
        discount_amount: 0,
        final_total: subtotal
      };
    }

    // Filter applicable items
    const eligibleItems = req.items.filter(it => {
      if (promo.target_type === 'all_products' || promo.target_type === 'order_total') return true;
      if (promo.target_type === 'specific_products') {
        return (promo.target_product_ids || []).includes(it.product_id);
      }
      return true;
    });

    const totalEligibleUnits = eligibleItems.reduce((s, it) => s + it.quantity, 0);

    if (totalEligibleUnits < promo.min_quantity) {
      return {
        promotion_id: promo.id,
        promotion_name: promo.name,
        is_applicable: false,
        reason: `Requiere al menos ${promo.min_quantity} piezas aplicables (tienes ${totalEligibleUnits})`,
        original_subtotal: subtotal,
        discount_amount: 0,
        final_total: subtotal
      };
    }

    let discount = 0;
    if (promo.promo_type === 'combo_fixed_price') {
      const combosCount = Math.floor(totalEligibleUnits / promo.min_quantity);
      if (combosCount > 0) {
        const avgEligiblePrice = totalEligibleUnits > 0
          ? eligibleItems.reduce((s, it) => s + (it.unit_price * it.quantity), 0) / totalEligibleUnits
          : 35;
        const normalComboPrice = avgEligiblePrice * promo.min_quantity;
        const discountPerCombo = Math.max(0, normalComboPrice - promo.discount_value);
        discount = discountPerCombo * combosCount;
      }
    } else if (promo.promo_type === 'percentage') {
      const eligibleSubtotal = promo.target_type === 'order_total' || promo.target_type === 'all_products'
        ? subtotal
        : eligibleItems.reduce((s, it) => s + (it.unit_price * it.quantity), 0);
      discount = eligibleSubtotal * (promo.discount_value / 100);
    } else if (promo.promo_type === 'fixed_amount') {
      discount = Math.min(subtotal, promo.discount_value);
    } else if (promo.promo_type === 'two_for_one') {
      const freeUnits = Math.floor(totalEligibleUnits / 2);
      const minPrice = eligibleItems.length > 0 ? Math.min(...eligibleItems.map(i => i.unit_price)) : 35;
      discount = freeUnits * minPrice;
    }

    discount = Math.round(discount * 100) / 100;
    const finalTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    return {
      promotion_id: promo.id,
      promotion_name: promo.name,
      is_applicable: true,
      original_subtotal: subtotal,
      discount_amount: discount,
      final_total: finalTotal
    };
  }
}

export const mockRepository = new MockDataRepository();

