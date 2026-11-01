import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { ButtonLink } from './ui';
import { UserMenu } from './UserMenu';

/** Layout for signed-in pages: sticky glass header + page content. */
export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const q = location.pathname === '/home' ? (params.get('q') ?? '') : '';

  // The input owns its text; the URL (?q=) follows it shortly after. Driving the
  // input from the URL directly drops keystrokes when typing fast.
  const [text, setText] = useState(q);
  const pushed = useRef(q);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    // Only adopt URL changes we didn't make ourselves (clear chip, back button, navigation).
    if (q !== pushed.current) {
      pushed.current = q;
      setText(q);
    }
  }, [q]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const locationRef = useRef(location);
  locationRef.current = location;

  // ⌘K / Ctrl+K focuses search, like most modern apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onSearch = (value: string) => {
    setText(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const here = locationRef.current;
      const onHome = here.pathname === '/home';
      const next = new URLSearchParams(onHome ? here.search : undefined);
      if (value) next.set('q', value);
      else next.delete('q');
      pushed.current = value;
      navigate({ pathname: '/home', search: next.toString() }, { replace: onHome });
    }, 120);
  };

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="glass-bar sticky top-0 z-30">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-6">
          <Logo to="/home" />
          <form
            role="search"
            onSubmit={(e) => e.preventDefault()}
            className="relative order-last flex w-full items-center sm:order-none sm:w-auto sm:max-w-[420px] sm:flex-1"
          >
            <label htmlFor="site-search" className="sr-only">
              Search posts and writers
            </label>
            <Search aria-hidden className="pointer-events-none absolute left-3 size-4 text-muted" />
            <input
              ref={searchRef}
              id="site-search"
              type="search"
              value={text}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search posts and writers"
              autoComplete="off"
              className="h-10 w-full rounded-[11px] border border-line bg-bg/60 pr-14 pl-9 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
            <kbd className="pointer-events-none absolute right-2.5 hidden rounded-md border border-line bg-surface/70 px-1.5 py-0.5 font-mono text-[11px] text-muted sm:block">
              ⌘K
            </kbd>
          </form>
          <div className="ml-auto flex items-center gap-2.5">
            <ThemeToggle />
            <ButtonLink to="/write" variant="primary" className="max-sm:px-3">
              <Plus aria-hidden className="size-4" strokeWidth={2.4} />
              <span className="max-sm:sr-only">New post</span>
            </ButtonLink>
            <UserMenu />
          </div>
        </div>
      </header>
      <div id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </div>
    </div>
  );
}
