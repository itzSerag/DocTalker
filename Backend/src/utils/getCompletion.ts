import { textOnly, textAndImage, textStream } from '../services/gemini';
import { resolveModel } from '../config/ai';
import AppError from './appError';
export const getCompletion = async (prompt: unknown, modelType = 'gemini-text'): Promise<string> => {
    if (modelType === 'gemini-text-image') {
        if (Array.isArray(prompt) && prompt.every((item) => typeof item === 'string')) return textAndImage(prompt);
        throw new AppError('Images must be an array of URLs.', 400);
    }
    resolveModel(modelType);
    return textOnly(typeof prompt === 'string' ? prompt : JSON.stringify(prompt), modelType);
};
export const getStream = async (prompt: unknown, modelType = 'gemini-text') => {
    resolveModel(modelType);
    return textStream(typeof prompt === 'string' ? prompt : JSON.stringify(prompt), modelType);
};
export default { getCompletion, getStream };
