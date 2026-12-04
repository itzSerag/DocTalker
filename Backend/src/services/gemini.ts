import { GoogleGenerativeAI, type Part } from '@google/generative-ai';
import { processImages } from '../utils/processImages';
import { resolveModel, providerError } from '../config/ai';
import AppError from '../utils/appError';

export function getGeminiModel(type = 'gemini-text') {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new AppError('The AI service is not configured. Please contact support.', 503);
    return new GoogleGenerativeAI(apiKey).getGenerativeModel({
        model: resolveModel(type),
        generationConfig: { maxOutputTokens: 2048, temperature: 0.2 },
    });
}
export const textOnly = async (prompt: string, type = 'gemini-text'): Promise<string> => {
    try {
        return (await getGeminiModel(type).generateContent(prompt)).response.text();
    } catch (error) {
        throw providerError(error);
    }
};
export const textAndImage = async (
    images: string[],
    prompt = 'Transcribe the text in this image accurately.'
): Promise<string> => {
    try {
        const parts = await processImages(images);
        if (!parts.length) throw new AppError('No readable image was provided.', 422);
        return (await getGeminiModel().generateContent([prompt, ...parts] as (string | Part)[])).response.text();
    } catch (error) {
        throw providerError(error);
    }
};
export const textStream = async (prompt: string, type = 'gemini-text') => {
    try {
        return (await getGeminiModel(type).generateContentStream(prompt)).stream;
    } catch (error) {
        throw providerError(error);
    }
};
export default { textOnly, textAndImage, textStream };
