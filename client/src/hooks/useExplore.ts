import { useEffect } from 'react';
import { api } from '@/services/api';

/** First visit to a module is recorded once per module (PRD 8.2). Failures are ignored. */
export function useExplore(module: 'resume' | 'jd-match' | 'career' | 'interview' | 'chatbot' | 'credits') {
  useEffect(() => {
    const key = `explored:${module}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* ignore */ }
    api.post('/activity/explore', { module }).catch(() => undefined);
  }, [module]);
}
