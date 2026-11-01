import { LoaderCircle } from 'lucide-react';
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useId,
} from 'react';
import { Link, type LinkProps } from 'react-router';

export const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none transition ' +
  'disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:translate-y-px';

const variants: Record<Variant, string> = {
  primary: 'btn-gloss hover:brightness-105',
  secondary: 'glass text-ink hover:bg-surface',
  ghost: 'text-muted hover:text-ink hover:bg-soft/70',
  danger: 'bg-danger text-danger-ink hover:brightness-110',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm rounded-[10px]',
  md: 'h-10 px-4 text-sm rounded-[11px]',
  lg: 'h-12 px-6 text-[15px] rounded-[14px]',
};

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cn(base, variants[variant], sizes[size], extra);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({ variant, size, loading, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  ...rest
}: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

/** Pink-glass pill for small highlights (read time, counts, labels). */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'glass-accent inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-xs font-medium text-accent-text',
        className,
      )}
    >
      {children}
    </span>
  );
}

const fieldClass =
  'w-full rounded-[12px] border border-line bg-surface/70 px-3.5 text-[15px] text-ink placeholder:text-muted/80 ' +
  'transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function Field({ label, hint, className, id, ...rest }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input id={inputId} className={cn(fieldClass, 'h-11', className)} {...rest} />
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldClass, 'py-3 leading-7', className)} {...rest} />;
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-[12px] border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm font-medium text-danger"
    >
      {children}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton', className)} />;
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="glass flex flex-col items-center gap-3 rounded-[20px] px-6 py-12 text-center">
      <div className="glass-accent flex size-12 items-center justify-center rounded-2xl text-accent-text">{icon}</div>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <p className="max-w-sm text-sm leading-6 text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Visually hidden but read by screen readers. */
export function SrOnly({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
