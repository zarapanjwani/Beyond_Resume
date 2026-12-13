import { ProviderError } from '../types.js';

/** Convert a non-OK HTTP response into a ProviderError the client knows how to handle. */
export async function toProviderError(res: Response): Promise<ProviderError> {
  const retryAfter = Number(res.headers.get('retry-after'));
  const retryAfterMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined;
  // The body may contain a useful message but never contains our key. Keep it short.
  const body = (await res.text().catch(() => '')).slice(0, 300);
  if (res.status === 429) return new ProviderError('rate_limit', `Rate limited: ${body}`, { status: 429, retryAfterMs });
  if (res.status >= 500) return new ProviderError('server', `Provider error ${res.status}`, { status: res.status });
  return new ProviderError('client', `Provider rejected the request (${res.status}): ${body}`, { status: res.status });
}

export function wrapFetchError(err: unknown, signal: AbortSignal): ProviderError {
  if (err instanceof ProviderError) return err;
  if (signal.aborted) {
    const reason = signal.reason as { kind?: string } | undefined;
    return new ProviderError(reason?.kind === 'timeout' ? 'timeout' : 'aborted', 'Request aborted');
  }
  return new ProviderError('server', `Network error: ${(err as Error).message}`);
}
