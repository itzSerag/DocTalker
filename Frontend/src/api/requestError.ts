export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export async function responseError(
  response: Response,
): Promise<ApiRequestError> {
  const body = (await response.json().catch(() => null)) as {
    message?: unknown;
    code?: unknown;
  } | null;
  const fallback =
    response.status === 404
      ? "The chat API route is unavailable. Please contact support."
      : response.status === 502 ||
          response.status === 503 ||
          response.status === 504
        ? "The API server is temporarily unavailable. Please try again shortly."
        : `The request failed (${response.status}). Please try again.`;
  return new ApiRequestError(
    typeof body?.message === "string" ? body.message : fallback,
    response.status,
    typeof body?.code === "string" ? body.code : undefined,
  );
}
