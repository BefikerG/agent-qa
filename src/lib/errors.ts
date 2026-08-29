export class AgentQaError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable = false
  ) {
    super(message);
    this.name = "AgentQaError";
  }
}

export function normalizeError(error: unknown): { code: string; message: string; retryable: boolean } {
  if (error instanceof AgentQaError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable
    };
  }

  if (error instanceof Error) {
    return {
      code: "unknown_error",
      message: error.message,
      retryable: false
    };
  }

  return {
    code: "unknown_error",
    message: "Unknown error",
    retryable: false
  };
}

