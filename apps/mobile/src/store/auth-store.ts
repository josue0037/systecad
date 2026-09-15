import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Platform } from 'react-native';
import { API_URL } from '../lib/api';

export interface User {
  id: string;
  email: string;
  rol: string;
}

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  status: 'idle' | 'loading' | 'error';
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** Devuelve true si logró refrescar la sesión. */
  refreshSession: () => Promise<boolean>;
}

// localStorage solo existe en web; en native el persist queda en memoria.
const persister = Platform.OS === 'web' ? createJSONStorage(() => localStorage) : createJSONStorage(() => undefined as never);

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      status: 'idle',
      error: null,

      async login(email: string, password: string) {
        set({ status: 'loading', error: null });
        try {
          const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });
          const body = (await res.json().catch(() => null)) as
            | LoginResponse
            | { message?: string };
          if (!res.ok || !('accessToken' in (body as object))) {
            throw new Error(
              (body as { message?: string }).message ??
                'No se pudo iniciar sesión',
            );
          }
          const { accessToken, refreshToken, user } = body as LoginResponse;
          set({
            user,
            accessToken,
            refreshToken,
            status: 'idle',
            error: null,
          });
        } catch (e) {
          const message =
            e instanceof Error ? e.message : 'Error al iniciar sesión';
          set({ status: 'error', error: message });
          throw e;
        }
      },

      logout() {
        set({ user: null, accessToken: null, refreshToken: null });
      },

      async refreshSession() {
        const { refreshToken } = get();
        if (!refreshToken) return false;
        try {
          const res = await fetch(`${API_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
          });
          const body = (await res.json().catch(() => null)) as
            | LoginResponse
            | { message?: string };
          if (!res.ok || !('accessToken' in (body as object))) return false;
          const { accessToken, refreshToken: nuevo, user } =
            body as LoginResponse;
          set({ user, accessToken, refreshToken: nuevo });
          return true;
        } catch {
          get().logout();
          return false;
        }
      },
    }),
    {
      name: 'compuzells-auth',
      storage: persister,
      partialize: (s) => ({
        user: s.user,
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
      }),
    },
  ),
);