/**
 * The only AI type other modules import.
 * A feature owns its instructions, JSON schema, and parser.
 * This port completes one structured response and does not know about OpenAI.
 */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface StructuredCompletionRequest<T> {
  /** Stable id, such as `catalog.recipe_quantities`. Stored on the run log. */
  task: string;
  instructions: string;
  input: unknown;
  /** a-z, A-Z, 0-9, underscore, or dash. At most 64 characters. */
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  parse: (value: unknown) => T;
  organizationId: string;
  actorUserId: string;
}

export interface StructuredCompletion<T> {
  output: T;
  model: string;
  usage?: TokenUsage;
}

export interface LanguageModel {
  readonly available: boolean;
  completeStructured<T>(request: StructuredCompletionRequest<T>): Promise<StructuredCompletion<T>>;
}
