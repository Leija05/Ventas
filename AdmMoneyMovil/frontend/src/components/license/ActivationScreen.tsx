import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Share, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../../theme';
import { useAppStore } from '../../stores/app.store';

/** Pantalla de activación: pide el token que entrega el proveedor. */
export const ActivationScreen: React.FC = () => {
  const colors = useThemeColors();
  const { license, activateLicense, loadLicense } = useAppStore();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await activateLicense(token.trim());
    } catch (e: any) {
      setError(e?.message || 'No se pudo activar.');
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
      <Ionicons name="key-outline" size={44} color={colors.brand} />
      <Text style={[styles.title, { color: colors.textMain }]}>Activa tu sistema</Text>

      {!license ? (
        <>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.
          </Text>
          <TouchableOpacity style={[styles.button, { backgroundColor: colors.brand }]} onPress={loadLicense}>
            <Text style={styles.buttonText}>Reintentar</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            1. Envía este código de instalación a tu proveedor.{'\n'}2. Pega aquí el token que te entregue.
          </Text>
          <TouchableOpacity
            onPress={() => Share.share({ message: license.install_code })}
            style={[styles.codeBox, { borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          >
            <Text selectable style={[styles.code, { color: colors.textMain }]}>{license.install_code}</Text>
            <Ionicons name="share-outline" size={20} color={colors.textMuted} />
          </TouchableOpacity>
          <TextInput
            value={token}
            onChangeText={setToken}
            placeholder="Pega aquí tu token (MP1.…)"
            placeholderTextColor={colors.textDim}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            style={[styles.input, { color: colors.textMain, borderColor: colors.borderSubtle, backgroundColor: colors.bgCard }]}
          />
          {!!(error || (license.message && license.message !== 'Falta activar el sistema.')) && (
            <Text style={styles.error}>{error || license.message}</Text>
          )}
          <TouchableOpacity
            disabled={busy || token.trim().length < 10}
            onPress={submit}
            style={[styles.button, { backgroundColor: colors.brand, opacity: busy || token.trim().length < 10 ? 0.5 : 1 }]}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Activar</Text>}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, justifyContent: 'center', alignItems: 'stretch', gap: 14 },
  title: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  text: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  codeBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed' },
  code: { fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  input: { minHeight: 96, padding: 12, borderRadius: 12, borderWidth: 1, fontSize: 13, textAlignVertical: 'top' },
  error: { color: '#DC2626', fontSize: 13, textAlign: 'center' },
  button: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
