import Anthropic, { APIError, AuthenticationError, RateLimitError } from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { httpError } from './http.js';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-6';
let client;

// Sends one request and returns an object that matches the zod schema.
// Every failure becomes an HTTP error, so the rest of the app works without AI.
export async function askJson({ system, content, schema }) {
  try {
    client ??= new Anthropic();
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content }],
      output_config: { effort: 'low', format: betaZodOutputFormat(schema) },
    });
    if (response.stop_reason !== 'end_turn') {
      throw httpError(502, 'The AI could not complete this request. Please try again.');
    }
    return schema.parse(response.parsed_output);
  } catch (err) {
    if (err.status && err.expose) throw err;
    console.error('AI request failed:', err.message);
    if (err instanceof RateLimitError) throw httpError(503, 'The AI service is busy. Try again shortly.');
    if (err instanceof AuthenticationError || !(err instanceof APIError)) {
      throw httpError(503, 'AI is unavailable. Check ANTHROPIC_API_KEY on the server.');
    }
    throw httpError(502, 'The AI request failed. Please try again.');
  }
}
