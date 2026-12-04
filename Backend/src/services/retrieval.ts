import type { IDocumentRecord } from '../models/Document';
import { getEmbeddings } from './embeddings';
import { cosineSimilarity } from '../utils/cosineSimilarity';
import { EMBEDDING_MODEL } from '../config/ai';
import AppError from '../utils/appError';
import logger from '../utils/logger';

// Legacy documents may contain OpenAI vectors. Never compare embeddings from different models.
// Their saved text remains searchable without charging another indexing request.
export async function retrieveSources(document: IDocumentRecord, query: string) {
    const chunks = document.Files.flatMap((file) =>
        file.Chunks.map((chunk) => ({ ...chunk, fileName: chunk.fileName || file.FileName }))
    );
    const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])];
    let vector: number[] | null = null;
    if (document.embeddingModel === EMBEDDING_MODEL) {
        try {
            vector = (await getEmbeddings(query)) as number[];
        } catch (error) {
            // Saved source text remains usable when the embedding service is busy.
            if (!(error instanceof AppError) || ![429, 503, 504].includes(error.statusCode)) throw error;
            logger.info(
                { event: 'retrieval_text_fallback', statusCode: error.statusCode },
                'Using saved source text while embeddings are unavailable'
            );
        }
    }
    const ranked = chunks
        .filter((chunk) => chunk.rawText?.trim())
        .map((chunk, index) => {
            const text = chunk.rawText.toLowerCase();
            const lexical = terms.length ? terms.filter((term) => text.includes(term)).length / terms.length : 0;
            const semantic =
                vector && chunk.embeddings?.length === vector.length ? cosineSimilarity(vector, chunk.embeddings) : 0;
            return { chunk, score: Math.max(lexical, semantic), index };
        })
        .sort((a, b) => b.score - a.score || a.index - b.index);
    const matches = ranked.filter((item) => item.score > 0.15);
    // Broad questions such as “summarize this” need representative context rather than a false no-match.
    const selection = matches.length
        ? matches.slice(0, 6)
        : ranked.filter((_, i) => i % Math.max(1, Math.floor(ranked.length / 6)) === 0).slice(0, 6);
    return selection.map(({ chunk }) => ({
        rawText: chunk.rawText,
        pageNumber: chunk.pageNumber,
        fileName: chunk.fileName,
    }));
}
