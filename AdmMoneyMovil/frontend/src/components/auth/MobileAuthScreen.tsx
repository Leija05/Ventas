import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../../theme';
import { useAppStore } from '../../stores/app.store';

export const MobileAuthScreen: React.FC = () => {
  const colors = useThemeColors();
  const { authStatus, businessName, setupAdmin, login, pinLogin } = useAppStore();
  const needsSetup = authStatus && !authStatus.initialized;

  const [mode, setMode] = useState<'password' | 'pin'>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [fullName, setFullName] = useState('');
  const [bizName, setBizName] = useState(businessName || 'Mi Puesto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setBusy(true);
    setError('');
    try {
      if (needsSetup) {
        await setupAdmin({
          username: username.trim(),
          password,
          full_name: fullName.trim() || 'Dueño',
          pin: pin.trim() || undefined,
          business_name: bizName.trim(),
        });
      } else if (mode === 'pin') {
        await pinLogin(pin.trim());
      } else {
        await login(username.trim(), password);
      }
    } catch (e: any) {
      setError(e?.message || 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bgPrimary }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Ionicons name={needsSetup ? 'person-add-outline' : 'lock-closed-outline'} size={42} color={colors.brand} />
      <Text style={[styles.title, { color: colors.textMain }]}>
        {needsSetup ? 'Configura tu cuenta' : businessName || 'Iniciar Sesión'}
      </Text>
      <Text style={[styles.sub, { color: colors.textMuted }]}>
        {needsSetup
          ? 'Crea tu usuario administrador y PIN para proteger tu caja y reportes.'
          : 'Accede con tu usuario o PIN rápido de cajero.'}
      </Text>

      {!needsSetup && (
        <View style={[styles.tabsRow, { backgroundColor: colors.bgTertiary, borderColor: colors.borderSubtle }]}>
          <TouchableOpacity
            onPress={() => { setMode('password'); setError(''); }}
            style={[styles.tabBtn, mode === 'password' && { backgroundColor: colors.bgCard }]}
          >
            <Text style={[styles.tabTxt, { color: mode === 'password' ? colors.textMain : colors.textMuted }]}>Usuario</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => { setMode('pin'); setError(''); }}
            style={[styles.tabBtn, mode === 'pin' && { backgroundColor: colors.bgCard }]}
          >
            <Text style={[styles.tabTxt, { color: mode === 'pin' ? colors.textMain : colors.textMuted }]}>PIN Rápido</Text>
          </TouchableOpacity>
        </View>
      )}

      {needsSetup && (
        <>
          <TextInput
            value={bizName}
            onChangeText={setBizName}
            placeholder="Nombre del negocio"
            placeholderTextColor={colors.textDim}
            style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          />
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Tu nombre completo"
            placeholderTextColor={colors.textDim}
            style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          />
        </>
      )}

      {(needsSetup || mode === 'password') && (
        <>
          <TextInput
            value={username}
            onChangeText={setUsername}
            placeholder="Usuario"
            placeholderTextColor={colors.textDim}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Contraseña (mín. 6)"
            placeholderTextColor={colors.textDim}
            secureTextEntry
            style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          />
        </>
      )}

      {(needsSetup || mode === 'pin') && (
        <TextInput
          value={pin}
          onChangeText={setPin}
          placeholder={needsSetup ? 'PIN rápido opcional (4 dígitos)' : 'PIN de 4-6 dígitos'}
          placeholderTextColor={colors.textDim}
          keyboardType="numeric"
          secureTextEntry
          maxLength={6}
          style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard, textAlign: mode === 'pin' ? 'center' : 'left', letterSpacing: mode === 'pin' ? 6 : 0 }]}
        />
      )}

      {!!error && <Text style={styles.error}>{error}</Text>}

      <TouchableOpacity
        disabled={busy}
        onPress={handleSubmit}
        style={[styles.button, { backgroundColor: colors.brand, opacity: busy ? 0.6 : 1 }]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{needsSetup ? 'Crear Cuenta y Entrar' : 'Entrar'}</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', alignItems: 'stretch', gap: 12 },
  title: { fontSize: 23, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 13.5, textAlign: 'center', lineHeight: 19, marginBottom: 4 },
  tabsRow: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1, gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  tabTxt: { fontSize: 13, fontWeight: '700' },
  input: { paddingHorizontal: 14, paddingVertical: 13, borderRadius: 12, borderWidth: 1, fontSize: 14.5 },
  error: { color: '#DC2626', fontSize: 13, textAlign: 'center', fontWeight: '600' },
  button: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
