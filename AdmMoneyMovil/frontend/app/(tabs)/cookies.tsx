import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  Alert,
  Image,
  Platform,
  Animated,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, useThemeColors, radii, spacing, gradients } from '../../src/theme';
import { CookieCard } from '../../src/components/cookies/CookieCard';
import { CookieRecipeDetailModal } from '../../src/components/cookies/CookieRecipeDetailModal';
import { SaleDetailModal } from '../../src/components/cookies/SaleDetailModal';
import { SaleQuickActionsSheet } from '../../src/components/cookies/SaleQuickActionsSheet';
import { EditSaleModal } from '../../src/components/cookies/EditSaleModal';
import { WhatsAppTicketModal } from '../../src/components/ui/WhatsAppTicketModal';
import { CookieModal } from '../../src/components/cookies/CookieModal';
import { AddIngredientModal } from '../../src/components/cookies/AddIngredientModal';
import { AddPromotionModal } from '../../src/components/cookies/AddPromotionModal';
import { QuickCounterSaleModal, CounterSaleSubmission } from '../../src/components/cookies/QuickCounterSaleModal';
import { AdjustVitrinaModal } from '../../src/components/cookies/AdjustVitrinaModal';
import { DoubleBezelCard } from '../../src/components/ui/DoubleBezelCard';
import { Badge } from '../../src/components/ui/Badge';
import { Button } from '../../src/components/ui/Button';
import { BackendHeartbeat } from '../../src/components/ui/BackendHeartbeat';
import { SwipeTabWrapper } from '../../src/components/ui/SwipeTabWrapper';
import { AmbientBackdrop } from '../../src/components/ui/AmbientBackdrop';
import { useAppStore } from '../../src/stores/app.store';
import { CookieProduct, CookieSale, Ingredient, Promotion } from '../../src/lib/types';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { confirmAction } from '../../src/stores/confirmation.store';

const PAYMENT_METHODS = ['Efectivo', 'Transferencia'];

