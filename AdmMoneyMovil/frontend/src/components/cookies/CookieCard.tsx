import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Animated, Alert, ActivityIndicator, useWindowDimensions } from 'react-native';
import { DoubleBezelCard } from '../ui/DoubleBezelCard';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { useThemeColors, radii } from '../../theme';
import { CookieProduct } from '../../lib/types';
import { useAppStore } from '../../stores/app.store';
import { Ionicons } from '@expo/vector-icons';
import { StickerGeneratorModal } from './StickerGeneratorModal';
import { AdjustVitrinaModal } from './AdjustVitrinaModal';

interface CookieCardProps {
  cookie: CookieProduct;
  onSell: (cookie: CookieProduct) => void;
  onInspect?: (cookie: CookieProduct) => void;
  onLongPress?: (cookie: CookieProduct) => void;
  onEditVitrina?: (cookie: CookieProduct) => void;
  privacyMode?: boolean;
}

export const CookieCard: React.FC<CookieCardProps> = ({
  cookie,
  onSell,
  onInspect,
  onLongPress,
  onEditVitrina,
  privacyMode = false,
}) => {
  const colors = useThemeColors();
  const isDark = colors.isDark;
  const { width: screenWidth } = useWindowDimensions();
  const isNarrow = screenWidth < 380;
  const isVeryNarrow = screenWidth < 340;
  const promotions = useAppStore((state) => state.promotions);
  const bakeCookieBatch = useAppStore((state) => state.bakeCookieBatch);
  const adjustCookieStock = useAppStore((state) => state.adjustCookieStock);
  const [isBaking, setIsBaking] = useState(false);
  const [isAdjustVitrinaOpen, setIsAdjustVitrinaOpen] = useState(false);

  const batchYield = cookie.batch_yield || 16;
  const unitCost = cookie.recipe_cost || 0;
  const packCost = typeof cookie.packaging_cost === 'number' ? cookie.packaging_cost : 2.0;
  const ingCost = typeof cookie.cost_per_cookie === 'number'
    ? cookie.cost_per_cookie
    : Math.max(0, unitCost - packCost);
  const salePrice = cookie.sale_price || 0;
  const profitPerUnit = cookie.profit_per_unit ?? (salePrice - unitCost);
  const marginPct = cookie.profit_margin_pct ?? (salePrice > 0 ? (profitPerUnit / salePrice) * 100 : 0);

  // Rendimiento y meta por lote
  const batchCost = unitCost * batchYield;
  const batchRevenue = salePrice * batchYield;
  const batchProfit = profitPerUnit * batchYield;

  // Promociones activas reales para este producto
  const activePromos = promotions.filter((p) => {
    if (!p.is_active) return false;
    if (p.target_type === 'all_products') return true;
    if (p.target_type === 'specific_products' && (p.target_product_ids || []).includes(cookie.id)) return true;
    if (p.target_type === 'category' && p.target_category && cookie.category === p.target_category) return true;
    return false;
  });

  const firstPromo = activePromos[0] || null;
  let promoDetails: { name: string; revenue: number; profit: number; badge: string } | null = null;

  if (firstPromo) {
    let qty = firstPromo.min_quantity || 1;
    let promoRevenue = 0;
    if (firstPromo.promo_type === 'combo_fixed_price') {
      qty = firstPromo.min_quantity || 3;
      promoRevenue = firstPromo.discount_value;
    } else if (firstPromo.promo_type === 'percentage') {
      qty = firstPromo.min_quantity || 12;
      promoRevenue = (salePrice * qty) * (1 - firstPromo.discount_value / 100);
    } else if (firstPromo.promo_type === 'two_for_one') {
      qty = 2;
      promoRevenue = salePrice * 1;
    } else if (firstPromo.promo_type === 'fixed_amount') {
      qty = firstPromo.min_quantity || 1;
      promoRevenue = Math.max(0, (salePrice * qty) - firstPromo.discount_value);
    } else {
      qty = firstPromo.min_quantity || 1;
      promoRevenue = salePrice * qty;
    }
    const promoCost = unitCost * qty;
    const promoProfit = promoRevenue - promoCost;

    promoDetails = {
      name: firstPromo.name,
      badge: firstPromo.badge_text || `${qty} pzas`,
      revenue: promoRevenue,
      profit: promoProfit,
    };
  }

  const [isFlipped, setIsFlipped] = useState(false);
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false);
  const flipAnim = useRef(new Animated.Value(0)).current;

  const toggleFlip = () => {
    Animated.spring(flipAnim, {
      toValue: isFlipped ? 0 : 180,
      friction: 8,
      tension: 65,
      useNativeDriver: true,
    }).start();
    setIsFlipped(!isFlipped);
  };

  const frontInterpolate = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['0deg', '180deg'],
  });

  const backInterpolate = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [1, 0],
  });

  const backOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [0, 1],
  });

  const handleCardPress = () => {
    if (onInspect) {
      onInspect(cookie);
    }
  };

  const handleCardLongPress = () => {
    if (onLongPress) {
      onLongPress(cookie);
    }
  };

  const handleBakeBatch = async () => {
    if (isBaking) return;
    try {
      setIsBaking(true);
      const res = await bakeCookieBatch(cookie.id, 1);
      const added = res?.units_added || batchYield;
      const newTotal = res?.new_stock_vitrina ?? ((cookie.stock_vitrina || 0) + added);
      Alert.alert(
        '¡Lote Horneada!',
        `Se hornearon +${added} piezas de "${cookie.name}".\n\nStock actual en vitrina: ${newTotal} piezas listas para venta.\nLos insumos necesarios se descontaron automáticamente del almacén.`
      );
    } catch {
      Alert.alert('Error', 'No se pudo registrar el lote de preparado.');
    } finally {
      setIsBaking(false);
    }
  };

  return (
    <>
      <DoubleBezelCard style={styles.cardWrapper}>
        {/* CARA TRASERA 3D (FICHA TÉCNICA DE HORNO & MASA) */}
        <Animated.View
          style={[
            styles.faceContainer,
            {
              transform: [{ perspective: 1000 }, { rotateY: backInterpolate }],
              opacity: backOpacity,
              position: isFlipped ? 'relative' : 'absolute',
              zIndex: isFlipped ? 2 : 0,
            },
          ]}
          pointerEvents={isFlipped ? 'auto' : 'none'}
        >
          <View style={styles.backHeaderRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="flame" size={14} color={colors.amberLight} />
                <Text style={[styles.backHeaderTitle, { color: colors.amberLight }]}>
                  FICHA TÉCNICA DE HORNO
                </Text>
              </View>
              <Text style={[styles.backCookieTitle, { color: colors.textMain }]} numberOfLines={1}>
                {cookie.name}
              </Text>
            </View>

            <TouchableOpacity
              onPress={toggleFlip}
              style={[styles.flipBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' }]}
            >
              <Ionicons name="sync" size={13} color={colors.amberLight} />
              <Text style={[styles.flipBtnText, { color: colors.amberLight }]}>Frente</Text>
            </TouchableOpacity>
          </View>

          {/* 4 Technical Specs Bento Grid (2 rows x 2 cols) */}
          <View style={{ gap: 6, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={[styles.techBox, { flex: 1, backgroundColor: isDark ? '#141A28' : '#F8FAFC', borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="flame" size={13} color="#EF4444" />
                  <Text style={[styles.techBoxLabel, { color: colors.textDim }]} numberOfLines={1}>Horneado</Text>
                </View>
                <Text style={[styles.techBoxValue, { color: colors.textMain }]} numberOfLines={1}>175°C (350°F)</Text>
                <Text style={[styles.techBoxSub, { color: colors.textMuted }]} numberOfLines={1}>13 a 15 min</Text>
              </View>

              <View style={[styles.techBox, { flex: 1, backgroundColor: isDark ? '#141A28' : '#F8FAFC', borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="scale" size={13} color={colors.brand} />
                  <Text style={[styles.techBoxLabel, { color: colors.textDim }]} numberOfLines={1}>Peso Masa</Text>
                </View>
                <Text style={[styles.techBoxValue, { color: colors.textMain }]} numberOfLines={1}>~100g - 110g</Text>
                <Text style={[styles.techBoxSub, { color: colors.textMuted }]} numberOfLines={1}>bola cruda</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={[styles.techBox, { flex: 1, backgroundColor: isDark ? '#141A28' : '#F8FAFC', borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="pie-chart" size={13} color={colors.roseLight} />
                  <Text style={[styles.techBoxLabel, { color: colors.textDim }]} numberOfLines={1}>Costo Pieza</Text>
                </View>
                <Text style={[styles.techBoxValue, { color: colors.roseLight }]} numberOfLines={1}>${unitCost.toFixed(2)}</Text>
                <Text style={[styles.techBoxSub, { color: colors.textMuted }]} numberOfLines={1}>${ingCost.toFixed(1)} + ${packCost.toFixed(1)} emp</Text>
              </View>

              <View style={[styles.techBox, { flex: 1, backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#ECFDF5', borderColor: colors.emeraldBorder }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="cash" size={13} color={colors.emeraldLight} />
                  <Text style={[styles.techBoxLabel, { color: colors.emeraldLight }]} numberOfLines={1}>Rendimiento</Text>
                </View>
                <Text style={[styles.techBoxValue, { color: colors.emeraldLight }]} numberOfLines={1}>+${batchProfit.toFixed(2)}</Text>
                <Text style={[styles.techBoxSub, { color: colors.emeraldLight }]} numberOfLines={1}>por lote ({batchYield} pz)</Text>
              </View>
            </View>
          </View>

          {/* Action Row on Back Face */}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            <TouchableOpacity
              onPress={handleBakeBatch}
              disabled={isBaking}
              style={[
                styles.backActionBtn,
                {
                  backgroundColor: colors.emeraldBg,
                  borderColor: colors.emeraldBorder,
                  opacity: isBaking ? 0.6 : 1,
                },
              ]}
            >
              {isBaking ? (
                <ActivityIndicator size="small" color={colors.emeraldLight} />
              ) : (
                <>
                  <Ionicons name="flame" size={12} color={colors.emeraldLight} />
                  <Text style={[styles.backActionBtnText, { color: colors.emeraldLight }]} numberOfLines={1}>
                    +1 Lote (+{batchYield})
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsStickerModalOpen(true)}
              style={[styles.backActionBtn, { backgroundColor: colors.brandBg, borderColor: colors.brandBorder }]}
            >
              <Ionicons name="pricetag" size={12} color={colors.brandText} />
              <Text style={[styles.backActionBtnText, { color: colors.brandText }]} numberOfLines={1}>
                Sticker QR
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleFlip}
              style={[styles.backActionBtn, { backgroundColor: colors.amberBg, borderColor: colors.amberBorder }]}
            >
              <Ionicons name="refresh" size={12} color={colors.amberLight} />
              <Text style={[styles.backActionBtnText, { color: colors.amberLight }]} numberOfLines={1}>
                Volver
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* CARA FRONTAL 3D */}
        <Animated.View
          style={[
            styles.faceContainer,
            {
              transform: [{ perspective: 1000 }, { rotateY: frontInterpolate }],
              opacity: frontOpacity,
              position: isFlipped ? 'absolute' : 'relative',
              zIndex: isFlipped ? 0 : 2,
            },
          ]}
          pointerEvents={isFlipped ? 'none' : 'auto'}
        >
          {/* Card Top Row: Full-width Cookie Name + 3D Toggle & Options */}
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={handleCardPress}
            onLongPress={handleCardLongPress}
            delayLongPress={300}
            style={styles.cardHeaderTop}
          >
            <Text
              style={[styles.cookieName, { color: colors.textMain }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {cookie.name}
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {/* 3D Flip Quick Button */}
              <TouchableOpacity
                onPress={toggleFlip}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[styles.miniFlipBtn, { backgroundColor: colors.amberBg, borderColor: colors.amberBorder }]}
              >
                <Ionicons name="sync" size={11} color={colors.amberLight} />
                <Text style={{ fontSize: 9.5, fontWeight: '800', color: colors.amberLight }}>3D</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleCardLongPress}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="ellipsis-horizontal-circle" size={20} color={colors.amberLight} />
              </TouchableOpacity>
            </View>
          </TouchableOpacity>

          {/* Main Visual & Info Row: Image + Description + Badges */}
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={handleCardPress}
            onLongPress={handleCardLongPress}
            delayLongPress={300}
            style={styles.headerRow}
          >
            {/* Cookie Image with Floating Glass Price Badge */}
            <View style={[styles.imageWrapper, { backgroundColor: isDark ? '#141A28' : '#F1F5F9', borderColor: colors.borderSubtle }]}>
              <Image source={{ uri: cookie.image_url }} style={styles.image} />
              <View style={[styles.floatingPricePill, { backgroundColor: isDark ? 'rgba(10, 13, 21, 0.85)' : 'rgba(255, 255, 255, 0.92)' }]}>
                <Text style={[styles.floatingPriceText, { color: colors.amberLight }]}>
                  ${salePrice.toFixed(0)}
                </Text>
              </View>
            </View>

            <View style={styles.headerInfo}>
              <Text style={[styles.cookieDesc, { color: colors.textMuted }]} numberOfLines={2}>
                {cookie.description || 'Producto artesanal optimizada para alto rendimiento.'}
              </Text>
              <View style={styles.badgeRow}>
                <View style={[styles.marginBadge, { backgroundColor: marginPct >= 60 ? (isDark ? 'rgba(16, 185, 129, 0.16)' : '#D1FAE5') : (isDark ? 'rgba(245, 158, 11, 0.16)' : '#FEF3C7') }]}>
                  <Ionicons name="sparkles" size={10} color={marginPct >= 60 ? colors.emeraldLight : colors.amberLight} />
                  <Text style={[styles.marginBadgeText, { color: marginPct >= 60 ? colors.emeraldLight : colors.amberLight }]} numberOfLines={1}>
                    {privacyMode ? '•••%' : `${marginPct.toFixed(0)}% Margen`}
                  </Text>
                </View>
                <View
                  style={[
                    styles.vitrinaBadge,
                    {
                      backgroundColor:
                        (cookie.stock_vitrina ?? 0) > 0
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.14)'
                            : '#E0F2FE'
                          : isDark
                          ? 'rgba(239, 68, 68, 0.14)'
                          : '#FEE2E2',
                      borderColor:
                        (cookie.stock_vitrina ?? 0) > 0
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.35)'
                            : '#BAE6FD'
                          : isDark
                          ? 'rgba(239, 68, 68, 0.35)'
                          : '#FECACA',
                    },
                  ]}
                >
                  <Ionicons
                    name="storefront"
                    size={10}
                    color={(cookie.stock_vitrina ?? 0) > 0 ? colors.brand : colors.roseLight}
                  />
                  <Text
                    style={[
                      styles.vitrinaBadgeText,
                      { color: (cookie.stock_vitrina ?? 0) > 0 ? colors.brand : colors.roseLight },
                    ]}
                    numberOfLines={1}
                  >
                    Vitrina: {cookie.stock_vitrina ?? 0}
                  </Text>
                </View>
                <Text style={[styles.batchText, { color: colors.textDim }]} numberOfLines={1}>
                  Lote: {batchYield}
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          {/* UNIT ECONOMICS: 3-Pill Bento */}
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={handleCardPress}
            onLongPress={handleCardLongPress}
            delayLongPress={300}
            style={[styles.econContainer, { backgroundColor: isDark ? '#141A28' : '#F8FAFC', borderColor: colors.borderSubtle }]}
          >
            <View style={styles.econBox}>
              <Text style={[styles.econLabel, { color: colors.textDim }]} numberOfLines={1} adjustsFontSizeToFit>Costo</Text>
              <Text style={[styles.econValue, { color: colors.roseLight }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {privacyMode ? '••••••' : `$${unitCost.toFixed(2)}`}
              </Text>
              <Text style={[styles.econSub, { color: colors.textDim }]} numberOfLines={1}>
                ${ingCost.toFixed(1)} + emp
              </Text>
            </View>

            <View style={[styles.econBox, styles.econBorderLeft, { borderLeftColor: colors.borderSubtle }]}>
              <Text style={[styles.econLabel, { color: colors.textDim }]} numberOfLines={1} adjustsFontSizeToFit>Precio</Text>
              <Text style={[styles.econValue, { color: colors.amberLight }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                ${salePrice.toFixed(2)}
              </Text>
              <Text style={[styles.econSub, { color: colors.textDim }]} numberOfLines={1}>individual</Text>
            </View>

            <View style={[styles.econBox, styles.econBorderLeft, { borderLeftColor: colors.borderSubtle, backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : '#ECFDF5', borderRadius: radii.sm }]}>
              <Text style={[styles.econLabel, { color: colors.emeraldLight }]} numberOfLines={1} adjustsFontSizeToFit>Ganancia</Text>
              <Text style={[styles.econValue, { color: colors.emeraldLight }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {privacyMode ? '••••••' : `+$${profitPerUnit.toFixed(2)}`}
              </Text>
              <Text style={[styles.econSub, { color: colors.emeraldLight, fontWeight: '800' }]} numberOfLines={1}>
                libre / pza
              </Text>
            </View>
          </TouchableOpacity>

          {/* META GANANCIA LOTE */}
          <View style={[styles.batchGoalBanner, { backgroundColor: isDark ? '#111724' : '#F1F5F9', borderColor: colors.borderSubtle }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, paddingRight: 6 }}>
              <Ionicons name="flag" size={13} color={colors.amberLight} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.batchGoalLabel, { color: colors.textDim }]} numberOfLines={1}>
                  Meta Lote ({batchYield} pzas)
                </Text>
                <Text style={{ fontSize: 9.5, color: colors.textMuted }} numberOfLines={1}>
                  Gasto ${batchCost.toFixed(0)} • Cobras ${batchRevenue.toFixed(0)}
                </Text>
              </View>
            </View>
            <Text style={[styles.batchGoalValue, { color: colors.emeraldLight, flexShrink: 0 }]} numberOfLines={1}>
              {privacyMode ? '••••••' : `+$${batchProfit.toFixed(2)}`}
            </Text>
          </View>

          {/* PROMO BANNER DINÁMICO */}
          {promoDetails ? (
            <View style={[styles.promoBanner, { backgroundColor: isDark ? 'rgba(168, 85, 247, 0.15)' : '#F3E8FF', borderColor: isDark ? 'rgba(168, 85, 247, 0.35)' : '#E9D5FF' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1, minWidth: 0, paddingRight: 6 }}>
                <Ionicons name="pricetag" size={12} color={colors.purpleLight} />
                <Text
                  style={[styles.promoTitle, { color: colors.purpleLight, flexShrink: 1 }]}
                  numberOfLines={1}
                >
                  {isVeryNarrow ? promoDetails.name : `${promoDetails.name} (${promoDetails.badge})`}
                </Text>
              </View>
              <Text
                style={[styles.promoValue, { color: colors.purpleLight, flexShrink: 0 }]}
                numberOfLines={1}
              >
                {privacyMode
                  ? '••••••'
                  : isVeryNarrow
                  ? `+$${promoDetails.profit.toFixed(0)}`
                  : `+$${promoDetails.profit.toFixed(2)} neta`}
              </Text>
            </View>
          ) : (
            <View style={[styles.noPromoBanner, { backgroundColor: isDark ? '#111724' : '#F8FAFC', borderColor: colors.borderSubtle }]}>
              <Ionicons name="pricetag-outline" size={11} color={colors.textDim} />
              <Text style={[styles.noPromoText, { color: colors.textDim }]} numberOfLines={1}>
                Sin promociones activas • Venta individual regular
              </Text>
            </View>
          )}

          {/* BARRA DE HORNEADO & STOCK VITRINA */}
          <View
            style={[
              styles.bakeBanner,
              {
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.08)' : '#FFFBEB',
                borderColor: isDark ? 'rgba(245, 158, 11, 0.28)' : '#FDE68A',
                paddingHorizontal: isVeryNarrow ? 8 : 12,
                paddingVertical: isVeryNarrow ? 7 : 9,
              },
            ]}
          >
            <TouchableOpacity
              onPress={() => (onEditVitrina ? onEditVitrina(cookie) : setIsAdjustVitrinaOpen(true))}
              activeOpacity={0.7}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, paddingRight: 4 }}
            >
              <Ionicons name="storefront-outline" size={isVeryNarrow ? 14 : 15} color={colors.amberLight} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text
                    style={{ fontSize: isVeryNarrow ? 11 : 11.5, fontWeight: '800', color: colors.textMain }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                  >
                    Vitrina: {cookie.stock_vitrina ?? 0} pzas
                  </Text>
                  <Ionicons name="pencil" size={10} color={colors.amberLight} />
                </View>
                <Text style={{ fontSize: 9, color: colors.textMuted }} numberOfLines={1}>
                  {(cookie.stock_vitrina ?? 0) > 0 ? 'Toca para editar' : 'Ingresar stock'}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleBakeBatch}
              disabled={isBaking}
              activeOpacity={0.8}
              style={[
                styles.bakeBtn,
                {
                  backgroundColor: colors.amberBg,
                  borderColor: colors.amberBorder,
                  opacity: isBaking ? 0.6 : 1,
                  paddingHorizontal: isVeryNarrow ? 7 : 10,
                  paddingVertical: isVeryNarrow ? 5 : 6,
                },
              ]}
            >
              {isBaking ? (
                <ActivityIndicator size="small" color={colors.amberLight} />
              ) : (
                <>
                  <Ionicons name="flame" size={12} color={colors.amberLight} />
                  <Text style={[styles.bakeBtnText, { color: colors.amberLight, fontSize: isVeryNarrow ? 10 : 11 }]}>
                    {isVeryNarrow ? `+ Cocina (+${batchYield})` : `+ Preparar (+${batchYield})`}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* BOTONES DE ACCIÓN */}
          <View style={{ flexDirection: 'row', gap: isVeryNarrow ? 6 : 8, marginTop: 4 }}>
            {onInspect && (
              <Button
                title="Producto"
                variant="secondary"
                size="sm"
                onPress={() => onInspect(cookie)}
                icon={<Ionicons name="book-outline" size={14} color={colors.textMain} />}
                style={{ flex: 1, minWidth: 0 }}
              />
            )}
            <Button
              title={
                isVeryNarrow
                  ? `Vender $${cookie.sale_price.toFixed(0)}`
                  : isNarrow
                  ? `Vender $${cookie.sale_price.toFixed(2)}`
                  : `Vender ($${cookie.sale_price.toFixed(2)})`
              }
              variant="amber"
              size="sm"
              onPress={() => onSell(cookie)}
              icon={<Ionicons name="cart" size={15} color="#ffffff" />}
              style={{ flex: isVeryNarrow ? 1.4 : 1.7, minWidth: 0 }}
            />
          </View>
        </Animated.View>
      </DoubleBezelCard>

      {/* Sticker Generator Modal */}
      <StickerGeneratorModal
        visible={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        cookie={cookie}
      />

      {/* Adjust Vitrina Stock Modal */}
      <AdjustVitrinaModal
        visible={isAdjustVitrinaOpen}
        cookie={cookie}
        onClose={() => setIsAdjustVitrinaOpen(false)}
        onSaveStock={adjustCookieStock}
      />
    </>
  );
};

const styles = StyleSheet.create({
  cardWrapper: {
    padding: 12,
    marginBottom: 14,
  },
  cardHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  imageWrapper: {
    width: 66,
    height: 66,
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  floatingPricePill: {
    position: 'absolute',
    bottom: 3,
    right: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radii.pill,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  floatingPriceText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  cookieName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginRight: 6,
  },
  cookieDesc: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  badgeRow: {
    marginTop: 5,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  marginBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: radii.pill,
  },
  marginBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  vitrinaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  vitrinaBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  bakeBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  bakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  bakeBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  batchText: {
    fontSize: 11,
    fontWeight: '600',
  },
  econContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: radii.md,
    paddingVertical: 9,
    paddingHorizontal: 8,
    marginTop: 10,
    marginBottom: 6,
    borderWidth: 1,
  },
  econBox: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: 2,
  },
  econBorderLeft: {
    borderLeftWidth: 1,
  },
  econLabel: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  econValue: {
    fontSize: 15,
    fontWeight: '900',
    marginVertical: 2,
    letterSpacing: -0.3,
  },
  econSub: {
    fontSize: 9,
  },
  batchGoalBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  batchGoalLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  batchGoalValue: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  promoBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  promoTitle: {
    fontSize: 11,
    fontWeight: '800',
  },
  promoValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  noPromoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  noPromoText: {
    fontSize: 10,
    fontWeight: '600',
  },
  faceContainer: {
    width: '100%',
    backfaceVisibility: 'hidden',
  },
  backHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  backHeaderTitle: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  backCookieTitle: {
    fontSize: 16,
    fontWeight: '900',
    marginTop: 1,
  },
  flipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  flipBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  miniFlipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  techGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  techBox: {
    padding: 7,
    borderRadius: radii.sm,
    borderWidth: 1,
  },
  techBoxLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  techBoxValue: {
    fontSize: 13,
    fontWeight: '900',
    marginTop: 2,
  },
  techBoxSub: {
    fontSize: 9,
    marginTop: 1,
  },
  backActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  backActionBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
