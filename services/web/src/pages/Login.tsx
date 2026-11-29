import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { ResendVerification } from '../components/ResendVerification';
import { Alert, Button, Field } from '../components/ui';
import { ApiError, EMAIL_NOT_VERIFIED } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setUnverified(false);
    try {
      await login(username.trim(), password);
      // Return to the page that sent us here, if any.
      const from = (location.state as { from?: { pathname: string; search?: string } } | null)?.from;
      navigate(from ? `${from.pathname}${from.search ?? ''}` : '/home', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.message === EMAIL_NOT_VERIFIED) setUnverified(true);
      else setError(err instanceof ApiError && err.status === 401 ? 'That username and password don’t match.' : (err as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to read and write on Blogspot."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-semibold text-accent-text underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        {unverified && (
          <div role="status" className="glass-accent flex flex-col gap-2 rounded-[12px] px-3.5 py-3 text-sm">
            <p className="font-medium text-accent-text">Please verify your email first.</p>
            <p>We sent you a link when you signed up. Click it to finish setting up your account.</p>
            <ResendVerification identifier={username} />
          </div>
        )}
        <Field label="Username or email" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" size="lg" loading={busy} className="mt-2 w-full">
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
