import { create } from 'zustand';

interface SubscriptionUiState {
  expiredAlertMessage: string | null;
  revision: number;
  setExpiredAlert: (message: string | null) => void;
  notifyChanged: () => void;
}

export const useSubscriptionStore = create<SubscriptionUiState>((set) => ({
  expiredAlertMessage: null,
  revision: 0,
  setExpiredAlert: (message) =>
    set((state) => ({
      expiredAlertMessage: message,
      revision: state.revision + 1,
    })),
  notifyChanged: () =>
    set((state) => ({
      expiredAlertMessage: null,
      revision: state.revision + 1,
    })),
}));
