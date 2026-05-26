const BASE = '/auth';

// Generic authenticated fetch — use this in page components for all domain API calls.
export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  return request<T>(path, options);
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(path, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    const err = new Error(body.error ?? 'Request failed') as Error & { status: number };
    err.status = res.status;
    throw err;
  }

  return res.json() as Promise<T>;
}

// Silently attempt to refresh the access token on app startup.
export async function tryRestoreSession(): Promise<boolean> {
  const refreshToken = localStorage.getItem('refresh_token');
  if (!refreshToken) return false;
  try {
    const data = await request<{ access_token: string; refresh_token: string }>(
      `${BASE}/refresh`,
      { method: 'POST', body: JSON.stringify({ refresh_token: refreshToken }) },
    );
    setAccessToken(data.access_token);
    localStorage.setItem('refresh_token', data.refresh_token);
    return true;
  } catch {
    localStorage.removeItem('refresh_token');
    return false;
  }
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'staff' | 'tenant';
  organization_id: string;
}

interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

export async function apiRegister(payload: {
  name: string;
  email: string;
  password: string;
  organization_name: string;
  registration_key: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>(`${BASE}/register`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiLogin(email: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>(`${BASE}/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password, portal: 'web' }),
  });
}

export async function apiLogout(refreshToken: string): Promise<void> {
  await request(`${BASE}/logout`, {
    method: 'POST',
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
}

export async function apiForgotPassword(email: string): Promise<{ message: string }> {
  return request(`${BASE}/forgot-password`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function apiResetPassword(token: string, password: string): Promise<{ message: string }> {
  return request(`${BASE}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export async function apiGetMe(): Promise<AuthUser> {
  return request<AuthUser>(`${BASE}/me`);
}
