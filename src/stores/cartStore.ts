import { create } from 'zustand';

export interface CartProduct {
  product_id: string;
  name: string;
  description: string;
  price_usd: number;
  category: string;
  store_id: string;
  image_url?: string;
}

export interface CartItem extends CartProduct {
  quantity: number;
}

export interface AddCartItemResult {
  added: boolean;
  reason?: 'MULTI_STORE';
}

interface CartState {
  items: CartItem[];
  addItem: (product: CartProduct) => AddCartItemResult;
  replaceWithItem: (product: CartProduct) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  totalCount: () => number;
  totalPrice: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],

  addItem: (product) => {
    const current = get().items;
    if (current.length > 0 && current[0].store_id !== product.store_id) {
      return { added: false, reason: 'MULTI_STORE' };
    }

    set((state) => {
      const existing = state.items.find((i) => i.product_id === product.product_id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.product_id === product.product_id
              ? { ...i, quantity: i.quantity + 1 }
              : i
          ),
        };
      }
      return { items: [...state.items, { ...product, quantity: 1 }] };
    });

    return { added: true };
  },

  replaceWithItem: (product) => set({ items: [{ ...product, quantity: 1 }] }),

  removeItem: (productId) =>
    set((state) => ({
      items: state.items.filter((i) => i.product_id !== productId),
    })),

  updateQuantity: (productId, quantity) =>
    set((state) => {
      if (quantity <= 0) {
        return { items: state.items.filter((i) => i.product_id !== productId) };
      }
      return {
        items: state.items.map((i) =>
          i.product_id === productId ? { ...i, quantity } : i
        ),
      };
    }),

  clearCart: () => set({ items: [] }),

  totalCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),

  totalPrice: () =>
    get().items.reduce((sum, i) => sum + i.price_usd * i.quantity, 0),
}));
