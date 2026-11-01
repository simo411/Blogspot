import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { Alert, Button, Field } from '../components/ui';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const justRegistered = (location.state as { registered?: string } | null)?.registered;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
      // Return to the page that sent us here, if any.
      const from = (location.state as { from?: { pathname: string; search?: string } } | null)?.from;
      navigate(from ? `${from.pathname}${from.search ?? ''}` : '/home', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'That username and password don’t match.' : (err as Error).message);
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
        {justRegistered && !error && (
          <p role="status" className="glass-accent rounded-[12px] px-3.5 py-2.5 text-sm font-medium text-accent-text">
            Account created. Log in as @{justRegistered}.
          </p>
        )}
        {error && <Alert>{error}</Alert>}
        <Field label="Username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" size="lg" loading={busy} className="mt-2 w-full">
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
