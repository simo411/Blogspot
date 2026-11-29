import { useState } from 'react';
import { api } from '../lib/api';
import { cn } from './ui';

/**
 * "Send the link again" button. The API is deliberately vague about whether
 * anything was sent (so it can't be used to probe accounts), so we only say
 * the request went through.
 */
export function ResendVerification({
  identifier,
  label = 'Resend verification email',
  className,
}: {
  identifier: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  const resend = async () => {
    setState('sending');
    setError(null);
    try {
      await api.resendVerification(identifier.trim());
      setState('sent');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  };

  if (state === 'sent') {
    return <p className={cn('text-sm', className)}>A new link is on its way. Check your inbox and spam folder.</p>;
  }
  return (
    <div className={className}>
      <button
        type="button"
        onClick={resend}
        disabled={state === 'sending' || !identifier.trim()}
        className="cursor-pointer text-sm font-semibold text-accent-text underline underline-offset-4 disabled:cursor-wait disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : label}
      </button>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}
