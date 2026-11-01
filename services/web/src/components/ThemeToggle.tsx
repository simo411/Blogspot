import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Light theme' : 'Dark theme'}
      className="glass flex size-10 cursor-pointer items-center justify-center rounded-[11px] text-ink transition hover:text-accent-text"
    >
      {dark ? <Sun aria-hidden className="size-[17px]" /> : <Moon aria-hidden className="size-[17px]" />}
    </button>
  );
}
