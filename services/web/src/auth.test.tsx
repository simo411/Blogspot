import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';
import { me, mockApi, renderApp, reply } from './test/render';

const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body ?? '{}'));

describe('sign-up with email verification', () => {
  it('checks the email, then asks for details, then says check your inbox', async () => {
    const sent: unknown[] = [];
    mockApi({
      '/api/blogs?limit=100': [],
      '/api/auth/check-email': { email: 'new@example.com', available: true, reason: null },
      '/api/auth/register': (init?: RequestInit) => {
        sent.push(bodyOf(init));
        return reply(201, { ...me, email_verified: false });
      },
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/register' });

    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Almost there' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'New Person');
    await user.type(screen.getByLabelText('Username'), 'newbie');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Confirm password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument();
    expect(sent).toEqual([{ name: 'New Person', username: 'newbie', email: 'new@example.com', password: 'password123' }]);
  });

  it('stops at the first step when the email is taken', async () => {
    mockApi({
      '/api/blogs?limit=100': [],
      '/api/auth/check-email': { email: 'taken@example.com', available: false, reason: 'this email is already registered — try logging in' },
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/register' });
    await user.type(screen.getByLabelText('Email'), 'taken@example.com');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This email is already registered');
    expect(screen.queryByRole('heading', { name: 'Almost there' })).not.toBeInTheDocument();
  });

  it('refuses mismatched passwords without calling the API', async () => {
    const fetchMock = mockApi({
      '/api/blogs?limit=100': [],
      '/api/auth/check-email': { email: 'new@example.com', available: true, reason: null },
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/register' });
    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Almost there' });
    await user.type(screen.getByLabelText('Name'), 'N');
    await user.type(screen.getByLabelText('Username'), 'newbie');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Confirm password'), 'password999');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords don’t match.');
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/auth/register')).toBe(false);
  });

  it('offers to resend the link when an unverified user logs in', async () => {
    const resent: unknown[] = [];
    mockApi({
      '/api/blogs?limit=100': [],
      '/api/auth/login': reply(403, { detail: 'email not verified' }),
      '/api/auth/resend-verification': (init?: RequestInit) => {
        resent.push(bodyOf(init));
        return reply(202, { detail: 'ok' });
      },
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/login' });
    await user.type(screen.getByLabelText('Username or email'), 'smriti');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Please verify your email first.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resend verification email' }));
    expect(await screen.findByText(/A new link is on its way/)).toBeInTheDocument();
    expect(resent).toEqual([{ identifier: 'smriti' }]);
  });

  it('the emailed link verifies, logs in and opens the feed', async () => {
    const fetchMock = mockApi({
      '/api/auth/verify-email': { access_token: 'tok', token_type: 'bearer', user: me },
      '/api/blogs?limit=100': [],
    });
    renderApp(<App />, { route: '/verify-email?token=abc.def.ghi' });
    await waitFor(() => expect(localStorage.getItem('authToken')).toBe('tok'));
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/verify-email');
    expect(bodyOf(call?.[1])).toEqual({ token: 'abc.def.ghi' });
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/verify-email')).toHaveLength(1);
  });

  it('explains an expired or used link', async () => {
    mockApi({ '/api/auth/verify-email': reply(400, { detail: 'this email is already verified — please log in' }) });
    renderApp(<App />, { route: '/verify-email?token=used' });
    expect(await screen.findByRole('alert')).toHaveTextContent('This email is already verified');
  });
});

describe('profile', () => {
  it('shows the bio on the profile and saves edits', async () => {
    mockApi({
      '/api/users/me': (init?: RequestInit) =>
        init?.method === 'PATCH' ? { ...me, ...bodyOf(init) } : { ...me, bio: 'I write about travel.' },
      '/api/blogs?limit=100': [],
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/profile', loggedIn: true });

    expect(await screen.findByText('I write about travel.')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Edit profile/ }));
    const bio = screen.getByLabelText('About you');
    await user.clear(bio);
    await user.type(bio, 'Now I write about food.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Now I write about food.')).toBeInTheDocument();
  });

  it('uploads a photo as the raw request body', async () => {
    let uploaded: RequestInit | undefined;
    mockApi({
      '/api/users/me': me,
      '/api/blogs?limit=100': [],
      '/api/users/me/photo': (init?: RequestInit) => {
        uploaded = init;
        return { ...me, photo_url: '/api/users/1/photo?v=1' };
      },
    });
    const user = userEvent.setup();
    renderApp(<App />, { route: '/profile', loggedIn: true });
    await screen.findByRole('heading', { name: me.name });

    const file = new File([new Uint8Array([1, 2, 3])], 'me.png', { type: 'image/png' });
    await user.upload(screen.getByTestId('photo-input'), file);

    expect(await screen.findByRole('button', { name: /Remove photo/ })).toBeInTheDocument();
    expect(uploaded?.method).toBe('PUT');
    expect((uploaded?.headers as Record<string, string>)['Content-Type']).toBe('image/png');
    expect(uploaded?.body).toBe(file);
    expect(screen.getByRole('img', { name: me.name })).toHaveAttribute('src', '/api/users/1/photo?v=1');
  });
});
