import { AppError } from '../../../shared/errors/AppError.js';
import type {
  LanguageModel,
  StructuredCompletion,
  StructuredCompletionRequest,
} from '../domain/LanguageModel.js';

/** Used when no provider key is configured, so the API can still boot. */
export class UnavailableLanguageModel implements LanguageModel {
  readonly available = false;

  completeStructured<T>(_request: StructuredCompletionRequest<T>): Promise<StructuredCompletion<T>> {
    return Promise.reject(AppError.unavailable('AI is not configured.'));
  }
}
