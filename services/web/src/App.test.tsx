import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';
import { blog, me, mockApi, renderApp } from './test/render';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

describe('App', () => {
  it('shows the landing page with real latest posts to visitors', async () => {
    mockApi({ '/api/blogs?limit=100': [blog({ id: 1, title: 'Hello Blogspot' })] });
    renderApp(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Explore the world through words.');
    expect(await screen.findByText('Hello Blogspot')).toBeInTheDocument();
  });

  it('sends visitors from protected pages to login', async () => {
    mockApi({});
    renderApp(<App />, { route: '/write' });
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('restores the session and groups the feed by date', async () => {
    mockApi({
      '/api/users/me': me,
      '/api/blogs?limit=100': [
        blog({ id: 1, title: 'Fresh post', created_at: daysAgo(0) }),
        blog({
          id: 2,
          title: 'Older post',
          created_at: daysAgo(3),
          author: { id: 2, name: 'Priya Nair', username: 'priya', avatar: 4 },
        }),
      ],
    });
    renderApp(<App />, { route: '/home', loggedIn: true });

    const today = await screen.findByRole('region', { name: 'Today' });
    expect(within(today).getByText('Fresh post')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'This week' })).getByText('Older post')).toBeInTheDocument();
  });

  it('filters to your own posts and by search', async () => {
    mockApi({
      '/api/users/me': me,
      '/api/blogs?limit=100': [
        blog({ id: 1, title: 'Mine' }),
        blog({ id: 2, title: 'Theirs', author: { id: 2, name: 'Priya Nair', username: 'priya', avatar: 4 } }),
      ],
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/home', loggedIn: true });

    await screen.findByText('Theirs');
    await user.click(screen.getByRole('button', { name: 'Your posts' }));
    expect(screen.queryByText('Theirs')).not.toBeInTheDocument();
    expect(screen.getByText('Mine')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Latest' }));
    const search = screen.getByRole('searchbox', { name: 'Search posts and writers' });
    await user.type(search, 'priya');
    // Every keystroke is kept, and the feed filters once typing pauses.
    expect(search).toHaveValue('priya');
    await waitFor(() => expect(screen.queryByText('Mine')).not.toBeInTheDocument());
    expect(screen.getByText('Theirs')).toBeInTheDocument();
  });

  it('only shows Delete to the author', async () => {
    mockApi({
      '/api/users/me': me,
      '/api/blogs?limit=100': [],
      '/api/blogs/7': blog({ id: 7, title: 'Not yours', author: { id: 2, name: 'Priya Nair', username: 'priya', avatar: 4 } }),
    });
    renderApp(<App />, { route: '/blogs/7', loggedIn: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Not yours' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy link/i })).toBeInTheDocument();
  });

  it('toggles and remembers the theme', async () => {
    mockApi({ '/api/blogs?limit=100': [] });
    const user = userEvent.setup();
    document.documentElement.dataset.theme = 'light';
    renderApp(<App />);
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
  });
});
