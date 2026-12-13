import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { m } from 'motion/react';
import { Copy, Download, KeyRound, ShieldAlert } from 'lucide-react';
import { S } from '@/content/strings';
import { Button, Checkbox, IconTile, InlineNotice, useToast } from '@/components/ui';
import { Brand } from '@/components/brand/Brand';
import { useAuth } from '@/context/AuthContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { downloadTextFile } from '@/utils/files';

/** Shown once after registration. The user must tick the box to continue. */
export default function RecoveryCodes() {
  useDocumentTitle(S.auth.codesTitle);
  const { recoveryCodes, clearRecoveryCodes } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [ack, setAck] = useState(false);
  if (!recoveryCodes) return <Navigate to="/dashboard" replace />;

  const text = `${S.auth.codesFileHeader}\n\n${recoveryCodes.join('\n')}\n`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(recoveryCodes.join('\n')); toast.success(S.common.copied); } catch { toast.error('Could not copy. Please select the codes and copy them manually.'); }
  };
  return (
    <main id="main" className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 grain opacity-60" aria-hidden />
      <Brand className="relative mb-8" tagline />
      <div className="card card-framed relative w-full max-w-lg p-6 sm:p-9">
        <IconTile size="lg" tone="gilt" className="mb-5"><KeyRound className="h-6 w-6" aria-hidden /></IconTile>
        <h1>{S.auth.codesTitle}</h1>
        <p className="mt-2 text-sm text-muted">{S.auth.codesIntro}</p>
        <InlineNotice tone="warning" className="mt-5 flex gap-2"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{S.auth.codesWarning}</span></InlineNotice>
        <ol className="mt-6 grid grid-cols-1 gap-3" aria-label={S.auth.codesTitle}>
          {recoveryCodes.map((c, i) => (
            <m.li key={c} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.04 }}
              className="flex select-all items-center gap-3 rounded-xl border border-border bg-surface-2/60 px-4 py-3.5 font-mono text-[0.95rem] tracking-[0.12em] sm:text-base">
              <span className="select-none text-xs text-gilt-ink" aria-hidden>{String(i + 1).padStart(2, '0')}</span>{c}
            </m.li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Copy className="h-4 w-4" />} onClick={copy}>{S.auth.codesCopy}</Button>
          <Button variant="secondary" icon={<Download className="h-4 w-4" />} onClick={() => downloadTextFile('recovery-codes.txt', text)}>{S.auth.codesDownload}</Button>
        </div>
        <div className="mt-6 border-t border-border pt-5">
          <Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} label={S.auth.codesSaved} />
          <Button className="mt-4" size="lg" block disabled={!ack} disabledReason="Tick the box to confirm you saved your codes" onClick={() => { clearRecoveryCodes(); navigate('/dashboard', { replace: true }); }}>{S.auth.codesContinue}</Button>
        </div>
      </div>
    </main>
  );
}
