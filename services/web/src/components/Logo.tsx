import { Link } from 'react-router';

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-ink">
      <span
        aria-hidden
        className="btn-gloss flex size-[30px] items-center justify-center rounded-[9px] text-[17px] font-bold"
      >
        b
      </span>
      Blogspot
    </Link>
  );
}
