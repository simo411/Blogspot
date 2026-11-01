import { describe, expect, it, vi } from 'vitest';
import { api, ApiError, errorMessage, setUnauthorizedHandler, tokenStore } from './api';

describe('errorMessage', () => {
  it('uses string details', () => {
    expect(errorMessage({ detail: 'username or email is already registered' }, 'x')).toBe(
      'username or email is already registered',
    );
  });
  it('joins FastAPI validation errors by field', () => {
    const body = {
      detail: [
        { loc: ['body', 'password'], msg: 'String should have at least 8 characters' },
        { loc: ['body', 'username'], msg: 'Value error, bad' },
      ],
    };
    expect(errorMessage(body, 'x')).toBe('password: String should have at least 8 characters · username: bad');
  });
  it('falls back', () => {
    expect(errorMessage(null, 'fallback')).toBe('fallback');
  });
});

describe('request', () => {
  it('sends the bearer token and JSON body', async () => {
    tokenStore.set('abc');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 1 }), { status: 201 }));
    await api.createBlog({ title: 't', body: 'b' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/blogs');
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer abc');
    expect(init!.body).toBe('{"title":"t","body":"b"}');
  });

  it('logs out on 401 when a token was sent', async () => {
    tokenStore.set('expired');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'invalid or expired token' }), { status: 401 }));
    await expect(api.me()).rejects.toMatchObject({ status: 401, message: 'invalid or expired token' });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('turns network failures into a friendly error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await api.listBlogs().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(0);
  });

  it('returns undefined for 204', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.deleteBlog(3)).resolves.toBeUndefined();
  });
});
