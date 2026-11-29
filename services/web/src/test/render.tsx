import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { Blog, Me, PublicUser } from '../lib/api';
import { AuthProvider } from '../lib/auth';
import { ThemeProvider } from '../lib/theme';

export const me: Me = {
  id: 1,
  name: 'Smriti Srivastava',
  username: 'smriti',
  avatar: 1,
  bio: null,
  photo_url: null,
  email: 'smriti@example.com',
  email_verified: true,
  created_at: '2026-10-01T10:00:00',
};

export const priya: PublicUser = { id: 2, name: 'Priya Nair', username: 'priya', avatar: 4, bio: null, photo_url: null };

export const blog = (over: Partial<Blog> & { id: number }): Blog => ({
  title: `Post ${over.id}`,
  body: 'Some words here.',
  created_at: new Date().toISOString(),
  author: { id: 1, name: 'Smriti Srivastava', username: 'smriti', avatar: 1, bio: null, photo_url: null },
  ...over,
});

/** A canned response with a status other than 200, for `mockApi`. */
export const reply = (status: number, body: unknown) => ({ __reply: true as const, status, body });

/**
 * Mock fetch by path: `routes['/api/blogs?limit=100'] = [...]`. Unknown paths → 404.
 * A route may be `reply(403, {...})`, or a function of the request init (to read the body).
 */
export function mockApi(routes: Record<string, unknown>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : (input as Request).url;
    if (url in routes) {
      let value = routes[url];
      if (typeof value === 'function') value = (value as (init?: RequestInit) => unknown)(init);
      const { status, body } =
        value && typeof value === 'object' && '__reply' in value
          ? (value as ReturnType<typeof reply>)
          : { status: 200, body: value };
      return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  });
}

export function renderApp(ui: ReactElement, { route = '/', loggedIn = false } = {}) {
  if (loggedIn) localStorage.setItem('authToken', 'test-token');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}