export default function CookiesScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const {
    cookies,
    sales,
    ingredients,
    promotions,
    togglePromotion,
    deletePromotion,
    addPromotion,
    updatePromotion,
    addCookieSale,
    updateCookieSale,
    deleteCookieSale,
    addCookieProduct,
    updateCookieProduct,
    deleteCookieProduct,
    addIngredient,
    updateIngredient,
    deleteIngredient,
    adjustCookieStock,
    loadAllData,
    isLoading,
    isOnline,
    theme,
    toggleTheme,
    stockAlertsEnabled,
    currency,
    privacyMode,
  } = useAppStore();
  const businessName = useAppStore((state) => state.businessName) || 'Mi Puesto';

  const { width: screenWidth } = useWindowDimensions();
  const isNarrowScreen = screenWidth < 380;
  const isVeryNarrow = screenWidth < 340;

  const [subTab, setSubTab] = useState<'catalog' | 'ingredients' | 'sales' | 'promotions'>('catalog');

  // Modals state
  const [inspectedCookie, setInspectedCookie] = useState<CookieProduct | null>(null);
  const [actionSheetCookie, setActionSheetCookie] = useState<CookieProduct | null>(null);
  const actionSheetTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (actionSheetCookie) {
      actionSheetTranslateY.setValue(0);
    }
  }, [actionSheetCookie]);

  const actionSheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gestureState) => {
        return gestureState.dy > 5 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.2;
      },
      onPanResponderMove: (_evt, gestureState) => {
        if (gestureState.dy > 0) {
          actionSheetTranslateY.setValue(gestureState.dy);
        } else {
          actionSheetTranslateY.setValue(gestureState.dy * 0.15);
        }
      },
      onPanResponderRelease: (_evt, gestureState) => {
        if (gestureState.dy > 80 || (gestureState.dy > 25 && gestureState.vy > 0.35)) {
          Animated.timing(actionSheetTranslateY, {
            toValue: 600,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            setActionSheetCookie(null);
            actionSheetTranslateY.setValue(0);
          });
        } else {
          Animated.spring(actionSheetTranslateY, {
            toValue: 0,
            bounciness: 4,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;
  const [editingCookieProduct, setEditingCookieProduct] = useState<CookieProduct | null>(null);
  const [selectedSale, setSelectedSale] = useState<CookieSale | null>(null);
  const [actionSheetSale, setActionSheetSale] = useState<CookieSale | null>(null);
  const [editingSale, setEditingSale] = useState<CookieSale | null>(null);
  const [whatsAppSale, setWhatsAppSale] = useState<CookieSale | null>(null);
  const [isAddCookieOpen, setIsAddCookieOpen] = useState(false);
  const [isAddIngredientOpen, setIsAddIngredientOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [isAddPromoOpen, setIsAddPromoOpen] = useState(false);
  const [editingPromotion, setEditingPromotion] = useState<Promotion | null>(null);

  // Quick counter sale modal state
  const [isCounterSaleOpen, setIsCounterSaleOpen] = useState(false);
  const [counterSaleInitialCookie, setCounterSaleInitialCookie] = useState<CookieProduct | null>(null);
  const [adjustVitrinaCookie, setAdjustVitrinaCookie] = useState<CookieProduct | null>(null);

  // Legacy single cookie sale modal state
  const [selectedCookie, setSelectedCookie] = useState<CookieProduct | null>(null);
  const [saleQty, setSaleQty] = useState<number>(1);
  const [selectedPromoId, setSelectedPromoId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState('Cliente Mostrador');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);

  const saleModalTranslateY = useRef(new Animated.Value(0)).current;

  const saleModalPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gestureState) => {
        return gestureState.dy > 6 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx) * 1.3;
      },
      onPanResponderMove: (_evt, gestureState) => {
        if (gestureState.dy > 0) {
          saleModalTranslateY.setValue(gestureState.dy);
        } else {
          saleModalTranslateY.setValue(gestureState.dy * 0.15);
        }
      },
      onPanResponderRelease: (_evt, gestureState) => {
        if (gestureState.dy > 110 || (gestureState.dy > 30 && gestureState.vy > 0.35)) {
          Animated.timing(saleModalTranslateY, {
            toValue: 650,
            duration: 180,
            useNativeDriver: true,
          }).start(() => {
            setIsSaleModalOpen(false);
            saleModalTranslateY.setValue(0);
          });
        } else {
          Animated.spring(saleModalTranslateY, {
            toValue: 0,
            friction: 8,
            tension: 80,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  useEffect(() => {
    if (isSaleModalOpen) {
      saleModalTranslateY.setValue(0);
    }
  }, [isSaleModalOpen]);

  // Aggregates
  const totalRevenue = sales.reduce((acc, s) => acc + s.total_revenue, 0);
  const totalProfit = sales.reduce((acc, s) => acc + s.net_profit, 0);
  const totalUnits = sales.reduce((acc, s) => acc + s.quantity, 0);
  const avgMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  // Catalogue batch statistics (dynamic, never hardcoded)
  const avgYield = cookies.length > 0
    ? Math.round(cookies.reduce((acc, c) => acc + (c.batch_yield || 16), 0) / cookies.length)
    : 16;
  const avgUnitCost = cookies.length > 0
    ? cookies.reduce((acc, c) => acc + (c.recipe_cost || 0), 0) / cookies.length
    : 0;
  const avgPrice = cookies.length > 0
    ? cookies.reduce((acc, c) => acc + (c.sale_price || 0), 0) / cookies.length
    : 0;
  const avgProfitPerUnit = Math.max(0, avgPrice - avgUnitCost);
  const avgBatchProfit = avgProfitPerUnit * avgYield;

  const handleOpenSale = (cookie: CookieProduct) => {
    setCounterSaleInitialCookie(cookie);
    setIsCounterSaleOpen(true);
  };

  const handleConfirmCounterSale = async (data: CounterSaleSubmission) => {
    try {
      for (const item of data.items) {
        const itemDiscount = data.discountAmount > 0 && data.totalQuantity > 0
          ? Number(((data.discountAmount * item.quantity) / data.totalQuantity).toFixed(2))
          : 0;
        const netItemRevenue = Math.max(0, item.subtotal - itemDiscount);
        const effectiveUnit = Number((netItemRevenue / item.quantity).toFixed(2));

        await addCookieSale({
          cookie_id: item.cookie.id,
          quantity: item.quantity,
          unit_price: effectiveUnit,
          customer_name: data.customerName,
          payment_method: data.paymentMethod,
          notes: data.promotionName
            ? `Mostrador • ${data.promotionName} (${data.paymentMethod})`
            : `Venta Mostrador (${data.paymentMethod})`,
          promotion_id: data.promotionId,
          promotion_name: data.promotionName,
          discount_amount: itemDiscount,
        });

        // Descontar piezas vendidas de la vitrina en tiempo real
        const currentVitrina = item.cookie.stock_vitrina ?? 0;
        const newVitrina = Math.max(0, currentVitrina - item.quantity);
        await adjustCookieStock(item.cookie.id, newVitrina);
      }

      await loadAllData();
      Alert.alert(
        '¡Venta Cobrada con Éxito!',
        `Cobraste $${data.totalRevenue.toFixed(2)} MXN (${data.paymentMethod})\nGanancia neta: +$${data.netProfit.toFixed(2)} MXN (${(data.marginPct ?? 0).toFixed(1)}% margen)\nPiezas descontadas de vitrina: ${data.totalQuantity}`
      );
    } catch {
      Alert.alert('Error', 'Hubo un detalle al registrar la venta. Inténtalo de nuevo.');
    }
  };

  // Pricing calculations for current sale modal with dynamic promotions
  const unitCost = selectedCookie ? selectedCookie.recipe_cost : 0;
  const standardPrice = selectedCookie ? selectedCookie.sale_price : 0;

  const activeCookiePromos = promotions.filter((p) => {
    if (!p.is_active) return false;
    if (p.target_type === 'all_products' || p.target_type === 'order_total') return true;
    if (p.target_type === 'specific_products') {
      return (p.target_product_ids || []).includes(selectedCookie?.id || 0);
    }
    return true;
  });

  const selectedPromo = activeCookiePromos.find((p) => p.id === selectedPromoId) || null;
  const rawSubtotal = standardPrice * saleQty;
  let promoDiscount = 0;
  let isPromoActive = false;

  if (selectedPromo) {
    if (saleQty >= selectedPromo.min_quantity && rawSubtotal >= selectedPromo.min_order_amount) {
      isPromoActive = true;
      if (selectedPromo.promo_type === 'combo_fixed_price') {
        const combos = Math.floor(saleQty / selectedPromo.min_quantity);
        const normalComboVal = standardPrice * selectedPromo.min_quantity;
        const savingsPerCombo = Math.max(0, normalComboVal - selectedPromo.discount_value);
        promoDiscount = combos * savingsPerCombo;
      } else if (selectedPromo.promo_type === 'percentage') {
        promoDiscount = rawSubtotal * (selectedPromo.discount_value / 100);
      } else if (selectedPromo.promo_type === 'fixed_amount') {
        promoDiscount = Math.min(rawSubtotal, selectedPromo.discount_value);
      } else if (selectedPromo.promo_type === 'two_for_one') {
        const freeUnits = Math.floor(saleQty / 2);
        promoDiscount = freeUnits * standardPrice;
      }
    }
  }

  promoDiscount = Math.round(promoDiscount * 100) / 100;
  const currentTotalRevenue = Math.max(0, rawSubtotal - promoDiscount);
  const effectiveUnitPrice = saleQty > 0 ? currentTotalRevenue / saleQty : standardPrice;
  const currentTotalCost = unitCost * saleQty;
  const currentNetProfit = currentTotalRevenue - currentTotalCost;
  const currentRoi = currentTotalCost > 0 ? (currentNetProfit / currentTotalCost) * 100 : 0;

  const handleSelectPromo = (promo: Promotion | null) => {
    if (!promo) {
      setSelectedPromoId(null);
      return;
    }
    setSelectedPromoId(promo.id);
    if (saleQty < promo.min_quantity) {
      setSaleQty(promo.min_quantity);
    }
  };

  const handleConfirmSale = async () => {
    if (!selectedCookie || saleQty <= 0) return;

    await addCookieSale({
      cookie_id: selectedCookie.id,
      quantity: saleQty,
      unit_price: Number(effectiveUnitPrice.toFixed(2)),
      customer_name: customerName.trim(),
      payment_method: paymentMethod,
      notes: selectedPromo && isPromoActive
        ? `${selectedPromo.name} (${selectedPromo.badge_text}) • Descuento: -$${promoDiscount.toFixed(2)}`
        : `Venta Individual (${saleQty} pza a $${effectiveUnitPrice.toFixed(2)} c/u)`,
      promotion_id: selectedPromo?.id,
      promotion_name: selectedPromo?.name,
      discount_amount: promoDiscount,
    });

    setIsSaleModalOpen(false);
    Alert.alert(
      '¡Venta Registrada!',
      `Cobraste $${currentTotalRevenue.toFixed(2)} MXN y ganaste +$${currentNetProfit.toFixed(2)} MXN netos (${currentRoi.toFixed(2)}% rendimiento).`
    );
  };

  const handleDeleteIngredient = (ing: Ingredient) => {
    confirmAction({
      title: '¿Eliminar Insumo?',
      message: `¿Deseas eliminar "${ing.name}" de la lista de materias primas?`,
      confirmText: 'Sí, Eliminar',
      type: 'danger',
      onConfirm: async () => {
        await deleteIngredient(ing.id);
      },
    });
  };

  const handleEditPromotion = (promo: Promotion) => {
    setEditingPromotion(promo);
    setIsAddPromoOpen(true);
  };

  const handleDeletePromotion = (promo: Promotion) => {
    confirmAction({
      title: '¿Eliminar Promoción?',
      message: `¿Deseas eliminar la promoción "${promo.name}"? Ya no estará disponible para aplicar en ventas ni pedidos.`,
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      onConfirm: async () => {
        try {
          await deletePromotion(promo.id);
        } catch (err: any) {
          Alert.alert('Error', err?.message || 'No se pudo eliminar la promoción.');
        }
      },
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <AmbientBackdrop variant="amber" />
      <SwipeTabWrapper currentRoute="/cookies">
        <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={[styles.eyebrowBadge, { backgroundColor: colors.amberBg, borderColor: colors.amberBorder }]}>
              <Ionicons name="sparkles" size={10} color={colors.amberLight} />
              <Text style={[styles.eyebrowText, { color: colors.amberLight }]}>PUNTO DE VENTA</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <TouchableOpacity
                onPress={toggleTheme}
                style={[styles.headerRoundBtn, { borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
                accessibilityLabel="Cambiar tema"
              >
                <Ionicons
                  name={theme === 'dark' ? 'sunny' : 'moon'}
                  size={15}
                  color={theme === 'dark' ? colors.amberLight : colors.textMuted}
                />
              </TouchableOpacity>

              <BackendHeartbeat compact onPress={() => router.push('/settings')} />
            </View>
          </View>

          <View style={[styles.headerTitleRow, isNarrowScreen && { gap: 6 }]}>
            <Text
              style={[
                styles.screenTitle,
                {
                  color: colors.textMain,
                  fontSize: isVeryNarrow ? 17.5 : isNarrowScreen ? 19 : 22,
                  flexShrink: 0,
                },
              ]}
              numberOfLines={1}
            >
              {businessName}
            </Text>
            <View
              style={[
                styles.marginHeroBadge,
                {
                  backgroundColor: colors.isDark ? 'rgba(16, 185, 129, 0.16)' : '#D1FAE5',
                  borderColor: colors.isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0',
                  paddingHorizontal: isVeryNarrow ? 6 : 8,
                },
              ]}
            >
              <Ionicons name="trending-up" size={11} color={colors.emeraldLight} />
              <Text style={[styles.marginHeroText, { color: colors.emeraldLight, fontSize: isVeryNarrow ? 10 : 11 }]}>
                {isVeryNarrow ? `${avgMargin.toFixed(0)}%` : isNarrowScreen ? `${avgMargin.toFixed(1)}%` : `${avgMargin.toFixed(1)}% margen`}
              </Text>
            </View>
          </View>
        </View>

        {/* Hero Revenue & Profit Bento Box */}
        <DoubleBezelCard
          style={styles.statsCard}
          gradient={theme === 'dark' ? ['#1A202E', '#121622'] : ['#FFFFFF', '#F8FAFC']}
        >
          <View style={styles.statsRow}>
            {/* Ganancia Neta Libre */}
            <View style={{ flex: 1.15, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                <Ionicons name="sparkles" size={12} color={colors.emeraldLight} />
                <Text style={[styles.statsLabel, { color: colors.emeraldLight }]} numberOfLines={1}>GANANCIA LIBRE</Text>
              </View>
              <Text
                style={[
                  styles.profitValue,
                  {
                    color: colors.emeraldLight,
                    fontSize: isVeryNarrow ? 18 : isNarrowScreen ? 20 : 22,
                  },
                ]}
                numberOfLines={1}
              >
                {privacyMode ? '••••••' : `+$${totalProfit.toFixed(2)}`}
              </Text>
              <Text style={[styles.statsSub, { color: colors.textDim }]} numberOfLines={1}>
                {totalUnits} productos vendidos
              </Text>
            </View>

            <View style={[styles.statsDivider, { backgroundColor: colors.borderSubtle }]} />

            {/* Total Ingresos */}
            <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                <Ionicons name="cash-outline" size={12} color={colors.amberLight} />
                <Text style={[styles.statsLabel, { color: colors.amberLight }]}>INGRESOS</Text>
              </View>
              <Text
                style={[
                  styles.revenueValue,
                  {
                    color: colors.amberLight,
                    fontSize: isVeryNarrow ? 18 : isNarrowScreen ? 20 : 22,
                  },
                ]}
                numberOfLines={1}
              >
                {privacyMode ? '••••••' : `$${totalRevenue.toFixed(2)}`}
              </Text>
              <Text style={[styles.statsSub, { color: colors.textDim }]} numberOfLines={1}>
                {sales.length} ventas cobradas
              </Text>
            </View>
          </View>
        </DoubleBezelCard>

        {/* 4 Sub-tabs scrollable pills with vibrant gradients */}
        <View style={styles.tabToggleWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.tabToggleRow, isNarrowScreen && { gap: 6 }]}
          >
            {[
              { key: 'catalog', label: `Productos (${cookies.length})`, icon: 'cafe', grad: gradients.amber },
              { key: 'ingredients', label: `Insumos (${ingredients.length})`, icon: 'nutrition', grad: gradients.purple },
              { key: 'sales', label: `Ventas (${sales.length})`, icon: 'cart', grad: gradients.emerald },
              { key: 'promotions', label: `Promos (${promotions.length})`, icon: 'pricetag', grad: gradients.rose },
            ].map((tab) => {
              const isActive = subTab === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setSubTab(tab.key as any)}
                  activeOpacity={0.8}
                  style={styles.toggleBtnContainer}
                >
                  {isActive ? (
                    <LinearGradient
                      colors={tab.grad as any}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.toggleBtnActiveGradient, isNarrowScreen && { paddingHorizontal: 10, paddingVertical: 6 }]}
                    >
                      <Ionicons name={tab.icon as any} size={13} color="#FFFFFF" />
                      <Text style={styles.toggleBtnTextActive}>{tab.label}</Text>
                    </LinearGradient>
                  ) : (
                    <View style={[styles.toggleBtnInactive, isNarrowScreen && { paddingHorizontal: 10, paddingVertical: 6 }, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                      <Ionicons name={tab.icon as any} size={13} color={colors.textDim} />
                      <Text style={[styles.toggleBtnText, { color: colors.textMuted }]}>{tab.label}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* SUBTAB 1: CATALOG & RECIPES */}
        {subTab === 'catalog' && (
          <View style={{ flex: 1 }}>
            <View style={[styles.subtabActionBar, isNarrowScreen && { flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.subtabTitle, { color: colors.textMain }]} numberOfLines={1}>
                  Catálogo & Vitrina
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: isNarrowScreen ? 'flex-start' : 'flex-end' }}>
                <TouchableOpacity
                  onPress={() => {
                    setCounterSaleInitialCookie(null);
                    setIsCounterSaleOpen(true);
                  }}
                  activeOpacity={0.8}
                  style={[
                    styles.subtabPillBtn,
                    {
                      backgroundColor: colors.emeraldBg,
                      borderColor: colors.emeraldBorder,
                      flex: isNarrowScreen ? 1 : undefined,
                      justifyContent: 'center',
                    },
                  ]}
                >
                  <Ionicons name="flash" size={13} color={colors.emeraldLight} />
                  <Text style={[styles.subtabPillBtnText, { color: colors.emeraldLight }]}>Venta Rápida</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setIsAddCookieOpen(true)}
                  activeOpacity={0.8}
                  style={[
                    styles.subtabPillBtn,
                    {
                      backgroundColor: colors.amberBg,
                      borderColor: colors.amberBorder,
                      flex: isNarrowScreen ? 1 : undefined,
                      justifyContent: 'center',
                    },
                  ]}
                >
                  <Ionicons name="add" size={14} color={colors.amberLight} />
                  <Text style={[styles.subtabPillBtnText, { color: colors.amberLight }]}>Producto</Text>
                </TouchableOpacity>
              </View>
            </View>

            <FlatList
              data={cookies}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <CookieCard
                  cookie={item}
                  privacyMode={privacyMode}
                  onSell={handleOpenSale}
                  onInspect={(c) => setInspectedCookie(c)}
                  onLongPress={(c) => setActionSheetCookie(c)}
                  onEditVitrina={(c) => setAdjustVitrinaCookie(c)}
                />
              )}
              contentContainerStyle={{ paddingBottom: 135 }}
              onRefresh={loadAllData}
              refreshing={isLoading}
            />
          </View>
        )}

        {/* SUBTAB 2: INGREDIENTS & RAW MATERIALS */}
        {subTab === 'ingredients' && (
          <View style={{ flex: 1 }}>
            <View style={styles.subtabActionBar}>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={[styles.subtabTitle, { color: colors.textMain }]} numberOfLines={1}>
                  Insumos & Materia Prima
                </Text>
                <Text style={{ fontSize: 11, color: colors.textDim }}>
                  {ingredients.length} insumos registrados
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditingIngredient(null);
                  setIsAddIngredientOpen(true);
                }}
                activeOpacity={0.8}
                style={[
                  styles.subtabPillBtn,
                  {
                    backgroundColor: colors.amberBg,
                    borderColor: colors.amberBorder,
                  },
                ]}
              >
                <Ionicons name="add" size={14} color={colors.amberLight} />
                <Text style={[styles.subtabPillBtnText, { color: colors.amberLight }]}>Insumo</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={ingredients}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <DoubleBezelCard style={{ marginBottom: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textMain }}>
                        {item.name}
                      </Text>
                      {stockAlertsEnabled && item.stock_quantity <= 2 ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                          <View style={{ backgroundColor: colors.roseBg, borderColor: colors.roseBorder, borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: 6, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Ionicons name="alert-circle" size={11} color={colors.roseText} />
                            <Text style={{ fontSize: 10, fontWeight: '800', color: colors.roseText }}>
                              Stock Crítico: {item.stock_quantity} {item.unit} restantes
                            </Text>
                          </View>
                        </View>
                      ) : (
                        <Text style={{ fontSize: 11, color: colors.textDim, marginTop: 2 }}>
                          {item.supplier} • Stock: {item.stock_quantity} {item.unit}
                        </Text>
                      )}
                      <Text style={{ fontSize: 11, color: colors.amberLight, marginTop: 2 }}>
                        Paquete: ${item.package_cost.toFixed(2)} / {item.package_quantity} {item.unit}
                      </Text>
                    </View>

                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text style={{ fontSize: 14, fontWeight: '900', color: colors.emeraldLight }}>
                        ${item.cost_per_unit.toFixed(2)} / {item.unit}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingIngredient(item);
                            setIsAddIngredientOpen(true);
                          }}
                          style={{
                            padding: 6,
                            borderRadius: radii.sm,
                            backgroundColor: colors.bgTertiary,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="pencil" size={14} color={colors.textMain} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteIngredient(item)}
                          style={{
                            padding: 6,
                            borderRadius: radii.sm,
                            backgroundColor: colors.bgTertiary,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                          }}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons name="trash-outline" size={14} color={colors.rose} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </DoubleBezelCard>
              )}
              contentContainerStyle={{ paddingBottom: 135 }}
              onRefresh={loadAllData}
              refreshing={isLoading}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="nutrition-outline" size={40} color={colors.textDim} />
                  <Text style={[styles.emptyTitle, { color: colors.textMain }]}>Sin Insumos Registrados</Text>
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>Agrega tu primer insumo para calcular costos.</Text>
                </View>
              }
            />
          </View>
        )}

        {/* SUBTAB 3: SALES HISTORY */}
        {subTab === 'sales' && (
          <View style={{ flex: 1 }}>
            <View style={styles.subtabActionBar}>
              <Text style={[styles.subtabTitle, { color: colors.textMain }]}>Historial de Ventas Cobradas</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textDim }}>
                {sales.length} registros
              </Text>
            </View>

            <FlatList
              data={sales}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => setSelectedSale(item)}
                  onLongPress={() => setActionSheetSale(item)}
                  delayLongPress={280}
                >
                  <DoubleBezelCard style={{ marginBottom: 10 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textMain }}>
                          {item.quantity}x {item.cookie_name}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textDim, marginTop: 2 }}>
                          {item.sale_date} • {item.customer_name} • {item.payment_method}
                        </Text>
                        {item.notes ? (
                          <Text
                            style={{ fontSize: 11, color: colors.amberLight, marginTop: 2 }}
                            numberOfLines={1}
                          >
                            {item.notes}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={{ fontSize: 16, fontWeight: '900', color: colors.amberLight }}
                        >
                          ${item.total_revenue.toFixed(2)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: colors.emeraldLight,
                            marginTop: 2,
                          }}
                        >
                          +${item.net_profit.toFixed(2)} neta
                        </Text>
                      </View>
                    </View>
                  </DoubleBezelCard>
                </TouchableOpacity>
              )}
              contentContainerStyle={{ paddingBottom: 135 }}
              onRefresh={loadAllData}
              refreshing={isLoading}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="cart-outline" size={40} color={colors.textDim} />
                  <Text style={[styles.emptyTitle, { color: colors.textMain }]}>Sin Ventas Aún</Text>
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>Registra tu primera venta para ver ganancias.</Text>
                </View>
              }
            />
          </View>
        )}

        {/* SUBTAB 4: PROMOTIONS */}
        {subTab === 'promotions' && (
          <View style={{ flex: 1 }}>
            <View style={styles.subtabActionBar}>
              <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={[styles.subtabTitle, { color: colors.textMain }]} numberOfLines={1}>
                  Promociones & Ofertas
                </Text>
                <Text style={{ fontSize: 11, color: colors.textDim }}>
                  {promotions.length} promociones activas
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setEditingPromotion(null);
                  setIsAddPromoOpen(true);
                }}
                activeOpacity={0.8}
                style={[
                  styles.subtabPillBtn,
                  {
                    backgroundColor: colors.amberBg,
                    borderColor: colors.amberBorder,
                  },
                ]}
              >
                <Ionicons name="add" size={14} color={colors.amberLight} />
                <Text style={[styles.subtabPillBtnText, { color: colors.amberLight }]}>Promoción</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={promotions}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => {
                const color = item.color_tag || '#F59E0B';
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.82}
                    delayLongPress={350}
                    onLongPress={() => handleEditPromotion(item)}
                    style={{ marginBottom: 12 }}
                  >
                    <DoubleBezelCard style={{ opacity: item.is_active ? 1 : 0.65 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: `${color}20`, alignItems: 'center', justifyContent: 'center' }}>
                            <Ionicons name="pricetag" size={16} color={color} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textMain }}>{item.name}</Text>
                            <Text style={{ fontSize: 11, color: colors.textDim }}>
                              {item.target_type === 'all_products' ? 'Todo el Menú' : item.target_type === 'specific_products' ? 'Productos seleccionados' : 'Total de orden'}
                            </Text>
                          </View>
                        </View>
                        <View style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: item.is_active ? color : colors.textMuted }}>
                          <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{item.badge_text}</Text>
                        </View>
                      </View>

                      <Text style={{ fontSize: 12, color: colors.textMuted, marginBottom: 10 }}>
                        {item.description || 'Sin descripción.'}
                      </Text>

                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 8 }}>
                        <TouchableOpacity
                          onPress={() => togglePromotion(item.id)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        >
                          <Ionicons
                            name={item.is_active ? 'checkmark-circle' : 'pause-circle'}
                            size={18}
                            color={item.is_active ? colors.emeraldLight : colors.textMuted}
                          />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: item.is_active ? colors.emeraldLight : colors.textMuted }}>
                            {item.is_active ? 'Activa' : 'Pausada'}
                          </Text>
                        </TouchableOpacity>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <TouchableOpacity
                            onPress={() => handleEditPromotion(item)}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            style={{
                              padding: 6,
                              borderRadius: 8,
                              backgroundColor: colors.isDark ? 'rgba(59, 130, 246, 0.12)' : '#EFF6FF',
                            }}
                          >
                            <Ionicons name="pencil" size={16} color="#3B82F6" />
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => handleDeletePromotion(item)}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            style={{
                              padding: 6,
                              borderRadius: 8,
                              backgroundColor: colors.isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2',
                            }}
                          >
                            <Ionicons name="trash-outline" size={17} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </DoubleBezelCard>
                  </TouchableOpacity>
                );
              }}
              contentContainerStyle={{ paddingBottom: 135 }}
              onRefresh={loadAllData}
              refreshing={isLoading}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="pricetag-outline" size={40} color={colors.textDim} />
                  <Text style={[styles.emptyTitle, { color: colors.textMain }]}>Sin Promociones</Text>
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>Toca "+ Promoción" para crear combos 3x$90 o 15% OFF.</Text>
                </View>
              }
            />
          </View>
        )}
      </View>
      </SwipeTabWrapper>

      {/* Cookie Recipe Ingredients Detail Modal */}
      <CookieRecipeDetailModal
        visible={!!inspectedCookie}
        cookie={inspectedCookie}
        onClose={() => setInspectedCookie(null)}
        onSell={handleOpenSale}
        onDeleteCookie={deleteCookieProduct}
        onEditCookie={(c) => {
          setInspectedCookie(null);
          setEditingCookieProduct(c);
        }}
      />

      {/* Add / Edit Cookie Recipe Modal */}
      <CookieModal
        visible={isAddCookieOpen || !!editingCookieProduct}
        cookie={editingCookieProduct}
        onClose={() => {
          setIsAddCookieOpen(false);
          setEditingCookieProduct(null);
        }}
        onSave={addCookieProduct}
        onUpdate={updateCookieProduct}
      />

      {/* Cookie Quick Actions Sheet (Long-Press Menu) */}
      <Modal
        visible={!!actionSheetCookie}
        animationType="slide"
        transparent
        onRequestClose={() => setActionSheetCookie(null)}
      >
        <TouchableOpacity
          style={styles.actionSheetBackdrop}
          activeOpacity={1}
          onPress={() => setActionSheetCookie(null)}
        >
          {actionSheetCookie && (
            <Animated.View
              style={[
                styles.actionSheetDialog,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.borderSubtle,
                  transform: [{ translateY: actionSheetTranslateY }],
                },
              ]}
            >
              {/* Drag Handle Bar with Swipe-down Gesture */}
              <View style={styles.sheetHandleWrapper} {...actionSheetPanResponder.panHandlers}>
                <View style={[styles.sheetHandleBar, { backgroundColor: colors.borderSubtle }]} />
              </View>

              {/* Header with cookie info and Swipe-down Gesture */}
              <View style={styles.actionSheetHeader} {...actionSheetPanResponder.panHandlers}>
                <Image source={{ uri: actionSheetCookie.image_url }} style={styles.actionSheetImg} />
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.actionSheetTitle, { color: colors.textMain }]} numberOfLines={1}>
                    {actionSheetCookie.name}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Badge label={`$${actionSheetCookie.sale_price.toFixed(2)} MXN`} variant="amber" />
                    <Badge label={`Lote: ${actionSheetCookie.batch_yield || 16} pzas`} variant="gray" />
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => setActionSheetCookie(null)}
                  style={[styles.actionSheetCloseCircle, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                >
                  <Ionicons name="close" size={18} color={colors.textMain} />
                </TouchableOpacity>
              </View>

              <View style={[styles.actionSheetDivider, { backgroundColor: colors.borderSubtle }]} />

              {/* Option 1: Ver Producto & Costos */}
              <TouchableOpacity
                style={[styles.actionSheetItem, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  const target = actionSheetCookie;
                  setActionSheetCookie(null);
                  setInspectedCookie(target);
                }}
              >
                <View style={[styles.actionSheetIconBox, { backgroundColor: colors.amberBg }]}>
                  <Ionicons name="book" size={19} color={colors.amberLight} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionSheetItemTitle, { color: colors.textMain }]}>Ver Producto & Costos</Text>
                  <Text style={[styles.actionSheetItemSub, { color: colors.textDim }]}>
                    Desglose de insumos, ganancia y promociones
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textDim} />
              </TouchableOpacity>

              {/* Option 2: Editar Producto & Lote */}
              <TouchableOpacity
                style={[styles.actionSheetItem, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  const target = actionSheetCookie;
                  setActionSheetCookie(null);
                  setEditingCookieProduct(target);
                }}
              >
                <View style={[styles.actionSheetIconBox, { backgroundColor: colors.emeraldBg }]}>
                  <Ionicons name="pencil" size={19} color={colors.emeraldLight} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionSheetItemTitle, { color: colors.textMain }]}>Editar Producto & Lote</Text>
                  <Text style={[styles.actionSheetItemSub, { color: colors.textDim }]}>
                    Modificar piezas por lote, insumos y ganancia libre
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textDim} />
              </TouchableOpacity>

              {/* Option 3: Registrar Venta Rápida */}
              <TouchableOpacity
                style={[styles.actionSheetItem, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  const target = actionSheetCookie;
                  setActionSheetCookie(null);
                  handleOpenSale(target);
                }}
              >
                <View style={[styles.actionSheetIconBox, { backgroundColor: colors.brandGlow }]}>
                  <Ionicons name="flash" size={19} color={colors.brandLight} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionSheetItemTitle, { color: colors.textMain }]}>Registrar Venta Rápida</Text>
                  <Text style={[styles.actionSheetItemSub, { color: colors.textDim }]}>
                    Cobro directo de mostrador con promos automáticas
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textDim} />
              </TouchableOpacity>

              {/* Option 4: Cambiar Foto */}
              <TouchableOpacity
                style={[styles.actionSheetItem, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                onPress={() => {
                  const target = actionSheetCookie;
                  setActionSheetCookie(null);
                  setEditingCookieProduct(target);
                }}
              >
                <View style={[styles.actionSheetIconBox, { backgroundColor: colors.purpleBg }]}>
                  <Ionicons name="camera" size={19} color={colors.purpleLight} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionSheetItemTitle, { color: colors.textMain }]}>Cambiar Foto</Text>
                  <Text style={[styles.actionSheetItemSub, { color: colors.textDim }]}>
                    Tomar foto con la cámara o seleccionar de galería
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textDim} />
              </TouchableOpacity>

              {/* Option 5: Eliminar Producto */}
              <TouchableOpacity
                style={[
                  styles.actionSheetItem,
                  {
                    backgroundColor: theme === 'dark' ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2',
                    borderColor: theme === 'dark' ? 'rgba(239, 68, 68, 0.35)' : '#FECDD3',
                  },
                ]}
                onPress={() => {
                  const target = actionSheetCookie;
                  setActionSheetCookie(null);
                  confirmAction({
                    title: '¿Eliminar Producto?',
                    message: `¿Estás seguro de eliminar permanentemente "${target.name}" del catálogo?`,
                    confirmText: 'Sí, Eliminar',
                    type: 'danger',
                    onConfirm: async () => {
                      await deleteCookieProduct(target.id);
                    },
                  });
                }}
              >
                <View style={[styles.actionSheetIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.22)' }]}>
                  <Ionicons name="trash" size={19} color="#EF4444" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#EF4444' }}>Eliminar Producto</Text>
                  <Text style={{ fontSize: 11, lineHeight: 16, color: theme === 'dark' ? '#FCA5A5' : '#991B1B', marginTop: 2 }}>
                    Quitar permanentemente del catálogo y productos
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color="#EF4444" />
              </TouchableOpacity>
            </Animated.View>
          )}
        </TouchableOpacity>
      </Modal>

      {/* Sale Detail Receipt Modal */}
      <SaleDetailModal
        visible={!!selectedSale}
        sale={selectedSale}
        onClose={() => setSelectedSale(null)}
        onDeleteSale={deleteCookieSale}
      />

      {/* Sale Quick Actions Sheet (Long-Press Menu) */}
      <SaleQuickActionsSheet
        visible={!!actionSheetSale}
        sale={actionSheetSale}
        onClose={() => setActionSheetSale(null)}
        onSendWhatsApp={(s) => setWhatsAppSale(s)}
        onViewDetails={(s) => setSelectedSale(s)}
        onEditSale={(s) => setEditingSale(s)}
        onDeleteSale={(s) => {
          confirmAction({
            title: '¿Eliminar Venta?',
            message: `¿Deseas cancelar y eliminar la venta de ${s.quantity}x "${s.cookie_name}" ($${s.total_revenue.toFixed(2)} MXN)?`,
            confirmText: 'Sí, Eliminar Venta',
            cancelText: 'Conservar Venta',
            type: 'danger',
            onConfirm: async () => {
              await deleteCookieSale(s.id);
            },
          });
        }}
      />

      {/* Edit Sale Modal */}
      <EditSaleModal
        visible={!!editingSale}
        sale={editingSale}
        onClose={() => setEditingSale(null)}
        onSave={updateCookieSale}
      />

      {/* WhatsApp Ticket Modal */}
      <WhatsAppTicketModal
        visible={!!whatsAppSale}
        sale={whatsAppSale}
        onClose={() => setWhatsAppSale(null)}
      />

      {/* Add / Edit Ingredient Modal */}
      <AddIngredientModal
        visible={isAddIngredientOpen}
        onClose={() => {
          setIsAddIngredientOpen(false);
          setEditingIngredient(null);
        }}
        onAddIngredient={addIngredient}
        onUpdateIngredient={updateIngredient}
        editingIngredient={editingIngredient}
      />

      {/* Add / Edit Promotion Modal */}
      <AddPromotionModal
        visible={isAddPromoOpen}
        onClose={() => {
          setIsAddPromoOpen(false);
          setEditingPromotion(null);
        }}
        cookies={cookies}
        onAddPromotion={addPromotion}
        promotionToEdit={editingPromotion}
        onUpdatePromotion={updatePromotion}
      />

      {/* Quick Sale Stepper Modal */}
      <Modal visible={isSaleModalOpen} animationType="slide" transparent onRequestClose={() => setIsSaleModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Animated.View
            style={[
              styles.modalDialog,
              {
                backgroundColor: colors.bgCard,
                borderColor: colors.borderSubtle,
                transform: [{ translateY: saleModalTranslateY }],
              },
            ]}
          >
            {/* Top Drag Handle Bar with Swipe-down Gesture */}
            <View {...saleModalPanResponder.panHandlers}>
              <View style={styles.sheetHandleWrapper}>
                <View
                  style={[
                    styles.sheetHandleBar,
                    { backgroundColor: colors.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)' },
                  ]}
                />
              </View>
              <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
                <View>
                  <Text style={[styles.modalEyebrow, { color: colors.amberLight }]}>Caja Registradora</Text>
                  <Text style={[styles.modalTitle, { color: colors.textMain }]}>Registrar Venta de Producto</Text>
                </View>
                <TouchableOpacity onPress={() => setIsSaleModalOpen(false)}>
                  <Ionicons name="close" size={22} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {selectedCookie && (
              <ScrollView
                style={{ padding: 20 }}
                contentContainerStyle={{ paddingBottom: 60 }}
                showsVerticalScrollIndicator={false}
              >
                <Text style={{ fontSize: 16, fontWeight: '800', color: colors.textMain, textAlign: 'center' }}>
                  {selectedCookie.name}
                </Text>
                <Text
                  style={{ fontSize: 12, color: colors.textDim, textAlign: 'center', marginTop: 2 }}
                >
                  Costo Lote c/empaque: ${selectedCookie.recipe_cost.toFixed(2)} • Ganas +$
                  {selectedCookie.profit_per_unit.toFixed(2)} c/u
                </Text>

                {/* Selector Dinámico de Promociones en Venta Rápida */}
                <Text style={[styles.formLabel, { color: colors.textMuted }]}>Promoción / Oferta</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[
                        styles.schemeBtn,
                        { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle },
                        selectedPromoId === null && styles.schemeBtnActive,
                      ]}
                      onPress={() => handleSelectPromo(null)}
                    >
                      <Text style={[styles.schemeBtnTitle, { color: colors.textMain }, selectedPromoId === null && { color: colors.amberLight }]}>
                        Precio Normal
                      </Text>
                      <Text style={[styles.schemeBtnSub, { color: colors.textDim }]}>${standardPrice.toFixed(2)} c/u</Text>
                    </TouchableOpacity>

                    {activeCookiePromos.map((p) => {
                      const isSelected = selectedPromoId === p.id;
                      const color = p.color_tag || '#F59E0B';
                      return (
                        <TouchableOpacity
                          key={p.id}
                          style={[
                            styles.schemeBtn,
                            { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle },
                            isSelected && { borderColor: color, backgroundColor: `${color}20` },
                          ]}
                          onPress={() => handleSelectPromo(p)}
                        >
                          <Text style={[styles.schemeBtnTitle, { color: colors.textMain }, isSelected && { color: color }]}>
                            {p.name}
                          </Text>
                          <Text style={[styles.schemeBtnSub, { color: colors.textDim }]}>{p.badge_text}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>

                {/* Quantity Stepper */}
                <View style={styles.stepperContainer}>
                  <TouchableOpacity
                    style={[styles.stepperBtn, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                    onPress={() => setSaleQty(Math.max(1, saleQty - 1))}
                  >
                    <Ionicons name="remove" size={20} color={colors.textMain} />
                  </TouchableOpacity>
                  <Text style={[styles.stepperNum, { color: colors.textMain }]}>{saleQty}</Text>
                  <TouchableOpacity
                    style={[styles.stepperBtn, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}
                    onPress={() => setSaleQty(saleQty + 1)}
                  >
                    <Ionicons name="add" size={20} color={colors.textMain} />
                  </TouchableOpacity>
                </View>

                {/* Live Revenue and Net Profit Preview */}
                <View style={[styles.saleMetricsBox, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[styles.saleMetricLabel, { color: colors.textDim }]}>Total a Cobrar</Text>
                    <Text style={[styles.saleMetricValueYellow, { color: colors.amberLight }]}>
                      ${currentTotalRevenue.toFixed(2)} MXN
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[styles.saleMetricLabel, { color: colors.textDim }]}>Tu Ganancia Libre</Text>
                    <Text style={[styles.saleMetricValueGreen, { color: colors.emeraldLight }]}>
                      +${currentNetProfit.toFixed(2)} MXN
                    </Text>
                    <Text style={{ fontSize: 10, color: colors.emeraldLight, fontWeight: '700' }}>
                      ~{currentRoi.toFixed(2)}% rendimiento
                    </Text>
                  </View>
                </View>

                <Text style={[styles.formLabel, { color: colors.textMuted }]}>Método de Pago</Text>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                  {PAYMENT_METHODS.map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setPaymentMethod(m)}
                      style={[
                        styles.payMethodPill,
                        { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle },
                        paymentMethod === m && styles.payMethodPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.payMethodText,
                          { color: colors.textMuted },
                          paymentMethod === m && styles.payMethodTextActive,
                        ]}
                      >
                        {m}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.formLabel, { color: colors.textMuted }]}>Cliente / Destino</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle, color: colors.textMain }]}
                  value={customerName}
                  onChangeText={setCustomerName}
                  placeholder="Cliente mostrador, Pedido cafetería"
                  placeholderTextColor={colors.textDim}
                />

                <Button
                  title={`Cobrar $${currentTotalRevenue.toFixed(2)} MXN`}
                  variant="amber"
                  icon={<Ionicons name="checkmark-circle" size={18} color="#fff" />}
                  onPress={handleConfirmSale}
                  style={{ marginTop: 8, marginBottom: 20 }}
                />
              </ScrollView>
            )}
          </Animated.View>
        </View>
      </Modal>

      {/* Venta Rápida / Mostrador Multi-Producto Modal */}
      <QuickCounterSaleModal
        visible={isCounterSaleOpen}
        cookies={cookies}
        promotions={promotions}
        initialCookie={counterSaleInitialCookie}
        onClose={() => {
          setIsCounterSaleOpen(false);
          setCounterSaleInitialCookie(null);
        }}
        onConfirmSale={handleConfirmCounterSale}
      />

      {/* Ajustar Stock en Vitrina Modal */}
      <AdjustVitrinaModal
        visible={!!adjustVitrinaCookie}
        cookie={adjustVitrinaCookie}
        onClose={() => setAdjustVitrinaCookie(null)}
        onSaveStock={async (cookieId, newStock) => {
          await adjustCookieStock(cookieId, newStock);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bgPrimary,
  },
  container: {
    flex: 1,
    padding: spacing.md,
  },
  header: {
    marginBottom: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  eyebrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  eyebrowText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  headerRoundBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  screenTitle: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  marginHeroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  marginHeroText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statsCard: {
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statsDivider: {
    width: 1,
    height: 38,
    marginHorizontal: 10,
  },
  statsLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  profitValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginVertical: 1,
  },
  revenueValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginVertical: 1,
  },
  statsSub: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  tabToggleWrapper: {
    marginBottom: 8,
  },
  tabToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 2,
    gap: 6,
  },
  toggleBtnContainer: {
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  toggleBtnActiveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  toggleBtnInactive: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  toggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textDim,
  },
  toggleBtnTextActive: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    minHeight: 36,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgCard,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterChipActive: {
    backgroundColor: colors.brandBg,
    borderColor: colors.brandBorder,
  },
  filterChipText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: colors.textMuted,
    textAlign: 'center',
  },
  filterChipTextActive: {
    color: colors.brandText,
    fontWeight: '800',
  },
  subtabActionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  subtabTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textMain,
  },
  subtabPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5.5,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  subtabPillBtnText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textMain,
    marginTop: 10,
  },
  emptyText: {
    fontSize: 12,
    color: colors.textDim,
    marginTop: 4,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 24, 38, 0.45)',
    justifyContent: 'flex-end',
  },
  modalDialog: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radii.outer,
    borderTopRightRadius: radii.outer,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    maxHeight: '94%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.amberLight,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textMain,
    marginTop: 2,
  },
  schemeButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    marginBottom: 8,
  },
  schemeBtn: {
    flex: 1,
    backgroundColor: colors.bgTertiary,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.md,
    padding: 10,
    alignItems: 'center',
  },
  schemeBtnActive: {
    borderColor: colors.amber,
    backgroundColor: colors.amberBg,
  },
  schemeBtnActiveGreen: {
    borderColor: colors.emerald,
    backgroundColor: colors.emeraldBg,
  },
  schemeBtnTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textMain,
  },
  schemeBtnSub: {
    fontSize: 10,
    color: colors.textDim,
    marginTop: 2,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginVertical: 12,
  },
  stepperBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.bgTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  stepperNum: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.textMain,
  },
  saleMetricsBox: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: colors.bgTertiary,
    borderRadius: radii.md,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  saleMetricLabel: {
    fontSize: 10,
    color: colors.textDim,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  saleMetricValueYellow: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.amberLight,
    marginTop: 2,
  },
  saleMetricValueGreen: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.emeraldLight,
    marginTop: 2,
  },
  payMethodPill: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.bgTertiary,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  payMethodPillActive: {
    backgroundColor: colors.emerald,
    borderColor: colors.emerald,
  },
  payMethodText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  payMethodTextActive: {
    color: '#ffffff',
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: colors.bgTertiary,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.md,
    padding: 12,
    color: colors.textMain,
    fontSize: 13,
    marginBottom: 10,
  },
  editTandaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  editTandaText: {
    fontSize: 10,
    fontWeight: '800',
  },
  actionSheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  actionSheetDialog: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 28,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 20,
  },
  sheetHandleWrapper: {
    alignItems: 'center',
    paddingVertical: 4,
    marginBottom: 6,
  },
  sheetHandleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
  },
  actionSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
  },
  actionSheetImg: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  actionSheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  actionSheetCloseCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSheetDivider: {
    height: 1,
    marginVertical: 4,
  },
  actionSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  actionSheetIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSheetItemTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  actionSheetItemSub: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
});
