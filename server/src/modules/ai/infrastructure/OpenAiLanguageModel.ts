import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  InternalServerError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import { env } from '../../../config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';
import type {
  LanguageModel,
  StructuredCompletion,
  StructuredCompletionRequest,
} from '../domain/LanguageModel.js';

const SCHEMA_NAME = /^[A-Za-z0-9_-]{1,64}$/;

class UnreadableModelOutput extends Error {
  constructor() {
    super('Model output could not be read');
    this.name = 'UnreadableModelOutput';
  }
}

/** OpenAI Responses API. Features never import this class; they use LanguageModel. */
export class OpenAiLanguageModel implements LanguageModel {
  readonly available = true;
  private readonly client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      timeout: env.OPENAI_TIMEOUT_MS,
      maxRetries: 0,
    });
  }

  async completeStructured<T>(request: StructuredCompletionRequest<T>): Promise<StructuredCompletion<T>> {
    if (!SCHEMA_NAME.test(request.schemaName)) {
      throw AppError.internal('AI schema name is invalid');
    }
    try {
      return await this.requestOnce(request);
    } catch (error) {
      if (!isRetryable(error)) throw this.toAppError(error);
      try {
        return await this.requestOnce(request);
      } catch (retryError) {
        throw this.toAppError(retryError);
      }
    }
  }

  private async requestOnce<T>(request: StructuredCompletionRequest<T>): Promise<StructuredCompletion<T>> {
    const response = await this.client.responses.create({
      model: env.OPENAI_MODEL,
      instructions: request.instructions,
      input: JSON.stringify(request.input),
      store: false,
      max_output_tokens: 4000,
      text: {
        format: {
          type: 'json_schema',
          name: request.schemaName,
          strict: true,
          schema: request.jsonSchema,
        },
      },
    });

    if (response.error) {
      console.error('[ai] response error', request.task, response.error.code, response.error.message);
      if (response.error.code === 'rate_limit_exceeded') {
        throw AppError.rateLimited('AI is busy. Try again in a moment.');
      }
      throw new UnreadableModelOutput();
    }
    const text = response.output_text?.trim() ?? '';
    if (!text || (response.status && response.status !== 'completed')) {
      console.error('[ai] incomplete response', request.task, response.status ?? 'empty');
      throw new UnreadableModelOutput();
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new UnreadableModelOutput();
    }

    let output: T;
    try {
      output = request.parse(parsed);
    } catch (error) {
      console.error(
        '[ai] unreadable output',
        request.task,
        error instanceof Error ? error.message : error,
      );
      throw new UnreadableModelOutput();
    }

    return {
      output,
      model: response.model,
      usage: response.usage
        ? {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
          }
        : undefined,
    };
  }

  private toAppError(error: unknown): AppError {
    if (error instanceof AppError) return error;
    if (error instanceof UnreadableModelOutput) {
      return AppError.internal('The model returned an unusable answer. Try again.');
    }
    if (error instanceof RateLimitError) {
      return AppError.rateLimited('AI is busy. Try again in a moment.');
    }
    if (error instanceof AuthenticationError || error instanceof PermissionDeniedError) {
      return AppError.unavailable('The OpenAI API key was rejected.');
    }
    if (error instanceof APIConnectionTimeoutError) {
      return AppError.unavailable('The AI request timed out. Try again.');
    }
    if (error instanceof APIConnectionError) {
      return AppError.unavailable('The AI service could not be reached. Try again.');
    }
    const status = error instanceof APIError ? error.status : undefined;
    console.error('[ai] provider failure', status ?? '', error instanceof Error ? error.message : error);
    return AppError.internal('The AI request failed. Try again.');
  }
}

function isRetryable(error: unknown) {
  if (error instanceof UnreadableModelOutput) return true;
  if (error instanceof APIConnectionTimeoutError) return false;
  if (error instanceof APIConnectionError) return true;
  return error instanceof InternalServerError;
}
