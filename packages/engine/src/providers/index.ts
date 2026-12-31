import { PROVIDER_IDS, type ProviderId, type ProviderStatus } from '@hustings/core';
import { anthropic } from './anthropic.ts';
import { chat } from './chat.ts';
import { gemini } from './gemini.ts';
import { ollama } from './ollama.ts';
import { openai } from './openai.ts';
import { ProviderError, type Env, type Provider } from './types.ts';

export * from './types.ts';
export { toPortableSchema, type JsonSchema, type PortableSchema } from './schema.ts';
export { extractJson } from './json.ts';

const OLLAMA_DEFAULT = 'http://127.0.0.1:11434';

interface Entry {
  label: string;
  keyEnv: string | null;
  baseUrl: string;
}
const CATALOG: Record<ProviderId, Entry> = {
  anthropic: {
    label: 'Anthropic',
    keyEnv: 'ANTHROPIC_API_KEY',
    baseUrl: 'https://api.anthropic.com',
  },
  openai: { label: 'OpenAI', keyEnv: 'OPENAI_API_KEY', baseUrl: 'https://api.openai.com/v1' },
  gemini: {
    label: 'Google Gemini',
    keyEnv: 'GEMINI_API_KEY',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  },
  openrouter: {
    label: 'OpenRouter',
    keyEnv: 'OPENROUTER_API_KEY',
    baseUrl: 'https://openrouter.ai/api/v1',
  },
  ollama: { label: 'Ollama', keyEnv: null, baseUrl: OLLAMA_DEFAULT },
  'openai-compatible': {
    label: 'OpenAI-compatible server',
    keyEnv: 'OPENAI_COMPATIBLE_API_KEY',
    baseUrl: '',
  },
};

const read = (env: Env, name: string | null) => (name && env[name]?.trim()) || null;

function readKey(env: Env, name: string): string | null {
  const key = read(env, name);
  // fetch would reject this with an error that quotes the header value.
  if (key && !/^[\x21-\x7e]+$/.test(key))
    throw new ProviderError('config', `${name} contains spaces or non-ASCII characters.`);
  return key;
}

function readBaseUrl(raw: string, name: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ProviderError('config', `${name} is not a valid URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ProviderError('config', `${name} must start with http:// or https://.`);
  if (url.username || url.password)
    throw new ProviderError('config', `${name} must not contain a user name or password.`);
  return url.origin + url.pathname.replace(/\/+$/, '');
}

/** Accepts what the Ollama CLI accepts: a URL, host:port or a bare host. */
function ollamaUrl(env: Env): string {
  const raw = read(env, 'OLLAMA_HOST');
  if (!raw) return OLLAMA_DEFAULT;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  const base = readBaseUrl(hasScheme ? raw : `http://${raw}`, 'OLLAMA_HOST');
  const url = new URL(base);
  if (!hasScheme && !/:\d+$/.test(raw)) url.port = '11434';
  // A server listens on 0.0.0.0; a client connects to loopback.
  if (url.hostname === '0.0.0.0') url.hostname = '127.0.0.1';
  return url.origin + url.pathname.replace(/\/+$/, '');
}

function resolve(id: ProviderId, env: Env): { baseUrl: string; key: string | null } {
  const entry = CATALOG[id];
  if (id === 'ollama') return { baseUrl: ollamaUrl(env), key: null };
  const key = entry.keyEnv ? readKey(env, entry.keyEnv) : null;
  if (id !== 'openai-compatible') return { baseUrl: entry.baseUrl, key };
  const base = read(env, 'OPENAI_COMPATIBLE_BASE_URL');
  return { baseUrl: base ? readBaseUrl(base, 'OPENAI_COMPATIBLE_BASE_URL') : '', key };
}

export function createProvider(
  id: ProviderId,
  env: Env,
  fetchImpl: typeof fetch = fetch,
): Provider {
  const { baseUrl, key } = resolve(id, env);
  const { label, keyEnv } = CATALOG[id];
  if (!baseUrl)
    throw new ProviderError('config', 'Set OPENAI_COMPATIBLE_BASE_URL to use this provider.');
  const http = { baseUrl, fetchImpl, secrets: key ? [key] : [] };
  if (id === 'ollama') return ollama(http);
  if (id === 'openai-compatible') return chat(id, { ...http, label }, key);
  if (!key) throw new ProviderError('config', `Set ${keyEnv} to use ${label}.`);
  switch (id) {
    case 'anthropic':
      return anthropic(http, key);
    case 'openai':
      return openai(http, key);
    case 'gemini':
      return gemini(http, key);
    case 'openrouter':
      return chat(id, { ...http, label }, key);
  }
}

const isLocal = (baseUrl: string) =>
  /^https?:\/\/(?:localhost|[a-z0-9-]+\.localhost|127(?:\.\d+){3}|\[::1\])(?::|\/|$)/i.test(
    baseUrl,
  );

/**
 * `hasKey` means "nothing is missing to try it": Ollama needs no key, and an OpenAI-compatible server
 * needs only its base URL. It says nothing about whether a call would succeed.
 */
export function providerCatalog(env: Env): Omit<ProviderStatus, 'lastVerifiedAt'>[] {
  return PROVIDER_IDS.map((id) => {
    const { label, keyEnv } = CATALOG[id];
    try {
      const { baseUrl, key } = resolve(id, env);
      const ready = id === 'ollama' || (id === 'openai-compatible' ? baseUrl !== '' : key !== null);
      return { id, label, keyEnv, hasKey: ready, baseUrl, local: isLocal(baseUrl) };
    } catch {
      // Misconfigured: createProvider explains what is wrong.
      return { id, label, keyEnv, hasKey: false, baseUrl: CATALOG[id].baseUrl, local: false };
    }
  });
}
