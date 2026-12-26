import type { StaffUser } from '../types/mmTypes';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.DEV ? 'http://localhost:5002' : '');
const TOKEN_KEY = 'mm_connect_token';
const SESSION_KEY = 'mm_connect_session_v1';

export interface PersistedSession {
  user: StaffUser;
  isDemo: boolean;
  loggedInAt: string;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadPersistedSession(): PersistedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    if (!parsed.user || !parsed.user.id) return null;
    // Never restore an unauthenticated/demo Admin session — Administration always requires real backend password login
    if (parsed.user.role === 'admin' && (parsed.isDemo || !getAuthToken())) {
      clearPersistedSession();
      return null;
    }
    // Migrate legacy cached demo staff session to default staff Lukas Steindl
    if (parsed.isDemo && (parsed.user.username === 'anna' || parsed.user.lastName === 'Berger')) {
      parsed.user = {
        ...parsed.user,
        username: 'lukas',
        email: 'lukas.steindl@m-m.co.at',
        firstName: 'Lukas',
        lastName: 'Steindl',
        phone: '+43 660 7654321',
        departments: ['Service', 'Koch', 'Küchenhilfe'],
      };
    }
    return {
      user: parsed.user,
      isDemo: Boolean(parsed.isDemo),
      loggedInAt: parsed.loggedInAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePersistedSession(session: PersistedSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota
  }
}

export function clearPersistedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

export async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.auth !== false) {
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await fetch(`${API_BASE}/api${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json.error || `Request failed (${res.status})`, status: res.status };
    }
    return { ok: true, data: json as T };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Backend unreachable',
      status: 0,
    };
  }
}
