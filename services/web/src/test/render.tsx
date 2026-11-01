import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { Blog, Me } from '../lib/api';
import { AuthProvider } from '../lib/auth';
import { ThemeProvider } from '../lib/theme';

export const me: Me = {
  id: 1,
  name: 'Smriti Srivastava',
  username: 'smriti',
  avatar: 1,
  email: 'smriti@example.com',
  created_at: '2026-10-01T10:00:00',
};

export const blog = (over: Partial<Blog> & { id: number }): Blog => ({
  title: `Post ${over.id}`,
  body: 'Some words here.',
  created_at: new Date().toISOString(),
  author: { id: 1, name: 'Smriti Srivastava', username: 'smriti', avatar: 1 },
  ...over,
});

/** Mock fetch by path: `routes['/api/blogs?limit=100'] = [...]`. Unknown paths → 404. */
export function mockApi(routes: Record<string, unknown>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : (input as Request).url;
    if (url in routes) {
      return new Response(JSON.stringify(routes[url]), { status: 200, headers: { 'Content-Type': 'application/json' } });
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
