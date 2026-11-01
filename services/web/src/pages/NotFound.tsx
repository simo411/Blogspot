import { Compass } from 'lucide-react';
import { ButtonLink, EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-[520px] items-center px-4">
      <div className="w-full">
        <EmptyState
          icon={<Compass aria-hidden className="size-5" />}
          title="This page wandered off"
          action={<ButtonLink to="/">Go home</ButtonLink>}
        >
          The link may be broken, or the page may have been removed.
        </EmptyState>
      </div>
    </main>
  );
}
