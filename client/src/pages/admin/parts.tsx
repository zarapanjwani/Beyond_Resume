import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AdminError, adminApi } from './adminApi';

/** Loads one admin endpoint. A 403 means the admin session ended. */
export function useAdminData<T>(path: string, onSignedOut: () => void) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: undefined }));
    adminApi.get<T>(path).then((data) => setState({ data, loading: false })).catch((e: AdminError) => {
      if (e.status === 403) onSignedOut();
      setState({ loading: false, error: e.message });
    });
  }, [path, onSignedOut]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

export const Head = ({ cols }: { cols: string[] }) => <thead><tr className="border-b border-border bg-surface-2/50 text-left text-2xs uppercase tracking-[0.12em] text-muted">{cols.map((c, i) => <th key={`${c}${i}`} className="px-3 py-2.5 font-semibold">{c}</th>)}</tr></thead>;
export const Wrap = ({ children, narrow }: { children: ReactNode; narrow?: boolean }) => <div className="card overflow-x-auto"><table className={`w-full text-sm ${narrow ? 'min-w-[280px]' : 'min-w-[560px]'}`}>{children}</table></div>;
