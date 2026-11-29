import { cn } from './ui';

export const AVATARS = [1, 2, 3, 4, 5] as const;
export const avatarSrc = (n: number) => `/avatars/${n}.webp`;

interface AvatarProps {
  name: string;
  avatar: number | null | undefined;
  /** Uploaded photo; shown instead of the avatar when present. */
  photoUrl?: string | null;
  size?: number;
  /** Pink ring: used for the signed-in user and for writers. */
  ring?: boolean;
  className?: string;
  /** Decorative avatars (next to a visible name) get empty alt text. */
  decorative?: boolean;
}

export function Avatar({ name, avatar, photoUrl, size = 32, ring, className, decorative = true }: AvatarProps) {
  const style = { width: size, height: size };
  const ringClass = ring ? 'ring-2 ring-accent ring-offset-2 ring-offset-bg' : '';
  const src = photoUrl || (avatar ? avatarSrc(avatar) : null);
  if (src) {
    return (
      <img
        src={src}
        alt={decorative ? '' : name}
        width={size}
        height={size}
        loading="lazy"
        className={cn('shrink-0 rounded-full object-cover', ringClass, className)}
        style={style}
      />
    );
  }
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={cn(
        'glass-accent inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-accent-text',
        ringClass,
        className,
      )}
      style={{ ...style, fontSize: Math.max(11, size * 0.42) }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
