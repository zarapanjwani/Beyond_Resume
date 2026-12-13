import { useLocation, useNavigate } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, IconTile } from '@/components/ui';
import { Brand } from '@/components/brand/Brand';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function SessionExpired() {
  useDocumentTitle(S.sessionExpired.title);
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  return (
    <main id="main" className="relative flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="pointer-events-none absolute inset-0 grain opacity-60" aria-hidden />
      <Brand className="relative mb-10" />
      <div className="card card-framed relative flex w-full max-w-md animate-fade-in flex-col items-center p-8 sm:p-10">
        <IconTile size="xl" tone="warning" className="mb-5"><Clock className="h-7 w-7" aria-hidden /></IconTile>
        <h1>{S.sessionExpired.title}</h1>
        <p className="mt-2 max-w-sm text-sm text-muted">{S.sessionExpired.body}</p>
        <Button className="mt-7" size="lg" onClick={() => navigate('/login', { replace: true, state: { from, expired: true } })}>{S.sessionExpired.button}</Button>
      </div>
    </main>
  );
}
