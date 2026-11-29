import { ArrowRight, Moon, PenLine, Search } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar } from '../components/Avatar';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { ButtonLink, Chip, Skeleton } from '../components/ui';
import { useBlogs } from '../lib/queries';
import { parseApiDate, readingMinutes, relativeTime } from '../lib/time';

const FEATURES = [
  { icon: PenLine, title: 'Write without friction', text: 'A clean editor, live word count and reading time. Publish in one click.' },
  { icon: Search, title: 'Find what matters', text: 'Search every post and writer instantly, or browse one writer’s stories.' },
  { icon: Moon, title: 'Easy on the eyes', text: 'Light and dark themes that follow your device, built to be read for hours.' },
];

export default function Landing() {
  // The feed API is public, so visitors get a real preview of what's inside.
  const { data: blogs, isPending } = useBlogs();
  const latest = (blogs ?? []).slice(0, 3);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <ButtonLink to="/login" variant="ghost">
            Log in
          </ButtonLink>
        </div>
      </header>

      <main id="main">
        <section className="mx-auto max-w-[880px] px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24">
          <Chip className="mb-6">Stories, notes and ideas</Chip>
          <h1 className="text-[clamp(38px,7vw,68px)] leading-[1.02] font-bold tracking-[-0.04em] text-balance">
            Explore the world <span className="text-accent-text">through words.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-[560px] text-lg leading-8 text-muted">
            Blogspot is a calm place to write, read and share stories with people who write to think.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/register" size="lg">
              Get started <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
            <ButtonLink to="/login" size="lg" variant="secondary">
              I have an account
            </ButtonLink>
          </div>
        </section>

        <section aria-labelledby="latest" className="mx-auto max-w-[1100px] px-4 pb-16 sm:px-6">
          <h2 id="latest" className="mb-4 text-center font-mono text-xs font-medium tracking-[0.06em] text-muted uppercase">
            Latest on Blogspot
          </h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
            {isPending &&
              Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="glass flex flex-col gap-3 rounded-[18px] p-5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-3.5 w-full" />
                </div>
              ))}
            {latest.map((b) => (
              <Link key={b.id} to={`/blogs/${b.id}`} className="glass flex flex-col gap-3 rounded-[18px] p-5 transition hover:-translate-y-0.5">
                <span className="flex items-center gap-2 text-[13px]">
                  <Avatar name={b.author.name} avatar={b.author.avatar} photoUrl={b.author.photo_url} size={24} />
                  <span className="font-semibold">{b.author.name}</span>
                  <span className="text-muted">· {relativeTime(parseApiDate(b.created_at))}</span>
                </span>
                <span className="text-lg leading-snug font-semibold tracking-tight">{b.title}</span>
                <span className="line-clamp-2 text-sm leading-6 text-muted">{b.body}</span>
                <Chip className="mt-auto self-start">{readingMinutes(b.body)} min read</Chip>
              </Link>
            ))}
          </div>
          {!isPending && latest.length === 0 && (
            <p className="glass mx-auto max-w-md rounded-[18px] p-6 text-center text-sm text-muted">
              No posts yet. Create an account and write the very first one.
            </p>
          )}
        </section>

        <section aria-label="Features" className="mx-auto grid max-w-[1100px] grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4 px-4 pb-24 sm:px-6">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="glass rounded-[18px] p-6">
              <span className="glass-accent mb-4 flex size-11 items-center justify-center rounded-[13px] text-accent-text">
                <Icon aria-hidden className="size-5" />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-muted">{text}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line py-8 text-center text-sm text-muted">Blogspot · Write to think.</footer>
    </div>
  );
}
