import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import { Button } from '../../src/components/ui';
import { marketApi } from '../../src/api/market';
import { getSafeErrorMessage } from '../../src/utils/security';

interface StoreInfo {
  store_id: string;
  name: string;
}

interface CatalogProduct {
  product_id: string;
  store_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  stock?: number | null;
  price_usd: number;
  is_available?: boolean;
  available?: boolean;
}

const PRODUCT_CATEGORIES = ['comida', 'bebidas', 'farmacia', 'supermercado', 'panaderia', 'general'];

export default function ProductManagerScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [store, setStore] = useState<StoreInfo | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<CatalogProduct | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    price_usd: '',
    description: '',
    category: 'comida',
    stock: '',
    available: true,
  });

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const fetchCatalog = useCallback(async () => {
    try {
      const storeRes = await marketApi.getMyStore<{ store: StoreInfo | null }>();
      const owned = storeRes?.store ?? null;
      setStore(owned);
      if (owned?.store_id) {
        const catalog = await marketApi.listStoreCatalog<CatalogProduct[]>(owned.store_id);
        setProducts(Array.isArray(catalog) ? catalog : []);
      } else {
        setProducts([]);
      }
    } catch {
      // Silent error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCatalog();
    setRefreshing(false);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm({
      name: '',
      price_usd: '',
      description: '',
      category: 'comida',
      stock: '',
      available: true,
    });
    setShowModal(true);
  };

  const openEditModal = (product: CatalogProduct) => {
    setEditingProduct(product);
    const isAvail = product.is_available ?? product.available ?? true;
    setForm({
      name: product.name || '',
      price_usd: String(product.price_usd ?? ''),
      description: product.description || '',
      category: product.category || 'comida',
      stock: product.stock !== null && product.stock !== undefined ? String(product.stock) : '',
      available: Boolean(isAvail),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!store?.store_id) {
      notify('Error', 'Primero debes crear tu tienda en Inicio.');
      return;
    }
    if (form.name.trim().length < 2) {
      notify('Error', 'Ingresa un nombre válido (mínimo 2 caracteres).');
      return;
    }
    const price = Number(form.price_usd);
    if (!price || Number.isNaN(price) || price <= 0) {
      notify('Error', 'Ingresa un precio válido mayor a 0.');
      return;
    }
    const stockVal = form.stock.trim() ? parseInt(form.stock.trim(), 10) : undefined;
    if (stockVal !== undefined && (Number.isNaN(stockVal) || stockVal < 0)) {
      notify('Error', 'El stock debe ser un número entero mayor o igual a 0.');
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await marketApi.updateProduct(editingProduct.product_id, {
          name: form.name.trim(),
          price_usd: price,
          description: form.description.trim() || undefined,
          category: form.category.trim() || undefined,
          stock: stockVal,
          available: form.available,
        });
      } else {
        await marketApi.createProduct({
          store_id: store.store_id,
          name: form.name.trim(),
          price_usd: price,
          description: form.description.trim() || undefined,
          category: form.category.trim() || undefined,
          stock: stockVal,
          available: form.available,
        });
      }
      setShowModal(false);
      await fetchCatalog();
      notify('Listo', editingProduct ? 'Producto actualizado' : 'Producto creado');
    } catch (e: unknown) {
      notify('Error', getSafeErrorMessage(e, 'No se pudo guardar el producto.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (product: CatalogProduct) => {
    const current = product.is_available ?? product.available ?? true;
    const next = !current;
    setProducts((prev) =>
      prev.map((p) =>
        p.product_id === product.product_id
          ? { ...p, is_available: next, available: next }
          : p
      )
    );
    try {
      await marketApi.updateProduct(product.product_id, { available: next });
    } catch (e: unknown) {
      // Revert on failure
      setProducts((prev) =>
        prev.map((p) =>
          p.product_id === product.product_id
            ? { ...p, is_available: current, available: current }
            : p
        )
      );
      notify('Error', getSafeErrorMessage(e, 'No se pudo actualizar disponibilidad.'));
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>MIS PRODUCTOS</Text>
          {store?.name ? <Text style={styles.headerSub}>{store.name}</Text> : null}
        </View>
        {store && (
          <TouchableOpacity style={styles.addHeaderBtn} onPress={openCreateModal}>
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.roleCommerce}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.roleCommerce} />
          </View>
        ) : !store ? (
          <View style={styles.centerBox}>
            <Ionicons name="storefront-outline" size={60} color={colors.textLight} />
            <Text style={styles.emptyTitle}>Primero crea tu tienda</Text>
            <Text style={styles.emptySub}>
              Configura tu comercio en Inicio para poder agregar productos a tu catálogo.
            </Text>
            <Button
              title="IR A INICIO"
              onPress={() => router.replace('/(main)/home')}
              style={{ marginTop: SPACING.md, backgroundColor: colors.roleCommerce }}
            />
          </View>
        ) : (
          <>
            <TouchableOpacity style={styles.addBannerBtn} onPress={openCreateModal}>
              <Ionicons name="add-circle" size={20} color={colors.roleCommerce} />
              <Text style={styles.addBannerText}>AGREGAR NUEVO PRODUCTO</Text>
            </TouchableOpacity>

            {products.length === 0 ? (
              <View style={styles.centerBox}>
                <Ionicons name="cube-outline" size={56} color={colors.textLight} />
                <Text style={styles.emptyTitle}>Catálogo vacío</Text>
                <Text style={styles.emptySub}>Agrega tu primer producto para empezar a vender.</Text>
              </View>
            ) : (
              products.map((product) => {
                const isAvail = product.is_available ?? product.available ?? true;
                return (
                  <View
                    key={product.product_id}
                    style={[styles.productCard, !isAvail && styles.productCardHidden]}
                  >
                    <TouchableOpacity
                      style={styles.productMain}
                      onPress={() => openEditModal(product)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.productIcon}>
                        <Ionicons
                          name="cube"
                          size={22}
                          color={isAvail ? colors.roleCommerce : colors.textLight}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.productName}>{product.name}</Text>
                        <Text style={styles.productMeta} numberOfLines={1}>
                          {product.category || 'general'}
                          {product.stock !== null && product.stock !== undefined
                            ? ` · Stock: ${product.stock}`
                            : ''}
                        </Text>
                        {product.description ? (
                          <Text style={styles.productDesc} numberOfLines={1}>
                            {product.description}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={styles.productPrice}>${Number(product.price_usd || 0).toFixed(2)}</Text>
                        <Text style={styles.editHint}>Editar</Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.availRow}>
                      <Text style={styles.availLabel}>
                        {isAvail ? 'Disponible en Market' : 'Oculto / Agotado'}
                      </Text>
                      <Switch
                        value={Boolean(isAvail)}
                        onValueChange={() => handleToggleAvailability(product)}
                        trackColor={{ false: colors.border, true: colors.roleCommerce + '50' }}
                        thumbColor={isAvail ? colors.roleCommerce : colors.textLight}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Create / Edit Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? 'Editar producto' : 'Nuevo producto'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.formLabel}>Nombre *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Ej: Arepa Reina Pepiada"
                placeholderTextColor={colors.textLight}
                value={form.name}
                onChangeText={(t) => setForm((p) => ({ ...p, name: t }))}
              />

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formLabel}>Precio (USD) *</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="3.50"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    value={form.price_usd}
                    onChangeText={(t) => setForm((p) => ({ ...p, price_usd: t }))}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.formLabel}>Stock (opcional)</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="20"
                    placeholderTextColor={colors.textLight}
                    keyboardType="numeric"
                    value={form.stock}
                    onChangeText={(t) => setForm((p) => ({ ...p, stock: t }))}
                  />
                </View>
              </View>

              <Text style={styles.formLabel}>Categoría</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {PRODUCT_CATEGORIES.map((cat) => {
                  const active = form.category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.catChip,
                        active && {
                          borderColor: colors.roleCommerce,
                          backgroundColor: colors.roleCommerce + '18',
                        },
                      ]}
                      onPress={() => setForm((p) => ({ ...p, category: cat }))}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          active && { color: colors.roleCommerce, fontWeight: '700' },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.formLabel}>Descripción</Text>
              <TextInput
                style={[styles.formInput, { minHeight: 72, textAlignVertical: 'top' }]}
                placeholder="Ingredientes, presentación..."
                placeholderTextColor={colors.textLight}
                multiline
                value={form.description}
                onChangeText={(t) => setForm((p) => ({ ...p, description: t }))}
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Disponible para la venta</Text>
                <Switch
                  value={form.available}
                  onValueChange={(v) => setForm((p) => ({ ...p, available: v }))}
                  trackColor={{ false: colors.border, true: colors.roleCommerce + '50' }}
                  thumbColor={form.available ? colors.roleCommerce : colors.textLight}
                />
              </View>

              <Button
                title={editingProduct ? 'GUARDAR CAMBIOS' : 'CREAR PRODUCTO'}
                onPress={handleSave}
                loading={saving}
                style={{
                  marginTop: SPACING.lg,
                  marginBottom: SPACING.xl,
                  backgroundColor: colors.roleCommerce,
                }}
              />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      padding: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceHighlight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text, letterSpacing: 1.5 },
    headerSub: { fontSize: FONT_SIZE.xs, color: colors.roleCommerce, fontWeight: '600' },
    addHeaderBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.roleCommerce,
      justifyContent: 'center',
      alignItems: 'center',
    },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.md, paddingBottom: 100, gap: SPACING.sm },
    centerBox: { alignItems: 'center', paddingVertical: SPACING.xxl * 2, gap: SPACING.sm },
    emptyTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text },
    emptySub: { fontSize: FONT_SIZE.sm, color: colors.textLight, textAlign: 'center', maxWidth: 280 },
    addBannerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.md,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.roleCommerce,
      marginBottom: SPACING.xs,
    },
    addBannerText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: colors.roleCommerce },
    productCard: {
      backgroundColor: colors.surface,
      borderRadius: BORDER_RADIUS.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    productCardHidden: { opacity: 0.7 },
    productMain: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
    productIcon: {
      width: 44,
      height: 44,
      borderRadius: BORDER_RADIUS.lg,
      backgroundColor: colors.surfaceHighlight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    productName: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.text },
    productMeta: { fontSize: FONT_SIZE.xs, color: colors.roleCommerce, marginTop: 2 },
    productDesc: { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    productPrice: { fontSize: FONT_SIZE.lg, fontWeight: 'bold', color: colors.text },
    editHint: { fontSize: 10, color: colors.secondary, fontWeight: '600' },
    availRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: SPACING.xs,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    availLabel: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
    modalContent: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: BORDER_RADIUS.xxl,
      borderTopRightRadius: BORDER_RADIUS.xxl,
      padding: SPACING.lg,
      maxHeight: '90%',
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.md },
    modalTitle: { fontSize: FONT_SIZE.xl, fontWeight: 'bold', color: colors.text },
    formLabel: { fontSize: FONT_SIZE.sm, color: colors.textSecondary, marginBottom: SPACING.xs, marginTop: SPACING.md },
    formInput: {
      backgroundColor: colors.surfaceHighlight,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BORDER_RADIUS.lg,
      padding: SPACING.md,
      fontSize: FONT_SIZE.md,
      color: colors.text,
      minHeight: 48,
    },
    twoColRow: { flexDirection: 'row', gap: SPACING.sm },
    catChip: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: BORDER_RADIUS.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceHighlight,
      marginRight: SPACING.xs,
    },
    catChipText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary, textTransform: 'capitalize' },
    switchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: SPACING.md,
      paddingVertical: SPACING.xs,
    },
    switchLabel: { fontSize: FONT_SIZE.md, color: colors.text, fontWeight: '500' },
  });
}
