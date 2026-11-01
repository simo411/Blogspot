import { ArrowLeft, Send } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useToast } from '../components/Toast';
import { Alert, Button, Chip } from '../components/ui';
import { useCreateBlog } from '../lib/queries';
import { readingMinutes, wordCount } from '../lib/time';

const TITLE_MAX = 200;

export default function Write() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const create = useCreateBlog();
  const navigate = useNavigate();
  const toast = useToast();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Grow the editor with its content instead of scrolling inside a box.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(320, el.scrollHeight)}px`;
  }, [body]);

  const canPublish = title.trim().length > 0 && body.trim().length > 0 && !create.isPending;

  const publish = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canPublish) return;
    create.mutate(
      { title: title.trim(), body: body.trim() },
      {
        onSuccess: (blog) => {
          toast('Your post is live');
          navigate(`/blogs/${blog.id}`);
        },
      },
    );
  };

  const words = wordCount(body);

  return (
    <div className="mx-auto max-w-[820px] px-4 pt-7 pb-24 sm:px-6">
      <Link to="/home" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-4" /> Feed
      </Link>

      <form
        onSubmit={publish}
        onKeyDown={(e) => {
          // ⌘/Ctrl + Enter publishes from anywhere in the form.
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') publish();
        }}
        className="glass flex flex-col rounded-[22px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-7">
          <h1 className="text-[15px] font-semibold">New post</h1>
          <div className="flex items-center gap-2">
            <Chip>
              {words} {words === 1 ? 'word' : 'words'} · {readingMinutes(body)} min read
            </Chip>
            <Button type="submit" disabled={!canPublish} loading={create.isPending}>
              <Send aria-hidden className="size-4" /> Publish
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2 px-5 pt-6 pb-8 sm:px-7">
          {create.isError && <Alert>{create.error.message}</Alert>}
          <label htmlFor="post-title" className="sr-only">
            Title
          </label>
          <textarea
            id="post-title"
            rows={1}
            required
            maxLength={TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                bodyRef.current?.focus();
              }
            }}
            placeholder="Give it a title"
            className="w-full resize-none border-0 bg-transparent text-[clamp(26px,4vw,36px)] leading-tight font-bold tracking-tight text-ink placeholder:text-muted/60 focus:outline-none"
            style={{ fieldSizing: 'content' } as React.CSSProperties}
          />
          {title.length > TITLE_MAX - 40 && (
            <p className="text-xs text-muted">
              {TITLE_MAX - title.length} characters left
            </p>
          )}
          <label htmlFor="post-body" className="sr-only">
            Story
          </label>
          <textarea
            id="post-body"
            ref={bodyRef}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tell your story… Leave a blank line between paragraphs."
            className="min-h-80 w-full resize-none border-0 bg-transparent text-[17px] leading-[1.8] text-ink placeholder:text-muted/70 focus:outline-none"
          />
        </div>
      </form>
      <p className="mt-3 text-center text-xs text-muted">
        Tip: press <kbd className="rounded border border-line px-1 font-mono">⌘</kbd> +{' '}
        <kbd className="rounded border border-line px-1 font-mono">Enter</kbd> to publish.
      </p>
    </div>
  );
}
