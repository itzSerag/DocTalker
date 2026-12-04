import { GoogleGenerativeAI, type Part } from '@google/generative-ai';
import { processImages } from '../utils/processImages';
import { resolveModel, providerError } from '../config/ai';
import AppError from '../utils/appError';
import { googleRequest } from './googleRequest';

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
        const model = getGeminiModel(type);
        const result = await googleRequest((signal) => model.generateContent(prompt, { signal }), {
            operation: 'generation',
            model: resolveModel(type),
        });
        return result.response.text();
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
        const model = getGeminiModel();
        const result = await googleRequest(
            (signal) => model.generateContent([prompt, ...parts] as (string | Part)[], { signal }),
            { operation: 'generation', model: resolveModel() }
        );
        return result.response.text();
    } catch (error) {
        throw providerError(error);
    }
};
export const textStream = async (prompt: string, type = 'gemini-text') => {
    try {
        const model = getGeminiModel(type);
        const result = await googleRequest((signal) => model.generateContentStream(prompt, { signal }), {
            operation: 'stream',
            model: resolveModel(type),
        });
        // The SDK tees the stream and starts this promise immediately. Handle its
        // rejection now, or a stream interruption can crash Node as an unhandled rejection.
        void result.response.catch(() => {});
        // Also classify failures raised during iteration, not just the initial HTTP request.
        return (async function* () {
            try {
                for await (const chunk of result.stream) yield chunk;
                await result.response;
            } catch (error) {
                throw providerError(error, { operation: 'stream', model: resolveModel(type) });
            }
        })();
    } catch (error) {
        throw providerError(error);
    }
};
export default { textOnly, textAndImage, textStream };
