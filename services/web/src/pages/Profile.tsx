import { BadgeCheck, Camera, Check, ImagePlus, PencilLine, Trash2 } from 'lucide-react';
import { type FormEvent, useMemo, useRef, useState } from 'react';
import { Avatar, AVATARS, avatarSrc } from '../components/Avatar';
import { Dialog } from '../components/Dialog';
import { PostCard } from '../components/PostCard';
import { useToast } from '../components/Toast';
import { Button, ButtonLink, Chip, cn, Field, TextArea } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useBlogs } from '../lib/queries';
import { longDate, parseApiDate } from '../lib/time';

const BIO_MAX = 500;
const PHOTO_MAX_MB = 5;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export default function Profile() {
  const { user, setUser } = useAuth();
  const { data: blogs } = useBlogs();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: '', bio: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const mine = useMemo(() => (blogs ?? []).filter((b) => b.author.id === user?.id), [blogs, user?.id]);
  if (!user) return null;

  const uploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow picking the same file again
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return toast('Choose a JPEG, PNG, WebP or GIF image.', 'error');
    if (file.size > PHOTO_MAX_MB * 1024 * 1024) return toast(`Photos must be under ${PHOTO_MAX_MB} MB.`, 'error');
    setPhotoBusy(true);
    try {
      setUser(await api.uploadPhoto(file));
      toast('Photo updated');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      setUser(await api.deletePhoto());
      toast('Photo removed');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const startEditing = () => {
    setDraft({ name: user.name, bio: user.bio ?? '' });
    setEditing(true);
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      setUser(await api.updateProfile({ name: draft.name, bio: draft.bio }));
      setEditing(false);
      toast('Profile saved');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  // A photo is shown instead of the avatar, so picking an avatar removes the photo.
  const choose = async (n: number) => {
    setSaving(n);
    try {
      const updated = await api.setAvatar(n);
      setUser(user.photo_url ? await api.deletePhoto() : updated);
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
      <section className="glass rounded-[22px] p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-6">
          <div className="relative">
            <Avatar name={user.name} avatar={user.avatar} photoUrl={user.photo_url} size={112} ring decorative={false} />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={photoBusy}
              aria-label={user.photo_url ? 'Change photo' : 'Upload photo'}
              className="btn-gloss absolute right-0 bottom-0 flex size-9 cursor-pointer items-center justify-center rounded-full disabled:cursor-wait"
            >
              <Camera aria-hidden className={cn('size-4', photoBusy && 'animate-pulse')} />
            </button>
            <input ref={fileInput} type="file" accept={PHOTO_TYPES.join(',')} hidden onChange={uploadPhoto} data-testid="photo-input" />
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
            <dd className="flex flex-wrap items-center gap-2 font-medium break-all">
              {user.email}
              {user.email_verified && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-text">
                  <BadgeCheck aria-hidden className="size-4" /> Verified
                </span>
              )}
            </dd>
          </dl>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()} loading={photoBusy}>
            <Camera aria-hidden className="size-4" /> {user.photo_url ? 'Change photo' : 'Upload photo'}
          </Button>
          {user.photo_url && (
            <Button variant="ghost" size="sm" onClick={removePhoto} disabled={photoBusy} className="border border-line">
              <Trash2 aria-hidden className="size-4" /> Remove photo
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setPicking(true)} className="border border-line">
            <ImagePlus aria-hidden className="size-4" /> Pick an avatar
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">JPEG, PNG, WebP or GIF up to {PHOTO_MAX_MB} MB. We crop it to a square.</p>

        <div className="mt-6 border-t border-line pt-6">
          {editing ? (
            <form onSubmit={saveProfile} className="flex max-w-[560px] flex-col gap-4">
              <Field label="Name" required maxLength={100} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="profile-bio" className="text-sm font-medium text-ink">
                  About you
                </label>
                <TextArea
                  id="profile-bio"
                  rows={4}
                  maxLength={BIO_MAX}
                  placeholder="A few words about yourself: what you write about, where you’re from, what you love…"
                  value={draft.bio}
                  onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                />
                <span className="self-end font-mono text-xs text-muted">
                  {draft.bio.length}/{BIO_MAX}
                </span>
              </div>
              <div className="flex gap-2">
                <Button type="submit" loading={savingProfile}>
                  Save
                </Button>
                <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[640px]">
                <h2 className="mb-1.5 font-mono text-xs font-medium tracking-[0.06em] text-muted uppercase">About</h2>
                {user.bio ? (
                  <p className="text-[15px] leading-7 break-words whitespace-pre-line">{user.bio}</p>
                ) : (
                  <p className="text-sm text-muted italic">You haven’t written a bio yet. Tell readers who you are.</p>
                )}
              </div>
              <Button variant="secondary" size="sm" onClick={startEditing}>
                <PencilLine aria-hidden className="size-4" /> Edit profile
              </Button>
            </div>
          )}
        </div>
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

      <Dialog
        open={picking}
        onClose={() => setPicking(false)}
        title="Choose your avatar"
        description={user.photo_url ? 'This replaces your photo.' : 'It shows next to everything you write.'}
      >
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
