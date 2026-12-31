import { jsonInstruction } from './json.ts';
import { toPortableSchema, type PortableSchema } from './schema.ts';
import { ProviderError, type CompletionRequest } from './types.ts';

/** The endpoint refused the schema itself, not the rest of the request. */
const SCHEMA_COMPLAINT =
  /schema|response_format|responseformat|output_config|structured|json_object|requested parameters/i;

/**
 * Asks for native structured output first. If this endpoint and model reject it, asks the same model for
 * JSON in the prompt instead, and remembers that. It never changes provider or model.
 */
export function createStructured() {
  const promptOnly = new Set<string>();
  return async <T>(
    r: CompletionRequest,
    send: (portable: PortableSchema, prompt: string, native: boolean) => Promise<T>,
  ): Promise<{ portable: PortableSchema; reply: T }> => {
    const portable = toPortableSchema(r.schema);
    const viaPrompt = () => send(portable, r.prompt + jsonInstruction(portable), false);
    const key = `${r.model}\n${r.schemaName}`;
    if (promptOnly.has(key)) return { portable, reply: await viaPrompt() };
    try {
      return { portable, reply: await send(portable, r.prompt, true) };
    } catch (error) {
      const rejected =
        error instanceof ProviderError &&
        error.kind === 'config' &&
        SCHEMA_COMPLAINT.test(error.message);
      if (!rejected) throw error;
      const reply = await viaPrompt();
      promptOnly.add(key);
      return { portable, reply };
    }
  };
}

/** Schema names allow letters, digits, _ and -, up to 64 characters. */
export const safeName = (name: string) =>
  name.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 64) || 'output';
