import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Alert, TextInput, Modal, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/stores/authStore';
import { Button } from '../../src/components/ui';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';
import { getSafeErrorMessage } from '../../src/utils/security';

interface Transaction {
  transaction_id: string;
  amount_usd: number;
  type: string;
  status: string;
  description: string;
  created_at: string;
}

export default function WalletScreen() {
  const { user, refreshUser } = useAuthStore();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [transactions, setTransactions]           = useState<Transaction[]>([]);
  const [refreshing, setRefreshing]               = useState(false);
  const [exchangeRate, setExchangeRate]           = useState<number>(50);
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [rechargeAmount, setRechargeAmount]       = useState('');
  const [rechargeRef, setRechargeRef]             = useState('');
  const [rechargeMethod, setRechargeMethod]       = useState('pago_movil');
  const [rechargeLoading, setRechargeLoading]     = useState(false);
  const [withdrawAmount, setWithdrawAmount]       = useState('');
  const [withdrawBank, setWithdrawBank]           = useState('');
  const [withdrawPhone, setWithdrawPhone]         = useState('');
  const [withdrawCedula, setWithdrawCedula]       = useState('');
  const [withdrawLoading, setWithdrawLoading]     = useState(false);

  const walletBalance    = user?.wallet_balance || 0;
  const walletHeld       = user?.wallet_held || 0;
  const availableBalance = walletBalance - walletHeld;

  const fetchData = async () => {
    try {
      const [txRes, rateRes] = await Promise.all([
        api.get(API_ROUTES.wallet.transactions),
        api.get(API_ROUTES.wallet.exchangeRate),
      ]);
      setTransactions(txRes.data || []);
      setExchangeRate(rateRes.data.usd_to_bs || 50);
    } catch (error) {
      console.error('Error fetching wallet data:', error);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshUser(), fetchData()]);
    setRefreshing(false);
  };

  const handleRecharge = async () => {
    const amountBs = parseFloat(rechargeAmount);
    if (!amountBs || amountBs <= 0) { Alert.alert('Error', 'Ingresa un monto válido'); return; }
    if (!rechargeRef.trim()) { Alert.alert('Error', 'Ingresa la referencia del pago'); return; }
    setRechargeLoading(true);
    try {
      const idempotencyKey = `recharge-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await api.post(API_ROUTES.wallet.recharge,
        { amount_bs: amountBs, payment_method: rechargeMethod, reference: rechargeRef.trim() },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      );
      Alert.alert('Éxito', `Recarga de $${(amountBs / exchangeRate).toFixed(2)} USD procesada`);
      setShowRechargeModal(false); setRechargeAmount(''); setRechargeRef('');
      await Promise.all([refreshUser(), fetchData()]);
    } catch (error: any) {
      Alert.alert(
        'Error',
        getSafeErrorMessage(error, 'No se pudo procesar la recarga', {
          400: 'Revisa los datos de la recarga e inténtalo de nuevo.',
          409: 'La recarga ya fue procesada o está duplicada.',
          422: 'Revisa el monto y la referencia de pago.',
        })
      );
    } finally { setRechargeLoading(false); }
  };

  const handleWithdraw = async () => {
    const amountUsd = parseFloat(withdrawAmount);
    if (!amountUsd || amountUsd <= 0) { Alert.alert('Error', 'Ingresa un monto válido'); return; }
    if (amountUsd > availableBalance) { Alert.alert('Error', 'Saldo insuficiente'); return; }
    setWithdrawLoading(true);
    try {
      const idempotencyKey = `withdraw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await api.post(API_ROUTES.wallet.withdraw,
        { amount_usd: amountUsd, bank_name: withdrawBank, phone: withdrawPhone, cedula: withdrawCedula },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      );
      Alert.alert('Éxito', 'Solicitud de retiro enviada');
      setShowWithdrawModal(false); setWithdrawAmount(''); setWithdrawBank(''); setWithdrawPhone(''); setWithdrawCedula('');
      await Promise.all([refreshUser(), fetchData()]);
    } catch (error: any) {
      Alert.alert(
        'Error',
        getSafeErrorMessage(error, 'Error en el retiro', {
          400: 'Revisa los datos del retiro e inténtalo de nuevo.',
          409: 'La solicitud de retiro ya fue procesada o está duplicada.',
          422: 'Revisa el monto y los datos bancarios.',
        })
      );
    } finally { setWithdrawLoading(false); }
  };

  const renderTransaction = (tx: Transaction) => {
    const isPositive = tx.amount_usd > 0;
    return (
      <View key={tx.transaction_id} style={styles.txItem}>
        <View style={[styles.txIcon, { backgroundColor: isPositive ? colors.primary + '20' : colors.accent + '20' }]}>
          <Ionicons name={isPositive ? 'arrow-down' : 'arrow-up'} size={18} color={isPositive ? colors.primary : colors.accent} />
        </View>
        <View style={styles.txInfo}>
          <Text style={styles.txDesc} numberOfLines={1}>{tx.description || tx.type}</Text>
          <View style={styles.txStatus}>
            <Ionicons
              name={tx.status === 'completed' ? 'checkmark-circle' : tx.status === 'pending' ? 'time' : 'close-circle'}
              size={12}
              color={tx.status === 'completed' ? colors.success : tx.status === 'pending' ? colors.warning : colors.accent}
            />
            <Text style={styles.txStatusText}>{tx.status}</Text>
          </View>
        </View>
        <View style={styles.txAmountContainer}>
          <Text style={[styles.txAmount, { color: isPositive ? colors.primary : colors.accent }]}>
            {isPositive ? '+' : ''}{tx.amount_usd.toFixed(2)} $
          </Text>
          <Text style={styles.txDate}>{new Date(tx.created_at).toLocaleDateString('es-VE')}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>WALLET</Text>

        <View style={styles.balanceCard}>
          <View style={styles.balanceGlow} />
          <Text style={styles.balanceLabel}>Balance disponible</Text>
          <View style={styles.balanceRow}>
            <Text style={styles.balanceAmount}>${availableBalance.toFixed(2)}</Text>
            <Text style={styles.balanceCurrency}>USD</Text>
          </View>
          <Text style={styles.balanceBs}>≈ Bs {(availableBalance * exchangeRate).toFixed(2)}</Text>
          {walletHeld > 0 && (
            <View style={styles.heldRow}>
              <Ionicons name="lock-closed" size={12} color={colors.warning} />
              <Text style={styles.heldText}>${walletHeld.toFixed(2)} en garantía</Text>
            </View>
          )}
          <View style={styles.rateBox}>
            <Text style={styles.rateLabel}>Tasa actual</Text>
            <Text style={styles.rateValue}>1 USD = {exchangeRate.toFixed(2)} Bs</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.actionBtnPrimary} onPress={() => setShowRechargeModal(true)}>
            <Ionicons name="add" size={22} color={colors.textOnPrimary} />
            <Text style={styles.actionBtnPrimaryText}>RECARGAR</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtnOutline} onPress={() => setShowWithdrawModal(true)}>
            <Ionicons name="remove" size={22} color={colors.primary} />
            <Text style={styles.actionBtnOutlineText}>RETIRAR</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Historial</Text>
        {transactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="receipt-outline" size={48} color={colors.textLight} />
            <Text style={styles.emptyText}>No hay transacciones</Text>
          </View>
        ) : (
          <View style={styles.txList}>{transactions.slice(0, 15).map(renderTransaction)}</View>
        )}
      </ScrollView>

      <Modal visible={showRechargeModal} animationType="slide" transparent onRequestClose={() => setShowRechargeModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Recargar Wallet</Text>
              <TouchableOpacity onPress={() => setShowRechargeModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalLabel}>Método de pago</Text>
              <View style={styles.methodRow}>
                <TouchableOpacity style={[styles.methodBtn, rechargeMethod === 'pago_movil' && styles.methodBtnActive]} onPress={() => setRechargeMethod('pago_movil')}>
                  <Ionicons name="phone-portrait" size={24} color={rechargeMethod === 'pago_movil' ? colors.primary : colors.textSecondary} />
                  <Text style={[styles.methodBtnText, rechargeMethod === 'pago_movil' && { color: colors.primary }]}>Pago Móvil</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.methodBtn, rechargeMethod === 'binance_pay' && styles.methodBtnActive]} onPress={() => setRechargeMethod('binance_pay')}>
                  <Ionicons name="qr-code" size={24} color={rechargeMethod === 'binance_pay' ? colors.primary : colors.textSecondary} />
                  <Text style={[styles.methodBtnText, rechargeMethod === 'binance_pay' && { color: colors.primary }]}>Binance Pay</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.modalLabel}>Monto en Bs</Text>
              <TextInput style={styles.modalInput} placeholder="0.00" value={rechargeAmount} onChangeText={setRechargeAmount} keyboardType="numeric" placeholderTextColor={colors.textLight} />
              {rechargeAmount ? <Text style={styles.conversionText}>≈ ${(parseFloat(rechargeAmount) / exchangeRate).toFixed(2)} USD</Text> : null}
              <Text style={styles.modalLabel}>Referencia de pago</Text>
              <TextInput style={styles.modalInput} placeholder="Últimos 6 dígitos" value={rechargeRef} onChangeText={setRechargeRef} keyboardType="numeric" placeholderTextColor={colors.textLight} />
              <Button title="CONFIRMAR RECARGA" onPress={handleRecharge} loading={rechargeLoading} style={{ marginTop: SPACING.lg, marginBottom: SPACING.lg }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={showWithdrawModal} animationType="slide" transparent onRequestClose={() => setShowWithdrawModal(false)}>
        <KeyboardAvoidingView style={styles.modalOverlay} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Retirar a Pago Móvil</Text>
              <TouchableOpacity onPress={() => setShowWithdrawModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalLabel}>Monto en USD</Text>
              <TextInput style={styles.modalInput} placeholder="0.00" value={withdrawAmount} onChangeText={setWithdrawAmount} keyboardType="numeric" placeholderTextColor={colors.textLight} />
              {withdrawAmount ? <Text style={styles.conversionText}>Recibirás ≈ Bs {(parseFloat(withdrawAmount) * exchangeRate).toFixed(2)}</Text> : null}
              <Text style={styles.modalLabel}>Banco</Text>
              <TextInput style={styles.modalInput} placeholder="Ej: Banesco, Provincial..." value={withdrawBank} onChangeText={setWithdrawBank} placeholderTextColor={colors.textLight} />
              <Text style={styles.modalLabel}>Teléfono</Text>
              <TextInput style={styles.modalInput} placeholder="0412..." value={withdrawPhone} onChangeText={setWithdrawPhone} keyboardType="phone-pad" placeholderTextColor={colors.textLight} />
              <Text style={styles.modalLabel}>Cédula</Text>
              <TextInput style={styles.modalInput} placeholder="V-12345678" value={withdrawCedula} onChangeText={setWithdrawCedula} placeholderTextColor={colors.textLight} />
              <Button title="SOLICITAR RETIRO" onPress={handleWithdraw} loading={withdrawLoading} style={{ marginTop: SPACING.lg, marginBottom: SPACING.lg }} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container:    { flex: 1, backgroundColor: colors.background },
    scrollView:   { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: SPACING.xxl },
    pageTitle:    { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2, marginBottom: SPACING.md },

    balanceCard: { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.md, overflow: 'hidden' },
    balanceGlow: { position: 'absolute', top: -40, right: -40, width: 120, height: 120, borderRadius: 60, backgroundColor: colors.primary, opacity: 0.1 },
    balanceLabel: { fontSize: FONT_SIZE.md, color: colors.textSecondary },
    balanceRow:   { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.sm, marginTop: SPACING.xs },
    balanceAmount: { fontSize: 44, fontWeight: 'bold', color: colors.text },
    balanceCurrency: { fontSize: FONT_SIZE.lg, color: colors.textSecondary },
    balanceBs:    { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.xs },
    heldRow:      { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginTop: SPACING.sm },
    heldText:     { fontSize: FONT_SIZE.sm, color: colors.warning },
    rateBox:      { marginTop: SPACING.md, padding: SPACING.sm + 2, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rateLabel:    { fontSize: FONT_SIZE.xs, color: colors.textLight },
    rateValue:    { fontSize: FONT_SIZE.sm, color: colors.primary, fontWeight: '600' },

    actionRow:           { flexDirection: 'row', gap: SPACING.md, marginBottom: SPACING.lg },
    actionBtnPrimary:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, backgroundColor: colors.primary, paddingVertical: SPACING.md + 2, borderRadius: BORDER_RADIUS.lg },
    actionBtnPrimaryText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: FONT_SIZE.md, letterSpacing: 1 },
    actionBtnOutline:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, paddingVertical: SPACING.md + 2, borderRadius: BORDER_RADIUS.lg, borderWidth: 1.5, borderColor: colors.primary },
    actionBtnOutlineText: { color: colors.primary, fontWeight: '700', fontSize: FONT_SIZE.md, letterSpacing: 1 },

    sectionTitle:  { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md, letterSpacing: 1 },
    txList:        { backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
    txItem:        { flexDirection: 'row', alignItems: 'center', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
    txIcon:        { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: SPACING.md },
    txInfo:        { flex: 1 },
    txDesc:        { fontSize: FONT_SIZE.md, color: colors.text, fontWeight: '500' },
    txStatus:      { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    txStatusText:  { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    txAmountContainer: { alignItems: 'flex-end' },
    txAmount:      { fontSize: FONT_SIZE.md, fontWeight: '600' },
    txDate:        { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    emptyContainer: { alignItems: 'center', paddingVertical: SPACING.xxl },
    emptyText:     { fontSize: FONT_SIZE.md, color: colors.textSecondary, marginTop: SPACING.md },

    modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
    modalContent:  { backgroundColor: colors.surface, borderTopLeftRadius: BORDER_RADIUS.xxl, borderTopRightRadius: BORDER_RADIUS.xxl, padding: SPACING.lg, paddingBottom: SPACING.xxl, borderWidth: 1, borderColor: colors.border },
    modalHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.lg },
    modalTitle:    { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text, letterSpacing: 1 },
    modalLabel:    { fontSize: FONT_SIZE.sm, fontWeight: '500', color: colors.textSecondary, marginBottom: SPACING.sm, marginTop: SPACING.md, letterSpacing: 0.5 },
    modalInput:    { backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, padding: SPACING.md, fontSize: FONT_SIZE.lg, color: colors.text, minHeight: 48 },
    conversionText: { fontSize: FONT_SIZE.sm, color: colors.primary, marginTop: SPACING.xs },
    methodRow:     { flexDirection: 'row', gap: SPACING.md },
    methodBtn:     { flex: 1, padding: SPACING.md, borderRadius: BORDER_RADIUS.xl, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: SPACING.sm },
    methodBtnActive: { borderColor: colors.primary, backgroundColor: colors.primary + '15' },
    methodBtnText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
  });
}
