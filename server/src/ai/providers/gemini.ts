import { env } from '../../config/env.js';
import { splitList } from '../keys.js';
import { readSse } from '../sse.js';
import { ProviderError, type Provider, type ProviderRequest } from '../types.js';
import { toProviderError, wrapFetchError } from './http.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function body(req: ProviderRequest) {
  return {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: {
      temperature: req.temperature,
      maxOutputTokens: req.maxOutputTokens,
      ...(req.json ? { responseMimeType: 'application/json' } : {}),
    },
  };
}

type GeminiChunk = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
};

const textOf = (c: GeminiChunk) => (c.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');

function assertNotBlocked(c: GeminiChunk) {
  if (c.promptFeedback?.blockReason) throw new ProviderError('invalid_output', `Blocked by provider: ${c.promptFeedback.blockReason}`);
}

/** GEMINI_MODEL may hold several model names separated by commas. They are tried in order. */
export const geminiModels = (): string[] => env.GEMINI_MODEL.split(',').map((m) => m.trim()).filter(Boolean);

export const geminiKeys = (): string[] => splitList(env.GEMINI_API_KEY, env.GEMINI_API_KEY_2);

export function createGeminiProvider(model: string, apiKey: string, slot = 1): Provider {
  return {
  name: 'gemini',
  model,
  id: `gemini#${slot}:${model}`,
  enabled: () => Boolean(apiKey && model),

  async generate(req, signal) {
    try {
      const res = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body(req)),
        signal,
      });
      if (!res.ok) throw await toProviderError(res);
      const json = (await res.json()) as GeminiChunk;
      assertNotBlocked(json);
      const text = textOf(json);
      if (!text.trim()) throw new ProviderError('invalid_output', 'Empty response');
      return text;
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
  },

  async *stream(req, signal) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body(req)),
        signal,
      });
      if (!res.ok) throw await toProviderError(res);
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
    try {
      for await (const data of readSse(res)) {
        const chunk = JSON.parse(data) as GeminiChunk;
        assertNotBlocked(chunk);
        const t = textOf(chunk);
        if (t) yield t;
      }
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
  },
  };
}

/**
 * Order: for each model, key 1 then key 2. So if key 1 has used up its free limit,
 * key 2 is tried on the same (best) model before moving to the next model.
 */
export const geminiProviders = (): Provider[] => {
  const keys = geminiKeys();
  return geminiModels().flatMap((model) => keys.map((key, i) => createGeminiProvider(model, key, i + 1)));
};
