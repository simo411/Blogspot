import { Check, ImagePlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar, AVATARS, avatarSrc } from '../components/Avatar';
import { Dialog } from '../components/Dialog';
import { PostCard } from '../components/PostCard';
import { useToast } from '../components/Toast';
import { Button, ButtonLink, Chip, cn } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBlogs } from '../lib/queries';
import { longDate, parseApiDate } from '../lib/time';

export default function Profile() {
  const { user, setUser } = useAuth();
  const { data: blogs } = useBlogs();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);

  const mine = useMemo(() => (blogs ?? []).filter((b) => b.author.id === user?.id), [blogs, user?.id]);
  if (!user) return null;

  const choose = async (n: number) => {
    setSaving(n);
    try {
      setUser(await api.setAvatar(n));
      setPicking(false);
      toast('Avatar updated');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 pt-8 pb-24 sm:px-6">
      <section className="glass flex flex-wrap items-center gap-6 rounded-[22px] p-6 sm:p-8">
        <div className="relative">
          <Avatar name={user.name} avatar={user.avatar} size={96} ring />
        </div>
        <div className="min-w-[220px] flex-1">
          <h1 className="text-[28px] font-bold tracking-tight">{user.name}</h1>
          <p className="font-mono text-sm text-muted">@{user.username}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip>{mine.length} {mine.length === 1 ? 'post' : 'posts'}</Chip>
            <Chip>Joined {longDate(parseApiDate(user.created_at))}</Chip>
          </div>
        </div>
        <dl className="grid min-w-[220px] gap-1 text-sm">
          <dt className="text-muted">Email</dt>
          <dd className="font-medium break-all">{user.email}</dd>
        </dl>
        <Button variant="secondary" onClick={() => setPicking(true)}>
          <ImagePlus aria-hidden className="size-4" /> Change avatar
        </Button>
      </section>

      <section aria-labelledby="your-posts" className="mt-10">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="your-posts" className="text-xl font-semibold tracking-tight">
            Your posts
          </h2>
          <ButtonLink to="/write" size="sm">
            New post
          </ButtonLink>
        </div>
        {mine.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {mine.map((b) => (
              <PostCard key={b.id} blog={b} />
            ))}
          </div>
        ) : (
          <p className="glass rounded-[18px] p-6 text-sm text-muted">Nothing here yet. Your published posts will show up here.</p>
        )}
      </section>

      <Dialog open={picking} onClose={() => setPicking(false)} title="Choose your avatar" description="It shows next to everything you write.">
        <div role="radiogroup" aria-label="Avatars" className="mt-2 flex flex-wrap justify-center gap-2.5">
          {AVATARS.map((n) => {
            const selected = user.avatar === n;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Avatar ${n}`}
                disabled={saving !== null}
                onClick={() => choose(n)}
                className={cn(
                  'relative cursor-pointer rounded-full p-1 transition hover:scale-105 disabled:cursor-wait',
                  selected ? 'glass-accent' : 'hover:bg-soft',
                )}
              >
                <img src={avatarSrc(n)} alt="" width={56} height={56} className={cn('size-14 rounded-full object-cover', saving === n && 'opacity-50')} />
                {selected && (
                  <span className="btn-gloss absolute right-0 bottom-0 flex size-6 items-center justify-center rounded-full">
                    <Check aria-hidden className="size-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
}
