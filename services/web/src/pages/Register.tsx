import { MailCheck } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { ResendVerification } from '../components/ResendVerification';
import { Alert, Button, Field } from '../components/ui';
import { api } from '../lib/api';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Sign-up in three steps:
 *   email    the API checks the address can receive mail and isn't registered
 *   details  name, username, password → account created, verification email sent
 *   inbox    "check your email": the link verifies the address and logs you in
 */
export default function Register() {
  const [step, setStep] = useState<'email' | 'details' | 'inbox'>('email');
  const [email, setEmail] = useState('');
  const [form, setForm] = useState({ name: '', username: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const checkEmail = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.checkEmail(email.trim());
      if (res.available) {
        setEmail(res.email); // normalised by the API
        setStep('details');
      } else {
        setError(capitalise(res.reason ?? 'This email can’t be used.'));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const createAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError('Passwords don’t match.');
      return;
    }
    setBusy(true);
    try {
      await api.register({ name: form.name.trim(), username: form.username.trim(), email, password: form.password });
      setStep('inbox');
    } catch (err) {
      setError(capitalise((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <>
      Already have an account?{' '}
      <Link to="/login" className="font-semibold text-accent-text underline-offset-4 hover:underline">
        Log in
      </Link>
    </>
  );

  if (step === 'inbox') {
    return (
      <AuthLayout title="Check your inbox" subtitle="One last step: confirm your email address." footer={footer}>
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="glass-accent flex size-14 items-center justify-center rounded-2xl text-accent-text">
            <MailCheck aria-hidden className="size-7" />
          </div>
          <p className="text-[15px] leading-7">
            We sent a link to <strong className="break-all">{email}</strong>. Click it and you’ll be logged straight in.
          </p>
          <p className="text-sm text-muted">The link expires in 24 hours. Can’t find it? Check spam, or</p>
          <ResendVerification identifier={email} label="send it again" />
        </div>
      </AuthLayout>
    );
  }

  if (step === 'details') {
    return (
      <AuthLayout title="Almost there" subtitle="Tell us your name and pick a password." footer={footer}>
        <form onSubmit={createAccount} className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 rounded-[12px] border border-line bg-surface/70 px-3.5 py-2.5 text-sm">
            <span className="min-w-0 font-medium break-all">{email}</span>
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setError(null);
              }}
              className="cursor-pointer font-semibold text-accent-text underline-offset-4 hover:underline"
            >
              Change
            </button>
          </div>
          {error && <Alert>{error}</Alert>}
          <Field label="Name" autoComplete="name" required maxLength={100} value={form.name} onChange={set('name')} autoFocus />
          <Field
            label="Username"
            autoComplete="username"
            required
            minLength={3}
            maxLength={50}
            pattern="[A-Za-z0-9_.\-]+"
            hint="Letters, numbers, dots, dashes and underscores."
            value={form.username}
            onChange={set('username')}
          />
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            hint="At least 8 characters."
            value={form.password}
            onChange={set('password')}
          />
          <Field label="Confirm password" type="password" autoComplete="new-password" required minLength={8} value={form.confirm} onChange={set('confirm')} />
          <Button type="submit" size="lg" loading={busy} className="mt-2 w-full">
            Create account
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start with your email. We’ll check it can receive mail." footer={footer}>
      <form onSubmit={checkEmail} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <Button type="submit" size="lg" loading={busy} className="mt-2 w-full">
          Continue
        </Button>
      </form>
    </AuthLayout>
  );
}
