import { env } from '../../config/env.js';
import { splitList } from '../keys.js';
import { readSse } from '../sse.js';
import { ProviderError, type Provider, type ProviderRequest } from '../types.js';
import { toProviderError, wrapFetchError } from './http.js';

const URL = 'https://api.groq.com/openai/v1/chat/completions';

function body(model: string, req: ProviderRequest, stream: boolean) {
  return {
    model,
    messages: [{ role: 'system', content: req.system }, ...req.messages],
    temperature: req.temperature,
    max_tokens: req.maxOutputTokens,
    stream,
    ...(req.json ? { response_format: { type: 'json_object' } } : {}),
  };
}

export const groqModels = (): string[] => splitList(env.GROQ_MODEL);
export const groqKeys = (): string[] => splitList(env.GROQ_API_KEY, env.GROQ_API_KEY_2);

export function createGroqProvider(model: string, apiKey: string, slot = 1): Provider {
  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` });
  return {
  name: 'groq',
  model,
  id: `groq#${slot}:${model}`,
  enabled: () => Boolean(apiKey && model),

  async generate(req, signal) {
    try {
      const res = await fetch(URL, { method: 'POST', headers: headers(), body: JSON.stringify(body(model, req, false)), signal });
      if (!res.ok) throw await toProviderError(res);
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) throw new ProviderError('invalid_output', 'Empty response');
      return text;
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
  },

  async *stream(req, signal) {
    let res: Response;
    try {
      res = await fetch(URL, { method: 'POST', headers: headers(), body: JSON.stringify(body(model, req, true)), signal });
      if (!res.ok) throw await toProviderError(res);
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
    try {
      for await (const data of readSse(res)) {
        if (data === '[DONE]') return;
        const chunk = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
        const t = chunk.choices?.[0]?.delta?.content;
        if (t) yield t;
      }
    } catch (err) {
      throw wrapFetchError(err, signal);
    }
  },
  };
}

/** For each model, key 1 then key 2. */
export const groqProviders = (): Provider[] => {
  const keys = groqKeys();
  return groqModels().flatMap((model) => keys.map((key, i) => createGroqProvider(model, key, i + 1)));
};
