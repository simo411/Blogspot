import { Link } from 'react-router';
import type { Blog } from '../lib/api';
import { parseApiDate, readingMinutes, relativeTime } from '../lib/time';
import { Avatar } from './Avatar';
import { Chip, Skeleton } from './ui';

export function PostCard({ blog }: { blog: Blog }) {
  const date = parseApiDate(blog.created_at);
  return (
    <article className="glass group relative flex flex-col gap-3 rounded-[18px] p-5 transition hover:-translate-y-0.5">
      <div className="flex items-center gap-2 text-[13px]">
        <Avatar name={blog.author.name} avatar={blog.author.avatar} photoUrl={blog.author.photo_url} size={26} />
        <span className="font-semibold">{blog.author.name}</span>
        <span className="text-muted">
          · <time dateTime={date.toISOString()}>{relativeTime(date)}</time>
        </span>
      </div>
      <h3 className="text-lg leading-snug font-semibold tracking-tight">
        {/* The ::after makes the whole card clickable while keeping one real link. */}
        <Link
          to={`/blogs/${blog.id}`}
          className="after:absolute after:inset-0 after:rounded-[18px] after:content-[''] group-hover:text-accent-text focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-accent"
        >
          {blog.title}
        </Link>
      </h3>
      <p className="line-clamp-3 text-sm leading-6 text-muted">{blog.body}</p>
      <Chip className="mt-auto self-start">{readingMinutes(blog.body)} min read</Chip>
    </article>
  );
}

export function PostCardSkeleton() {
  return (
    <div className="glass flex flex-col gap-3 rounded-[18px] p-5">
      <div className="flex items-center gap-2">
        <Skeleton className="size-[26px] rounded-full" />
        <Skeleton className="h-3.5 w-32" />
      </div>
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-2/3" />
      <Skeleton className="mt-1 h-6 w-20 rounded-full" />
    </div>
  );
}
