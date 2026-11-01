// The only module that talks to blog-api. Relative "/api" works everywhere:
// nginx proxies it in Docker/Kubernetes and Vite proxies it in development.
const API_BASE: string = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_KEY = 'authToken';

export interface PublicUser {
  id: number;
  name: string;
  username: string;
  avatar: number | null;
}

export interface Me extends PublicUser {
  email: string;
  created_at: string;
}

export interface Blog {
  id: number;
  title: string;
  body: string;
  created_at: string;
  author: PublicUser;
}

export interface NewUser {
  name: string;
  username: string;
  email: string;
  password: string;
}

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode: session-only login */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type ValidationIssue = { loc: (string | number)[]; msg: string };

/** Turn FastAPI's error body into one readable sentence. */
export function errorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object' || !('detail' in data)) return fallback;
  const detail = (data as { detail: unknown }).detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return (detail as ValidationIssue[])
      .map((d) => {
        const field = d.loc[d.loc.length - 1];
        const msg = d.msg.replace(/^Value error, /, '');
        return field && field !== 'body' ? `${field}: ${msg}` : msg;
      })
      .join(' · ');
  }
  return fallback;
}

// Called on a 401 for a request that carried a token (expired / revoked).
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

export async function request<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'Can’t reach the server. Check your connection and try again.');
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, errorMessage(data, `Something went wrong (${res.status}).`));
  }
  return data as T;
}

export const api = {
  register: (user: NewUser) => request<Me>('/auth/register', { method: 'POST', body: user }),
  login: (username: string, password: string) =>
    request<{ access_token: string; token_type: string; user: Me }>('/auth/login', {
      method: 'POST',
      body: { username, password },
    }),
  me: (signal?: AbortSignal) => request<Me>('/users/me', { signal }),
  setAvatar: (avatar: number) => request<Me>('/users/me/avatar', { method: 'PATCH', body: { avatar } }),
  listBlogs: (signal?: AbortSignal) => request<Blog[]>('/blogs?limit=100', { signal }),
  getBlog: (id: number, signal?: AbortSignal) => request<Blog>(`/blogs/${id}`, { signal }),
  createBlog: (blog: { title: string; body: string }) => request<Blog>('/blogs', { method: 'POST', body: blog }),
  deleteBlog: (id: number) => request<void>(`/blogs/${id}`, { method: 'DELETE' }),
};
