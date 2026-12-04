import AppError from '../utils/appError';
import logger from '../utils/logger';

// Explicit allowlist: do not silently fall back to a paid provider or model.
export const AVAILABLE_MODELS = {
    'gemini-text': { label: 'Gemini 3.8 Flash', model: 'gemini-3.8-flash' },
    'gemini-hydrogen': { label: 'Gemini Hydrogen', model: 'gemini-4-hydrogen' },
} as const;
export type ModelType = keyof typeof AVAILABLE_MODELS;
export const EMBEDDING_MODEL = 'gemini-embedding-001';
export function resolveModel(type: string = 'gemini-text'): string {
    if (!Object.hasOwn(AVAILABLE_MODELS, type))
        throw new AppError('This model is coming soon. Choose Gemini Flash or Hydrogen.', 400);
    return AVAILABLE_MODELS[type as ModelType].model;
}
export interface ProviderContext {
    operation: 'generation' | 'stream' | 'embedding';
    model: string;
}
export function upstreamStatus(error: unknown): number | undefined {
    const failure = error as { status?: unknown; statusCode?: unknown; response?: { status?: unknown } } | null;
    const status = failure?.status ?? failure?.statusCode ?? failure?.response?.status;
    return typeof status === 'number' && Number.isInteger(status) ? status : undefined;
}
export function providerError(error: unknown, context?: ProviderContext): AppError {
    if (error instanceof AppError) return error;
    const status = upstreamStatus(error);
    const name = error instanceof Error ? error.name : '';
    let httpStatus = 502;
    let code = 'AI_RESPONSE_FAILED';
    let message = 'Gemini could not complete the response. Please try again.';
    let retryAfterSeconds: number | undefined;
    if (status === 429) {
        httpStatus = 429;
        code = 'AI_RATE_LIMITED';
        retryAfterSeconds = 60;
        message = 'Gemini’s request limit has been reached. Please try the other model or try again later.';
    } else if (status === 503 || status === 500 || status === 502) {
        httpStatus = 503;
        code = 'AI_BUSY';
        retryAfterSeconds = 10;
        message = 'Gemini is experiencing high demand. Please try the other model or try again shortly.';
    } else if (status === 401 || status === 403) {
        httpStatus = 503;
        code = 'AI_ACCESS_DENIED';
        message = 'This assistant is temporarily unavailable. Please try the other model or try again later.';
    } else if (status === 404) {
        httpStatus = 503;
        code = 'AI_MODEL_UNAVAILABLE';
        message = 'This assistant is unavailable right now. Please choose the other model.';
    } else if (status === 400) {
        httpStatus = 503;
        code = 'AI_REQUEST_REJECTED';
        message = 'This assistant could not process the request. Please try the other model or contact support.';
    } else if (status === 504 || name === 'TimeoutError' || name === 'AbortError') {
        httpStatus = 504;
        code = 'AI_TIMEOUT';
        retryAfterSeconds = 10;
        message = 'Gemini took too long to respond. Please try again.';
    } else if (name === 'GoogleGenerativeAIResponseError') {
        httpStatus = 422;
        code = 'AI_CONTENT_BLOCKED';
        message = 'Gemini could not answer this question from the supplied content. Please rephrase it.';
    }
    // Never log raw SDK errors: they can contain prompts, URLs, or API credentials.
    logger.warn({ event: 'ai_provider_failure', ...context, upstreamStatus: status, code }, 'Google AI request failed');
    return Object.assign(new AppError(`${message} This attempt will not use a question.`, httpStatus), {
        code,
        retryAfterSeconds,
    });
}
