import { Types } from 'mongoose';
import { env } from '../../../config/env.js';
import type {
  LanguageModel,
  StructuredCompletion,
  StructuredCompletionRequest,
} from '../domain/LanguageModel.js';
import { AiRunModel } from './AiRunModel.js';

/**
 * Writes one row per call. The prompt and the model output stay out of the log.
 * A failed write does not hide the model result.
 */
export class RecordingLanguageModel implements LanguageModel {
  constructor(private readonly inner: LanguageModel) {}

  get available() {
    return this.inner.available;
  }

  async completeStructured<T>(request: StructuredCompletionRequest<T>): Promise<StructuredCompletion<T>> {
    const started = Date.now();
    try {
      const result = await this.inner.completeStructured(request);
      await this.record(request, {
        status: 'ok',
        model: result.model,
        inputTokens: result.usage?.inputTokens,
        outputTokens: result.usage?.outputTokens,
        latencyMs: Date.now() - started,
      });
      return result;
    } catch (error) {
      await this.record(request, {
        status: 'error',
        model: env.OPENAI_MODEL,
        latencyMs: Date.now() - started,
        errorMessage: error instanceof Error ? error.message.slice(0, 300) : 'AI request failed',
      });
      throw error;
    }
  }

  private async record(
    request: StructuredCompletionRequest<unknown>,
    row: {
      status: 'ok' | 'error';
      model: string;
      inputTokens?: number;
      outputTokens?: number;
      latencyMs: number;
      errorMessage?: string;
    },
  ) {
    if (!Types.ObjectId.isValid(request.organizationId)) return;
    try {
      await AiRunModel.create({
        organizationId: new Types.ObjectId(request.organizationId),
        actorUserId: Types.ObjectId.isValid(request.actorUserId)
          ? new Types.ObjectId(request.actorUserId)
          : undefined,
        task: request.task.slice(0, 80),
        model: row.model.slice(0, 80),
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        latencyMs: row.latencyMs,
        status: row.status,
        errorMessage: row.errorMessage,
      });
    } catch (error) {
      console.error('[ai] run log failed', error instanceof Error ? error.message : error);
    }
  }
}
