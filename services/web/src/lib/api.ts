// The only module that talks to blog-api. Relative "/api" works everywhere:
// nginx proxies it in Docker/Kubernetes and Vite proxies it in development.
const API_BASE: string = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_KEY = 'authToken';

export interface PublicUser {
  id: number;
  name: string;
  username: string;
  avatar: number | null;
  bio: string | null;
  /** Versioned URL of the uploaded photo, or null. Takes priority over `avatar`. */
  photo_url: string | null;
}

export interface Me extends PublicUser {
  email: string;
  email_verified: boolean;
  created_at: string;
}

export interface Session {
  access_token: string;
  token_type: string;
  user: Me;
}

export interface EmailCheck {
  email: string;
  available: boolean;
  reason: string | null;
}

/** The API answers 403 with this when the password is right but the email isn't verified yet. */
export const EMAIL_NOT_VERIFIED = 'email not verified';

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
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  /** Sent as-is (e.g. a photo upload), with the file's own Content-Type. */
  file?: Blob;
  signal?: AbortSignal;
}

export async function request<T>(path: string, { method = 'GET', body, file, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (file !== undefined) {
    headers['Content-Type'] = file.type || 'application/octet-stream';
    payload = file;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, body: payload, signal });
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
  /** Sign-up step 1: can this email be used? */
  checkEmail: (email: string) => request<EmailCheck>('/auth/check-email', { method: 'POST', body: { email } }),
  /** Step 2: creates the account unverified and emails a link. */
  register: (user: NewUser) => request<Me>('/auth/register', { method: 'POST', body: user }),
  /** Step 3: the token from the emailed link; verifies and logs in. */
  verifyEmail: (token: string) => request<Session>('/auth/verify-email', { method: 'POST', body: { token } }),
  /** `identifier` is a username or an email. Same answer whether or not it exists. */
  resendVerification: (identifier: string) =>
    request<{ detail: string }>('/auth/resend-verification', { method: 'POST', body: { identifier } }),
  /** `username` may also be an email address. */
  login: (username: string, password: string) =>
    request<Session>('/auth/login', { method: 'POST', body: { username, password } }),
  me: (signal?: AbortSignal) => request<Me>('/users/me', { signal }),
  updateProfile: (changes: { name?: string; bio?: string }) =>
    request<Me>('/users/me', { method: 'PATCH', body: changes }),
  uploadPhoto: (file: Blob) => request<Me>('/users/me/photo', { method: 'PUT', file }),
  deletePhoto: () => request<Me>('/users/me/photo', { method: 'DELETE' }),
  setAvatar: (avatar: number) => request<Me>('/users/me/avatar', { method: 'PATCH', body: { avatar } }),
  listBlogs: (signal?: AbortSignal) => request<Blog[]>('/blogs?limit=100', { signal }),
  getBlog: (id: number, signal?: AbortSignal) => request<Blog>(`/blogs/${id}`, { signal }),
  createBlog: (blog: { title: string; body: string }) => request<Blog>('/blogs', { method: 'POST', body: blog }),
  deleteBlog: (id: number) => request<void>(`/blogs/${id}`, { method: 'DELETE' }),
};
