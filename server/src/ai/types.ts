export type ProviderName = 'gemini' | 'groq';
export type ChatMessage = { role: 'user' | 'assistant'; content: string };

/** What a provider adapter receives. Already redacted. */
export type ProviderRequest = {
  system: string;
  messages: ChatMessage[];
  json: boolean;
  temperature: number;
  maxOutputTokens: number;
};

export type ProviderErrorKind = 'rate_limit' | 'timeout' | 'server' | 'client' | 'invalid_output' | 'aborted';

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly opts: { status?: number; retryAfterMs?: number } = {},
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export interface Provider {
  readonly name: ProviderName;
  /** Model name, for logs. */
  readonly model?: string;
  /** Stable label such as "gemini#2:model-name". Used for cooldowns and logs. Never contains the key. */
  readonly id?: string;
  enabled(): boolean;
  generate(req: ProviderRequest, signal: AbortSignal): Promise<string>;
  stream(req: ProviderRequest, signal: AbortSignal): AsyncGenerator<string>;
}
