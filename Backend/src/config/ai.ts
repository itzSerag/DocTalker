import AppError from '../utils/appError';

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
export function providerError(error: unknown): AppError {
    const status = (error as { status?: number })?.status;
    if (status === 429)
        return new AppError(
            'Gemini’s free service is busy or its daily allowance has been reached. Try again later. This attempt will not use a question.',
            429
        );
    if (status === 401 || status === 403)
        return new AppError(
            'The AI service is not available with the current configuration. Please contact support.',
            503
        );
    if (error instanceof AppError) return error;
    return new AppError(
        'The AI service could not complete this request. Please try again. This attempt will not use a question.',
        502
    );
}
