import { useAuthStore } from '../store/auth-store';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api';

export interface ApiError {
  status: number;
  message: string;
}

/** fetch con token JWT; en 401 reintenta una vez con el refresh token y hace logout si falla. */
export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const { accessToken, refreshSession } = useAuthStore.getState();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  // 401 → intentar refrescar una vez
  if (res.status === 401 && accessToken) {
    const refreshed = await refreshSession();
    if (refreshed) {
      const { accessToken: nuevo } = useAuthStore.getState();
      return apiFetch<T>(path, {
        ...options,
        headers: {
          ...(options.headers as Record<string, string> | undefined),
          Authorization: `Bearer ${nuevo}`,
        },
      });
    }
  }

  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as unknown;

  if (!res.ok) {
    const message =
      (body as { message?: string })?.message ??
      `Error ${res.status}`;
    const err: ApiError = { status: res.status, message };
    throw err;
  }
  return body as T;
}