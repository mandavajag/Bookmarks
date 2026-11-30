import type { AdminUser, ApiResponse, AuthUser, Bookmark, StatusCounts } from './types';

const API_BASE = '/api';

async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      credentials: 'include',
    });
    if (res.status === 401 && !endpoint.startsWith('/auth/')) {
      window.location.href = '/login';
      return { success: false, error: 'Unauthorized', httpStatus: 401 };
    }
    const data = await res.json();
    return { ...data, httpStatus: res.status };
  } catch {
    return { success: false, error: 'Network error' };
  }
}

export const api = {
  auth: {
    login: (username: string, password: string) =>
      fetchApi<{ user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    signup: (p: { first_name: string; last_name: string; email: string; username: string; password: string }) =>
      fetchApi<{ user: AuthUser }>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(p),
      }),
    logout: () => fetchApi('/auth/logout', { method: 'POST' }),
    check: () => fetchApi<{ authenticated: boolean; user?: AuthUser }>('/auth/check'),
  },
  meta: {
    get: () => fetchApi<{ environment: string | null; db_role: string | null }>('/meta'),
  },
  bookmarks: {
    list: (q?: string, tag?: string) => {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (tag) p.set('tag', tag);
      const qs = p.toString();
      return fetchApi<{ bookmarks: Bookmark[] }>(`/bookmarks${qs ? `?${qs}` : ''}`);
    },
    create: (data: { url: string; title: string; notes: string; tags: string[] }) =>
      fetchApi<Bookmark>('/bookmarks', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: { url: string; title: string; notes: string; tags: string[] }) =>
      fetchApi<Bookmark>(`/bookmarks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id: number) => fetchApi(`/bookmarks/${id}`, { method: 'DELETE' }),
  },
  tags: {
    list: () => fetchApi<{ tags: { tag: string; n: number }[] }>('/tags'),
  },
  admin: {
    users: (status: 'pending' | 'approved' | 'rejected') =>
      fetchApi<{ users: AdminUser[]; counts: StatusCounts }>(`/admin/users?status=${status}`),
    approve: (id: number) =>
      fetchApi<AdminUser & { counts?: StatusCounts }>(`/admin/users/${id}/approve`, { method: 'POST' }),
    reject: (id: number) =>
      fetchApi<AdminUser & { counts?: StatusCounts }>(`/admin/users/${id}/reject`, { method: 'POST' }),
  },
};
