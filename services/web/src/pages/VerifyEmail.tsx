import { LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';
import { Alert } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

/** Landing page for the emailed link: /verify-email?token=… → verify, log in, open the feed. */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(token ? null : 'This link is missing its token.');
  // Links work once: StrictMode runs effects twice in development, so only send once.
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    api
      .verifyEmail(token)
      .then((session) => {
        startSession(session);
        navigate('/home', { replace: true });
      })
      .catch((err: Error) => setError(err.message.charAt(0).toUpperCase() + err.message.slice(1)));
  }, [token, startSession, navigate]);

  if (error) {
    return (
      <AuthLayout
        title="Couldn’t verify your email"
        subtitle="The link didn’t work."
        footer={
          <>
            Need a new link?{' '}
            <Link to="/login" className="font-semibold text-accent-text underline-offset-4 hover:underline">
              Log in
            </Link>{' '}
            and we’ll offer to send one.
          </>
        }
      >
        <Alert>{error}</Alert>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Verifying your email…" subtitle="This only takes a moment." footer={null}>
      <div className="flex justify-center py-4" aria-busy="true">
        <LoaderCircle aria-label="Verifying" className="size-8 animate-spin text-accent" />
      </div>
    </AuthLayout>
  );
}
