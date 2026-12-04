import { GoogleGenerativeAI } from '@google/generative-ai';
import { EMBEDDING_MODEL, providerError } from '../config/ai';
import AppError from '../utils/appError';
import { googleRequest } from './googleRequest';

export const getEmbeddings = async (content: string | string[]): Promise<number[] | number[][]> => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new AppError('The AI service is not configured. Please contact support.', 503);
    const texts = (typeof content === 'string' ? [content] : content).map((text) => text.trim());
    if (!texts.length || texts.some((text) => !text)) throw new AppError('Cannot index empty text.', 422);
    try {
        const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: EMBEDDING_MODEL });
        const response = await googleRequest(
            (signal) =>
                model.batchEmbedContents(
                    {
                        requests: texts.map((text) => ({ content: { role: 'user', parts: [{ text }] } })),
                    },
                    { signal }
                ),
            { operation: 'embedding', model: EMBEDDING_MODEL }
        );
        const vectors = response.embeddings.map((item) => item.values);
        if (
            vectors.length !== texts.length ||
            vectors.some((vector) => !vector.length || !vector.every(Number.isFinite))
        )
            throw new Error('Invalid embeddings');
        return typeof content === 'string' ? vectors[0] : vectors;
    } catch (error) {
        throw providerError(error);
    }
};
export default { getEmbeddings };
