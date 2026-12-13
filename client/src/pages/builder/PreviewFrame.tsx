import { useEffect, useRef, useState } from 'react';
import { S } from '@/content/strings';
import { ErrorState, Skeleton } from '@/components/ui';
import { api } from '@/services/api';
import type { BuilderData, TemplateName } from '@/services/types';

const PAGE_W = 794; // A4 at 96 dpi

/** Shows the exact HTML the PDF is made from, in a sandboxed iframe, scaled to fit (PRD 12.4). */
export function PreviewFrame({ data, template }: { data: BuilderData; template: TemplateName }) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(1123);

  useEffect(() => {
    setState('loading');
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api.post<{ html: string }>('/resume-builder/render', { data, template })
        .then((d) => { if (!ctrl.signal.aborted) { setHtml(d.html); setState('ready'); } })
        .catch(() => { if (!ctrl.signal.aborted) setState('error'); });
    }, 400);
    return () => { ctrl.abort(); clearTimeout(timer); };
  }, [data, template]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / PAGE_W)));
    ro.observe(el);
    setScale(Math.min(1, el.clientWidth / PAGE_W));
    return () => ro.disconnect();
  }, []);

  const onLoad = () => {
    const doc = frame.current?.contentDocument;
    if (doc) setHeight(Math.max(1123, doc.documentElement.scrollHeight));
  };

  return (
    <div ref={wrap} className="w-full">
      {state === 'error' ? <ErrorState message={S.builder.previewError} className="py-8" /> : (
        <div className="relative overflow-hidden rounded-xl border border-border bg-white shadow-lift" style={{ height: height * scale }}>
          {state === 'loading' && <div className="absolute inset-0 z-10 flex items-start justify-center bg-white/70 p-6" role="status" aria-label={S.builder.previewLoading}><Skeleton className="h-full w-full" /></div>}
          <iframe ref={frame} title={S.builder.preview} srcDoc={html} sandbox="allow-same-origin" onLoad={onLoad} scrolling="no"
            style={{ position: 'absolute', left: 0, top: 0, width: PAGE_W, height, transform: `scale(${scale})`, transformOrigin: 'top left', border: 0, background: '#fff' }} />
        </div>
      )}
    </div>
  );
}
