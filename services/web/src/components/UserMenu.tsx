import { LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../lib/auth';
import { Avatar } from './Avatar';

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  const item =
    'flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-soft';

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${user.name}`}
        onClick={() => setOpen((o) => !o)}
        className="flex cursor-pointer rounded-full"
      >
        <Avatar name={user.name} avatar={user.avatar} photoUrl={user.photo_url} size={36} ring />
      </button>
      {open && (
        <div id={menuId} role="menu" className="glass absolute right-0 top-12 z-40 w-56 rounded-[14px] p-1.5">
          <div className="border-b border-line px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate font-mono text-xs text-muted">@{user.username}</p>
          </div>
          <div className="pt-1.5">
            <button
              role="menuitem"
              type="button"
              className={item}
              onClick={() => {
                setOpen(false);
                navigate('/profile');
              }}
            >
              <UserRound aria-hidden className="size-4 text-muted" /> Profile
            </button>
            <button
              role="menuitem"
              type="button"
              className={item}
              onClick={() => {
                setOpen(false);
                logout();
                navigate('/login');
              }}
            >
              <LogOut aria-hidden className="size-4 text-muted" /> Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
