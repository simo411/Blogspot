import { ArrowLeft, FileX, Link2, PenLine, Trash2 } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Button, ButtonLink, Chip, EmptyState, Skeleton } from '../components/ui';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBlog, useBlogs, useDeleteBlog } from '../lib/queries';
import { longDate, parseApiDate, readingMinutes, relativeTime } from '../lib/time';

/** Plain-text body → paragraphs on blank lines, <br> on single newlines. */
function Body({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className="text-[17px] leading-[1.8] text-ink">
      {paragraphs.map((p, i) => (
        <p key={i} className="my-5 break-words">
          {p.split('\n').map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {line}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

export default function Article() {
  const id = Number(useParams().id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: blog, isPending, isError, error } = useBlog(id);
  const { data: all } = useBlogs();
  const del = useDeleteBlog();
  const [confirming, setConfirming] = useState(false);

  const more = useMemo(
    () => (blog && all ? all.filter((b) => b.author.id === blog.author.id && b.id !== blog.id).slice(0, 4) : []),
    [all, blog],
  );

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Link copied');
    } catch {
      toast('Couldn’t copy the link', 'error');
    }
  };

  const onDelete = () =>
    del.mutate(id, {
      onSuccess: () => {
        setConfirming(false);
        toast('Post deleted');
        navigate('/home');
      },
      onError: (err) => toast(err.message, 'error'),
    });

  if (isPending) {
    return (
      <div aria-busy="true" className="mx-auto max-w-[1100px] px-4 pt-8 sm:px-6">
        <Skeleton className="mb-8 h-4 w-48" />
        <Skeleton className="mb-3 h-10 w-full max-w-[680px]" />
        <Skeleton className="mb-8 h-10 w-2/3 max-w-[480px]" />
        <Skeleton className="mb-3 h-4 w-full max-w-[720px]" />
        <Skeleton className="mb-3 h-4 w-full max-w-[720px]" />
        <Skeleton className="h-4 w-1/2 max-w-[360px]" />
      </div>
    );
  }

  if (isError || !blog) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-[560px] px-4 pt-16">
        <EmptyState
          icon={<FileX aria-hidden className="size-5" />}
          title={notFound ? 'This post doesn’t exist' : 'Couldn’t load this post'}
          action={<ButtonLink to="/home" variant="secondary">Back to feed</ButtonLink>}
        >
          {notFound ? 'It may have been deleted by its author.' : error?.message}
        </EmptyState>
      </div>
    );
  }

  const date = parseApiDate(blog.created_at);
  const isOwner = user?.id === blog.author.id;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pt-7 pb-24 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-7 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/home" className="inline-flex items-center gap-1.5 hover:text-ink">
          <ArrowLeft aria-hidden className="size-4" /> Feed
        </Link>
        <span aria-hidden>/</span>
        <span aria-current="page" className="max-w-[60ch] truncate text-ink">
          {blog.title}
        </span>
      </nav>

      <div className="flex flex-wrap items-start gap-14">
        <article className="max-w-[720px] min-w-0 flex-[999_1_600px]">
          <h1 className="text-[clamp(30px,4.4vw,42px)] leading-[1.12] font-bold tracking-[-0.03em] break-words">{blog.title}</h1>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-6">
            <div className="flex items-center gap-3">
              <Avatar name={blog.author.name} avatar={blog.author.avatar} photoUrl={blog.author.photo_url} size={42} ring />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">{blog.author.name}</span>
                <span className="font-mono text-xs text-muted">
                  <time dateTime={date.toISOString()} title={longDate(date)}>
                    {longDate(date)}
                  </time>{' '}
                  · {readingMinutes(blog.body)} min read
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={copyLink}>
                <Link2 aria-hidden className="size-4" /> Copy link
              </Button>
              {isOwner && (
                <Button variant="ghost" size="sm" onClick={() => setConfirming(true)} className="border border-line">
                  <Trash2 aria-hidden className="size-4" /> Delete
                </Button>
              )}
            </div>
          </div>

          <Body text={blog.body} />
        </article>

        <aside aria-label={`More from ${blog.author.name}`} className="flex flex-[1_1_240px] flex-col gap-4 lg:sticky lg:top-24">
          <section className="glass rounded-[18px] p-5">
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={blog.author.name} avatar={blog.author.avatar} photoUrl={blog.author.photo_url} size={40} ring />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{blog.author.name}</p>
                <p className="truncate font-mono text-xs text-muted">@{blog.author.username}</p>
              </div>
            </div>
            {blog.author.bio && <p className="mb-4 text-sm leading-6 break-words whitespace-pre-line">{blog.author.bio}</p>}
            <h2 className="mb-2 font-mono text-xs font-medium tracking-[0.06em] text-muted uppercase">More from {blog.author.name.split(' ')[0]}</h2>
            {more.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {more.map((b) => (
                  <li key={b.id}>
                    <Link to={`/blogs/${b.id}`} className="-mx-2 block rounded-[10px] px-2 py-2 hover:bg-soft/70">
                      <span className="line-clamp-2 text-sm font-medium">{b.title}</span>
                      <span className="text-xs text-muted">{relativeTime(parseApiDate(b.created_at))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">This is their only post so far.</p>
            )}
            <Link to={`/home?author=${encodeURIComponent(blog.author.username)}`} className="mt-3 inline-block">
              <Chip>See all posts</Chip>
            </Link>
          </section>
          {!isOwner && (
            <section className="glass-accent flex flex-col gap-3 rounded-[18px] p-5">
              <h2 className="text-[15px] font-semibold text-accent-text">Inspired?</h2>
              <p className="text-sm leading-6">Write your own take and share it with everyone here.</p>
              <ButtonLink to="/write" size="sm" className="self-start">
                <PenLine aria-hidden className="size-4" /> Write a post
              </ButtonLink>
            </section>
          )}
        </aside>
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete this post?"
        description={<>“{blog.title}” will be removed for everyone. This can’t be undone.</>}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={onDelete} loading={del.isPending}>
              <Trash2 aria-hidden className="size-4" /> Delete post
            </Button>
          </>
        }
      />
    </div>
  );
}
