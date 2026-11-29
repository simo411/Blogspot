import { Inbox, PenLine, RotateCw, SearchX, X } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Avatar } from '../components/Avatar';
import { PostCard, PostCardSkeleton } from '../components/PostCard';
import { Button, ButtonLink, cn, EmptyState } from '../components/ui';
import type { Blog, PublicUser } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBlogs } from '../lib/queries';
import { greeting, groupByDate, parseApiDate } from '../lib/time';

type Tab = 'latest' | 'mine';

function matches(blog: Blog, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [blog.title, blog.body, blog.author.name, blog.author.username].some((s) => s.toLowerCase().includes(needle));
}

export default function Feed() {
  const { user } = useAuth();
  const { data: blogs, isPending, isError, error, refetch, isFetching } = useBlogs();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'mine' ? 'mine' : 'latest';
  const q = params.get('q') ?? '';
  const authorFilter = params.get('author');

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const writers = useMemo(() => {
    const byId = new Map<number, { author: PublicUser; count: number }>();
    for (const b of blogs ?? []) {
      const entry = byId.get(b.author.id);
      byId.set(b.author.id, { author: b.author, count: (entry?.count ?? 0) + 1 });
    }
    return [...byId.values()].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [blogs]);

  const visible = useMemo(
    () =>
      (blogs ?? []).filter(
        (b) =>
          (tab === 'latest' || b.author.id === user?.id) &&
          (!authorFilter || b.author.username === authorFilter) &&
          matches(b, q),
      ),
    [blogs, tab, user?.id, authorFilter, q],
  );
  const groups = useMemo(() => groupByDate(visible, (b) => parseApiDate(b.created_at)), [visible]);
  const filtered = Boolean(q || authorFilter || tab === 'mine');
  const filterAuthor = writers.find((w) => w.author.username === authorFilter)?.author;

  const tabClass = (active: boolean) =>
    cn(
      'h-[34px] cursor-pointer rounded-[9px] px-3.5 text-sm transition',
      active ? 'glass-accent font-semibold text-accent-text' : 'font-medium text-muted hover:text-ink',
    );

  return (
    <div className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-8 px-4 pt-8 pb-20 sm:px-6">
      <main className="min-w-0 flex-[999_1_640px]">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted">
              {greeting()}, {user?.name.split(' ')[0]}
            </p>
            <h1 className="text-[28px] font-bold tracking-tight">Feed</h1>
          </div>
          <div role="group" aria-label="Show posts" className="glass flex gap-1 rounded-[12px] p-1">
            <button type="button" aria-pressed={tab === 'latest'} className={tabClass(tab === 'latest')} onClick={() => setParam('tab', null)}>
              Latest
            </button>
            <button type="button" aria-pressed={tab === 'mine'} className={tabClass(tab === 'mine')} onClick={() => setParam('tab', 'mine')}>
              Your posts
            </button>
          </div>
        </div>

        {(q || filterAuthor) && (
          <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
            {q && (
              <button type="button" onClick={() => setParam('q', null)} className="glass-accent inline-flex cursor-pointer items-center gap-1.5 rounded-full py-1 pr-2 pl-3 font-medium text-accent-text">
                Search: “{q}” <X aria-hidden className="size-3.5" />
                <span className="sr-only">Clear search</span>
              </button>
            )}
            {filterAuthor && (
              <button type="button" onClick={() => setParam('author', null)} className="glass-accent inline-flex cursor-pointer items-center gap-1.5 rounded-full py-1 pr-2 pl-1.5 font-medium text-accent-text">
                <Avatar name={filterAuthor.name} avatar={filterAuthor.avatar} photoUrl={filterAuthor.photo_url} size={20} />
                {filterAuthor.name} <X aria-hidden className="size-3.5" />
                <span className="sr-only">Show all writers</span>
              </button>
            )}
          </div>
        )}

        {isPending && (
          <div aria-busy="true" aria-label="Loading posts" className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <PostCardSkeleton key={i} />
            ))}
          </div>
        )}

        {isError && (
          <EmptyState
            icon={<RotateCw aria-hidden className="size-5" />}
            title="Couldn’t load the feed"
            action={
              <Button variant="secondary" onClick={() => refetch()} loading={isFetching}>
                Try again
              </Button>
            }
          >
            {error.message}
          </EmptyState>
        )}

        {blogs && groups.length === 0 && (
          filtered ? (
            <EmptyState icon={<SearchX aria-hidden className="size-5" />} title={tab === 'mine' && !q && !authorFilter ? 'You haven’t posted yet' : 'No posts match'}>
              {tab === 'mine' && !q && !authorFilter ? (
                <>
                  Your stories will show up here. <Link to="/write" className="font-semibold text-accent-text underline-offset-4 hover:underline">Write your first one</Link>.
                </>
              ) : (
                'Try a different search, or clear the filters.'
              )}
            </EmptyState>
          ) : (
            <EmptyState
              icon={<Inbox aria-hidden className="size-5" />}
              title="No blogs yet"
              action={<ButtonLink to="/write">Write the first one</ButtonLink>}
            >
              Blogspot is quiet right now. Be the first to share something.
            </EmptyState>
          )
        )}

        {groups.map((g) => (
          <section key={g.label} aria-labelledby={`group-${g.label.replace(/\s+/g, '-').toLowerCase()}`} className="mb-8">
            <h2
              id={`group-${g.label.replace(/\s+/g, '-').toLowerCase()}`}
              className="mb-3 font-mono text-xs font-medium tracking-[0.06em] text-muted uppercase"
            >
              {g.label}
            </h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
              {g.items.map((b) => (
                <PostCard key={b.id} blog={b} />
              ))}
            </div>
          </section>
        ))}
      </main>

      <aside aria-label="Writers" className="flex flex-[1_1_260px] flex-col gap-4">
        {writers.length > 0 && (
          <section className="glass rounded-[18px] p-5">
            <h2 className="mb-4 text-[15px] font-semibold">Writers</h2>
            <ul className="flex flex-col gap-1">
              {writers.map(({ author, count }) => {
                const active = authorFilter === author.username;
                return (
                  <li key={author.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setParam('author', active ? null : author.username)}
                      className={cn(
                        '-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-[12px] px-2 py-2 text-left transition',
                        active ? 'glass-accent' : 'hover:bg-soft/70',
                      )}
                    >
                      <Avatar name={author.name} avatar={author.avatar} photoUrl={author.photo_url} size={38} ring />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-semibold">{author.name}</span>
                        <span className="truncate font-mono text-xs text-muted">@{author.username}</span>
                      </span>
                      <span className="font-mono text-xs text-muted">{count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section className="glass-accent flex flex-col gap-3 rounded-[18px] p-5">
          <h2 className="text-[15px] font-semibold text-accent-text">Have something to say?</h2>
          <p className="text-sm leading-6 text-ink">Share what you are building, reading or thinking about.</p>
          <ButtonLink to="/write" size="sm" className="self-start">
            <PenLine aria-hidden className="size-4" /> Start writing
          </ButtonLink>
        </section>
      </aside>
    </div>
  );
}
