import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, RefreshControl, Alert, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SPACING, FONT_SIZE, BORDER_RADIUS, SHADOWS, type XuveColors } from '../../src/constants/theme';
import { useTheme } from '../../src/context/ThemeContext';
import api from '../../src/lib/api';
import { API_ROUTES } from '../../src/lib/api-contract';
import { useCartStore } from '../../src/stores/cartStore';

const CATEGORIES = [
  { id: 'all', label: 'Todos', icon: 'grid' },
  { id: 'restaurante', label: 'Restaurante', icon: 'restaurant' },
  { id: 'farmacia', label: 'Farmacia', icon: 'medical' },
  { id: 'supermercado', label: 'Super', icon: 'cart' },
  { id: 'panaderia', label: 'Panadería', icon: 'cafe' },
  { id: 'licoreria', label: 'Licorería', icon: 'wine' },
];

interface Store {
  store_id: string;
  name: string;
  store_name?: string;
  address?: string | null;
  category: string;
  rating_avg?: number | null;
  rating?: number;
  is_open?: boolean;
  image_url?: string | null;
}

interface Product {
  product_id: string;
  name: string;
  description: string;
  price_usd: number;
  category: string;
  store_id: string;
  image_url?: string;
}

export default function MarketScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const { addItem, replaceWithItem, totalCount, totalPrice } = useCartStore();
  const cartCount = totalCount();

  const fetchData = async () => {
    try {
      const [storesRes, productsRes] = await Promise.all([
        api.get(API_ROUTES.market.stores),
        api.get(API_ROUTES.market.products),
      ]);
      setStores(storesRes.data?.stores || storesRes.data || []);
      setProducts(productsRes.data?.products || productsRes.data || []);
    } catch {
      // Market API unavailable
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const filteredStores =
    activeCategory === 'all' ? stores : stores.filter((s) => s.category === activeCategory);

  const filteredProducts = products.filter((p) => {
    const matchesStore = !selectedStore || p.store_id === selectedStore.store_id;
    const storeCat = stores.find((s) => s.store_id === p.store_id)?.category;
    const matchesCategory =
      activeCategory === 'all' || p.category === activeCategory || storeCat === activeCategory;
    const matchesSearch =
      !searchQuery || p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStore && matchesCategory && matchesSearch;
  });

  const handleAddToCart = (product: Product) => {
    const result = addItem(product);
    if (!result.added && result.reason === 'MULTI_STORE') {
      const msg =
        'Tu carrito tiene productos de otra tienda. Solo puedes ordenar de una tienda a la vez. ¿Deseas vaciar el carrito actual y agregar este producto?';
      if (Platform.OS === 'web') {
        if (window.confirm(msg)) {
          replaceWithItem(product);
        }
      } else {
        Alert.alert('Otra tienda en el carrito', msg, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Reemplazar carrito', onPress: () => replaceWithItem(product) },
        ]);
      }
      return;
    }

    if (Platform.OS !== 'web') {
      Alert.alert('Agregado', `${product.name} agregado al carrito`);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={20} color={colors.textSecondary} />
              <Text style={styles.backText}>Volver</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Xuve Market</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.ordersBtn}
              onPress={() => router.push('/(main)/orders')}
            >
              <Ionicons name="receipt-outline" size={18} color={colors.secondary} />
              <Text style={styles.ordersBtnText}>Pedidos</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cartBtn} onPress={() => router.push('/(main)/cart')}>
              <Ionicons name="cart" size={22} color={colors.primary} />
              {cartCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cartCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color={colors.textLight} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar productos..."
            placeholderTextColor={colors.textLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textLight} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll}>
          {CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.categoryChip, activeCategory === cat.id && styles.categoryChipActive]}
              onPress={() => {
                setActiveCategory(cat.id);
                setSelectedStore(null);
              }}
            >
              <Ionicons
                name={cat.icon as any}
                size={16}
                color={activeCategory === cat.id ? colors.textOnPrimary : colors.textSecondary}
              />
              <Text
                style={[styles.categoryText, activeCategory === cat.id && styles.categoryTextActive]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <>
            {!selectedStore && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Tiendas</Text>
                {filteredStores.length === 0 ? (
                  <Text style={styles.emptyText}>No hay tiendas disponibles</Text>
                ) : (
                  filteredStores.map((store) => {
                    const isOpen = store.is_open !== false;
                    const ratingVal = store.rating_avg ?? store.rating ?? 5.0;
                    return (
                      <TouchableOpacity
                        key={store.store_id}
                        style={styles.storeCard}
                        onPress={() => setSelectedStore(store)}
                      >
                        <View style={styles.storeImagePlaceholder}>
                          <Ionicons name="storefront" size={32} color={colors.roleCommerce} />
                        </View>
                        <View style={styles.storeInfo}>
                          <Text style={styles.storeName}>{store.name || store.store_name}</Text>
                          {store.address ? (
                            <Text style={styles.storeAddress} numberOfLines={1}>
                              {store.address}
                            </Text>
                          ) : null}
                          <View style={styles.storeMetaRow}>
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={12} color={colors.primary} />
                              <Text style={styles.ratingText}>
                                {Number(ratingVal).toFixed(1)}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.categoryBadge,
                                { backgroundColor: colors.roleCommerce + '20' },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.categoryBadgeText,
                                  { color: colors.roleCommerce },
                                ]}
                              >
                                {store.category}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.categoryBadge,
                                {
                                  backgroundColor: isOpen
                                    ? colors.success + '20'
                                    : colors.error + '20',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.categoryBadgeText,
                                  { color: isOpen ? colors.success : colors.error },
                                ]}
                              >
                                {isOpen ? 'Abierta' : 'Cerrada'}
                              </Text>
                            </View>
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {selectedStore && (
              <View style={styles.selectedStoreHeader}>
                <TouchableOpacity onPress={() => setSelectedStore(null)} style={styles.backToStores}>
                  <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
                  <Text style={styles.backToStoresText}>Ver todas las tiendas</Text>
                </TouchableOpacity>
                <View style={styles.selectedStoreCard}>
                  <View style={[styles.storeImagePlaceholder, { width: 48, height: 48 }]}>
                    <Ionicons name="storefront" size={24} color={colors.roleCommerce} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.storeName}>
                      {selectedStore.name || selectedStore.store_name}
                    </Text>
                    {selectedStore.address ? (
                      <Text style={styles.storeAddress}>{selectedStore.address}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                {selectedStore ? 'Productos' : 'Productos Destacados'}
              </Text>
              <View style={styles.productsGrid}>
                {filteredProducts.slice(0, selectedStore ? 100 : 12).map((product) => (
                  <View key={product.product_id} style={styles.productCard}>
                    <View style={styles.productImagePlaceholder}>
                      <Ionicons name="cube" size={32} color={colors.primary + '70'} />
                      <TouchableOpacity
                        style={styles.addToCartBtn}
                        onPress={() => handleAddToCart(product)}
                      >
                        <Ionicons name="add" size={20} color={colors.textOnPrimary} />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName} numberOfLines={1}>
                        {product.name}
                      </Text>
                      <Text style={styles.productDesc} numberOfLines={1}>
                        {product.description || 'Disponible'}
                      </Text>
                      <Text style={styles.productPrice}>${product.price_usd.toFixed(2)}</Text>
                    </View>
                  </View>
                ))}
              </View>
              {filteredProducts.length === 0 && (
                <Text style={styles.emptyText}>No hay productos disponibles</Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {cartCount > 0 && (
        <TouchableOpacity
          style={styles.floatingCartBtn}
          onPress={() => router.push('/(main)/cart')}
        >
          <Ionicons name="cart" size={20} color={colors.textOnPrimary} />
          <Text style={styles.floatingCartText}>Ver Carrito ({cartCount})</Text>
          <Text style={styles.floatingCartTotal}>${totalPrice().toFixed(2)}</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

function makeStyles(colors: XuveColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { backgroundColor: colors.surface, padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: colors.border },
    headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING.md },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.xs },
    backText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    title: { fontSize: FONT_SIZE.xxl, fontWeight: 'bold', color: colors.text, letterSpacing: 2 },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
    ordersBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: SPACING.sm + 2,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.secondary + '60',
      backgroundColor: colors.secondary + '12',
    },
    ordersBtnText: { fontSize: FONT_SIZE.xs, fontWeight: '700', color: colors.secondary },
    cartBtn: { position: 'relative', width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
    cartBadge: { position: 'absolute', top: -4, right: -4, backgroundColor: colors.primary, width: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
    cartBadgeText: { fontSize: 10, fontWeight: 'bold', color: colors.textOnPrimary },
    searchContainer: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, borderRadius: BORDER_RADIUS.lg, paddingHorizontal: SPACING.md, minHeight: 44, marginBottom: SPACING.sm },
    searchInput: { flex: 1, fontSize: FONT_SIZE.md, color: colors.text, paddingVertical: SPACING.sm },
    categoriesScroll: { flexGrow: 0 },
    categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: BORDER_RADIUS.full, backgroundColor: colors.surfaceHighlight, borderWidth: 1, borderColor: colors.border, marginRight: SPACING.sm },
    categoryChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    categoryText: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.textSecondary },
    categoryTextActive: { color: colors.textOnPrimary },
    scrollView: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: SPACING.md, paddingBottom: 100, backgroundColor: colors.background },
    loadingContainer: { paddingVertical: SPACING.xxl * 2, alignItems: 'center' },
    section: { marginBottom: SPACING.lg },
    sectionTitle: { fontSize: FONT_SIZE.lg, fontWeight: '600', color: colors.text, marginBottom: SPACING.md, letterSpacing: 0.5 },
    emptyText: { textAlign: 'center', color: colors.textLight, paddingVertical: SPACING.xl },
    storeCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border, marginBottom: SPACING.sm },
    storeImagePlaceholder: { width: 64, height: 64, borderRadius: BORDER_RADIUS.lg, backgroundColor: colors.surfaceHighlight, justifyContent: 'center', alignItems: 'center' },
    storeInfo: { flex: 1 },
    storeName: { fontSize: FONT_SIZE.md, fontWeight: '600', color: colors.text },
    storeAddress: { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    storeMetaRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: SPACING.xs, flexWrap: 'wrap' },
    ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    ratingText: { fontSize: FONT_SIZE.xs, color: colors.textSecondary },
    categoryBadge: { paddingHorizontal: SPACING.sm, paddingVertical: 2, borderRadius: BORDER_RADIUS.full },
    categoryBadgeText: { fontSize: FONT_SIZE.xs, fontWeight: '600' },
    selectedStoreHeader: { marginBottom: SPACING.md },
    backToStores: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.sm },
    backToStoresText: { fontSize: FONT_SIZE.sm, color: colors.textSecondary },
    selectedStoreCard: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, padding: SPACING.md, borderWidth: 1, borderColor: colors.border },
    productsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    productCard: { width: '48%', flexGrow: 1, flexBasis: '47%', backgroundColor: colors.surface, borderRadius: BORDER_RADIUS.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
    productImagePlaceholder: { height: 120, backgroundColor: colors.surfaceHighlight, justifyContent: 'center', alignItems: 'center', position: 'relative' },
    addToCartBtn: { position: 'absolute', bottom: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
    productInfo: { padding: SPACING.sm },
    productName: { fontSize: FONT_SIZE.sm, fontWeight: '600', color: colors.text },
    productDesc: { fontSize: FONT_SIZE.xs, color: colors.textLight, marginTop: 2 },
    productPrice: { fontSize: FONT_SIZE.md, fontWeight: 'bold', color: colors.primary, marginTop: SPACING.xs },
    floatingCartBtn: { position: 'absolute', bottom: SPACING.md, left: SPACING.md, right: SPACING.md, backgroundColor: colors.primary, borderRadius: BORDER_RADIUS.xl, paddingVertical: SPACING.md, paddingHorizontal: SPACING.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, ...SHADOWS.amber },
    floatingCartText: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.textOnPrimary },
    floatingCartTotal: { fontSize: FONT_SIZE.md, fontWeight: '700', color: colors.textOnPrimary, opacity: 0.85 },
  });
}
