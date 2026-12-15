import React, { useEffect, useRef, useState } from 'react';
import { Linking, View, Text, TextInput, TouchableOpacity, ActivityIndicator, Share, ScrollView, StyleSheet, Animated, Easing, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '../../stores/app.store';
import { MobileApiService, LicenseOrder } from '../../services/api';

const PLANS = [
  { id: 'demo', name: 'Demo', duration: '7 días', price: 0 },
  { id: 'trimestral', name: 'Trimestral', duration: '3 meses', price: 450 },
  { id: 'semestral', name: 'Semestral', duration: '6 meses', price: 800 },
  { id: 'anual', name: 'Anual', duration: '12 meses', price: 1400 },
  { id: 'permanente', name: 'Permanente', duration: 'Para siempre', price: 3500 },
];

const BG = '#0b0a10';
const A = '#fb923c';
const B = '#f43f5e';

/** Pantalla de activación (oscura, animada). Pide el token que entrega el proveedor. */
export const ActivationScreen: React.FC = () => {
  const { license, activateLicense, loadLicense, businessName, businessLogo } = useAppStore();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(false);
  const [tab, setTab] = useState<'buy' | 'token'>('buy');
  const [plans, setPlans] = useState(PLANS.map((p) => ({ ...p, card: false })));
  const [plan, setPlan] = useState('anual');
  const [buyer, setBuyer] = useState('');
  const [order, setOrder] = useState<LicenseOrder | null>(null);
  const [buying, setBuying] = useState('');

  const enter = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const blob = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(blob, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(blob, { toValue: 0, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ])).start();
  }, []);

  useEffect(() => { MobileApiService.getLicensePlans().then((r) => setPlans(r.plans)).catch(() => undefined); }, []);

  // Con un pedido abierto, consulta cada 5 s y se activa sola al recibir el token.
  useEffect(() => {
    if (!order || order.status === 'entregado') return;
    const t = setInterval(async () => {
      try {
        const o = await MobileApiService.getLicenseOrder(order.id, true);
        setOrder(o);
        if (o.status === 'entregado' && o.token) {
          await activateLicense(o.token);
          setDone(true);
          Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
        }
      } catch { /* reintenta en el siguiente ciclo */ }
    }, 5000);
    return () => clearInterval(t);
  }, [order?.id, order?.status]);

  const buy = async (method: 'whatsapp' | 'tarjeta') => {
    setBuying(method); setError('');
    try {
      const o = await MobileApiService.createLicenseOrder(plan, method, buyer);
      setOrder(o);
      const url = method === 'tarjeta' ? o.checkout_url : o.whatsapp_url;
      if (url) await Linking.openURL(url);
    } catch (e: any) { setError(e?.message || 'No se pudo crear el pedido.'); } finally { setBuying(''); }
  };

  const submit = async () => {
    setBusy(true); setError('');
    try {
      await activateLicense(token.trim());
      setDone(true);
      Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    } catch (e: any) {
      setError(e?.message || 'No se pudo activar.');
      Animated.sequence([-10, 10, -8, 8, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 70, useNativeDriver: true })) as any).start();
    } finally { setBusy(false); }
  };

  const share = async () => {
    if (!license) return;
    try { await Share.share({ message: license.install_code }); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* cancelado */ }
  };

  const msg = error || (license?.message && license.message !== 'Falta activar el sistema.' ? license.message : '');
  const disabled = busy || token.trim().length < 10;
  const rise = (d: number) => ({
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24 + d, 0] }) }],
  });

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Animated.View style={[styles.blob, { backgroundColor: A, top: -120, left: -100, transform: [{ translateX: blob.interpolate({ inputRange: [0, 1], outputRange: [0, 90] }) }, { translateY: blob.interpolate({ inputRange: [0, 1], outputRange: [0, 70] }) }] }]} />
      <Animated.View style={[styles.blob, { backgroundColor: B, bottom: -140, right: -120, transform: [{ translateX: blob.interpolate({ inputRange: [0, 1], outputRange: [0, -80] }) }, { translateY: blob.interpolate({ inputRange: [0, 1], outputRange: [0, -60] }) }] }]} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Animated.View style={[styles.brand, rise(0)]}>
          <LinearGradient colors={[A, B]} style={styles.logo}>
            {businessLogo ? <Image source={{ uri: businessLogo }} style={styles.logoImg} /> : <Ionicons name="storefront" size={22} color="#fff" />}
          </LinearGradient>
          <Text style={styles.brandName}>{businessName}</Text>
        </Animated.View>

        <Animated.View style={[{ alignItems: 'center' }, rise(10)]}>
          <View style={styles.pill}><View style={styles.dot} /><Text style={styles.pillText}>Licencia pendiente de activación</Text></View>
          <Text style={styles.h1}>Tu punto de venta,{'\n'}<Text style={{ color: B }}>listo para arrancar.</Text></Text>
        </Animated.View>

        <Animated.View style={[styles.card, rise(30), { transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [54, 0] }) }, { translateX: shake }] }]}>
          {done ? (
            <View style={{ alignItems: 'center', paddingVertical: 24, gap: 8 }}>
              <Animated.View style={{ transform: [{ scale: pop }] }}><Ionicons name="checkmark-circle" size={84} color="#4ade80" /></Animated.View>
              <Text style={styles.title}>¡Sistema activado!</Text>
              <Text style={styles.text}>Preparando tu punto de venta…</Text>
            </View>
          ) : (
            <>
              <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }}>
                <LinearGradient colors={[A, B]} style={styles.keyBox}><Ionicons name="key" size={26} color="#fff" /></LinearGradient>
              </Animated.View>
              <Text style={styles.title}>Activa tu sistema</Text>

              {!license ? (
                <>
                  <Text style={styles.text}>No se pudo conectar con el servidor. Revisa tu conexión (el servidor gratuito puede tardar ~1 minuto en despertar) e intenta de nuevo.</Text>
                  <TouchableOpacity activeOpacity={0.85} onPress={loadLicense}>
                    <LinearGradient colors={[A, B]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.button}>
                      <Ionicons name="refresh" size={18} color="#fff" /><Text style={styles.buttonText}>Reintentar</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <View style={styles.tabs}>
                    {([['buy', 'Comprar licencia'], ['token', 'Ya tengo mi token']] as const).map(([k, l]) => (
                      <TouchableOpacity key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && styles.tabOn]}>
                        <Text style={[styles.tabText, tab === k && { color: '#fff' }]}>{l}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {tab === 'buy' ? (order ? (
                    <View style={{ gap: 8 }}>
                      <View style={styles.wait}><ActivityIndicator color={A} /><Text style={styles.text}>Esperando tu licencia… esta pantalla se activará sola.</Text></View>
                      <Text style={styles.text}>{order.status === 'pendiente' ? '• Esperando confirmación del pago' : '✓ Pago confirmado'}{order.status === 'entregado' ? '\n✓ Licencia entregada' : ''}</Text>
                      <TouchableOpacity onPress={() => Linking.openURL(order.whatsapp_url)}><Text style={styles.link}>Abrir WhatsApp otra vez</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => setOrder(null)}><Text style={styles.link}>Cambiar de plan</Text></TouchableOpacity>
                    </View>
                  ) : (
                    <View style={{ gap: 10 }}>
                      <View style={styles.plans}>
                        {plans.map((p) => (
                          <TouchableOpacity key={p.id} onPress={() => setPlan(p.id)} style={[styles.planBox, plan === p.id && styles.planOn]}>
                            <Text style={styles.planName}>{p.name}</Text>
                            <Text style={styles.planSub}>{p.duration}</Text>
                            <Text style={styles.planPrice}>{p.price > 0 ? `$${p.price} MXN` : 'Gratis'}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput value={buyer} onChangeText={setBuyer} placeholder="Nombre de tu negocio" placeholderTextColor="rgba(255,255,255,0.35)" maxLength={60} style={[styles.input, { minHeight: 0 }]} />
                      {!!error && <View style={styles.err}><Ionicons name="alert-circle" size={16} color="#fecdd3" /><Text style={styles.errText}>{error}</Text></View>}
                      {(() => {
                        const nameOk = buyer.trim().length >= 2;
                        const cardOk = !!plans.find((p) => p.id === plan)?.card;
                        return (
                          <>
                            <Text style={styles.step}>Elige cómo pagar</Text>
                            <TouchableOpacity disabled={!!buying || !cardOk || !nameOk} onPress={() => buy('tarjeta')} activeOpacity={0.85} style={{ opacity: !cardOk || !nameOk ? 0.4 : 1 }}>
                              <LinearGradient colors={[A, B]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.button}>
                                {buying === 'tarjeta' ? <ActivityIndicator color="#fff" /> : <><Ionicons name="card" size={18} color="#fff" /><Text style={styles.buttonText}>Pagar con tarjeta</Text></>}
                              </LinearGradient>
                            </TouchableOpacity>
                            <TouchableOpacity disabled={!!buying || !nameOk} onPress={() => buy('whatsapp')} activeOpacity={0.85} style={{ opacity: !nameOk ? 0.4 : 1 }}>
                              <LinearGradient colors={['#22c55e', '#16a34a']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.button}>
                                {buying === 'whatsapp' ? <ActivityIndicator color="#fff" /> : <><Ionicons name="swap-horizontal" size={18} color="#fff" /><Text style={styles.buttonText}>Pagar por transferencia</Text></>}
                              </LinearGradient>
                            </TouchableOpacity>
                            {!nameOk && <Text style={styles.foot}>Escribe el nombre de tu negocio para continuar.</Text>}
                            {nameOk && !cardOk && <Text style={styles.foot}>La tarjeta no está disponible para este plan; usa transferencia.</Text>}
                          </>
                        );
                      })()}
                    </View>
                  )) : (<>
                  <Text style={styles.step}>① Envía este código a tu proveedor</Text>
                  <TouchableOpacity onPress={share} style={styles.codeBox} activeOpacity={0.8}>
                    <Text selectable style={styles.code}>{license.install_code}</Text>
                    <Ionicons name={copied ? 'checkmark' : 'share-outline'} size={20} color={copied ? '#4ade80' : '#cbd5e1'} />
                  </TouchableOpacity>

                  <Text style={styles.step}>② Pega tu token de activación</Text>
                  <TextInput
                    value={token} onChangeText={setToken} placeholder="MP1.…" placeholderTextColor="rgba(255,255,255,0.35)"
                    autoCapitalize="none" autoCorrect={false} multiline style={styles.input}
                  />
                  {!!msg && <View style={styles.err}><Ionicons name="alert-circle" size={16} color="#fecdd3" /><Text style={styles.errText}>{msg}</Text></View>}
                  <TouchableOpacity disabled={disabled} onPress={submit} activeOpacity={0.85} style={{ opacity: disabled ? 0.45 : 1 }}>
                    <LinearGradient colors={[A, B]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.button}>
                      {busy ? <ActivityIndicator color="#fff" /> : <><Ionicons name="flash" size={18} color="#fff" /><Text style={styles.buttonText}>Activar ahora</Text></>}
                    </LinearGradient>
                  </TouchableOpacity>
                  <Text style={styles.foot}>🔒 Licencia firmada digitalmente · solo funciona en este equipo</Text>
                  </>)}
                </>
              )}
            </>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  blob: { position: 'absolute', width: 320, height: 320, borderRadius: 160, opacity: 0.35 },
  container: { flexGrow: 1, padding: 22, justifyContent: 'center', gap: 22, maxWidth: 520, width: '100%', alignSelf: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  logo: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImg: { width: '100%', height: '100%' },
  brandName: { color: '#f5f3ff', fontSize: 18, fontWeight: '800' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(255,255,255,0.06)', marginBottom: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#f59e0b' },
  pillText: { color: 'rgba(245,243,255,0.7)', fontSize: 12 },
  h1: { color: '#f5f3ff', fontSize: 30, fontWeight: '800', textAlign: 'center', lineHeight: 36 },
  card: { padding: 20, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', gap: 10 },
  keyBox: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#f5f3ff', fontSize: 22, fontWeight: '800' },
  text: { color: 'rgba(245,243,255,0.68)', fontSize: 14, lineHeight: 20 },
  step: { color: 'rgba(245,243,255,0.7)', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6 },
  codeBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)', backgroundColor: 'rgba(0,0,0,0.3)' },
  code: { color: '#fdba74', fontSize: 17, fontWeight: '800', letterSpacing: 1.5 },
  input: { minHeight: 96, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(0,0,0,0.3)', color: '#f5f3ff', fontSize: 13, textAlignVertical: 'top' },
  err: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: 12, backgroundColor: 'rgba(244,63,94,0.15)', borderWidth: 1, borderColor: 'rgba(244,63,94,0.45)' },
  errText: { color: '#fecdd3', fontSize: 13, flex: 1, lineHeight: 18 },
  button: { flexDirection: 'row', gap: 8, paddingVertical: 15, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', marginTop: 4 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  tabOn: { backgroundColor: '#f97316' },
  tabText: { color: 'rgba(245,243,255,0.7)', fontWeight: '700', fontSize: 13 },
  plans: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  planBox: { width: '48%', flexGrow: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(0,0,0,0.25)' },
  planOn: { borderColor: A, backgroundColor: 'rgba(251,146,60,0.14)' },
  planName: { color: '#f5f3ff', fontWeight: '800' },
  planSub: { color: 'rgba(245,243,255,0.6)', fontSize: 12 },
  planPrice: { color: '#fdba74', fontWeight: '800', marginTop: 4 },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: 'rgba(251,146,60,0.1)', borderWidth: 1, borderColor: 'rgba(251,146,60,0.35)' },
  link: { color: '#fdba74', fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
  foot: { color: 'rgba(245,243,255,0.5)', fontSize: 11, textAlign: 'center', marginTop: 4 },
});
