import { Types } from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import { getCompletion, getStream } from '../utils/getCompletion';
import { getEmbeddings } from '../services/embeddings';
import DocumentModel from '../models/Document';
import { cosineSimilarity } from '../utils/cosineSimilarity';
import Chat from '../models/Chat';
import User from '../models/User';
import AppError from '../utils/appError';
import catchAsync from '../utils/catchAsync';

export const handler = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { query, chatId, modelType = 'openai' } = req.body;
    const currUser = req.user;

    if (!currUser) {
        return next(new AppError('User not authenticated', 401));
    }

    if (typeof query !== 'string' || !query.trim() || query.length > 10000 || typeof chatId !== 'string' || !chatId) {
        return next(new AppError('Both "query" and "chatId" are required', 400));
    }

    if (modelType !== 'openai' && modelType !== 'gemini-text') {
        return next(new AppError('Invalid modelType. Supported: "openai", "gemini-text"', 400));
    }

    const chat = await Chat.findById(chatId);
    if (!chat || !currUser.chats.some((userChatId) => userChatId.toString() === String(chatId))) {
        return next(new AppError('Chat not found or access denied', 404));
    }

    // Retrieve document associated with the chat
    const document = await DocumentModel.findById(chat.documentId);
    if (!document) {
        return next(new AppError('Associated document not found', 404));
    }

    // Compute similarity
    if (!document.isProcessed)
        return next(new AppError('This source needs indexing before you can chat. Retry processing this source.', 409));
    const queryEmbeddings = (await getEmbeddings(query)) as number[];

    const similarityResults: {
        chunk: { rawText: string; pageNumber?: number | null; fileName?: string };
        similarity: number;
    }[] = [];

    for (const file of document.Files) {
        for (const chunk of file.Chunks) {
            if (chunk.embeddings && chunk.embeddings.length > 0) {
                const sim = cosineSimilarity(queryEmbeddings, chunk.embeddings);
                similarityResults.push({
                    chunk,
                    similarity: sim,
                });
            }
        }
    }

    // Sort descending
    similarityResults.sort((a, b) => b.similarity - a.similarity);

    const assistantId = new Types.ObjectId();

    // If no chunks or similarity is too low
    if (similarityResults.length === 0 || similarityResults[0].similarity < 0.3) {
        const fallbackResponse =
            'Sorry, I could not find relevant information in the uploaded document. Please ask another question or verify the document was processed.';

        await Chat.updateOne(
            { _id: chat._id },
            {
                $push: {
                    messages: {
                        $each: [
                            { role: 'user', content: query, model: modelType },
                            {
                                _id: assistantId,
                                role: 'assistant',
                                content: fallbackResponse,
                                model: modelType,
                                citations: [],
                            },
                        ],
                    },
                },
            }
        );

        await User.findByIdAndUpdate(currUser._id, { $inc: { queryRequest: 1 } });

        return res.status(200).json({
            status: 'success',
            data: { response: fallbackResponse, citations: [], model: modelType },
            response: fallbackResponse,
            topChunks: [],
            messageId: assistantId,
        });
    }

    const topSimilarityChunks = similarityResults.slice(0, 5).map((result) => ({
        rawText: result.chunk.rawText,
        pageNumber: result.chunk.pageNumber,
        fileName: result.chunk.fileName,
    }));

    const contextText = topSimilarityChunks.map((c) => c.rawText).join('\n---\n');

    const systemPrompt = `You are DocTalker Bot that answers questions based ONLY on the provided context. If the answer cannot be found in the context, politely state that you cannot find it in the document.

Context:
${contextText}

Question: ${query}`;

    let responseText: string;

    if (modelType === 'openai') {
        const recentMessages = chat.messages.slice(-5);
        const chatHistory = recentMessages.map((m) => ({
            role: m.role as 'system' | 'user' | 'assistant',
            content: m.content,
        }));
        chatHistory.push({ role: 'user', content: systemPrompt });

        responseText = await getCompletion(chatHistory, 'openai');
    } else {
        // gemini-text
        responseText = await getCompletion(systemPrompt, 'gemini-text');
    }

    // Save assistant response to chat
    if (!responseText.trim()) throw new AppError('The model returned an empty response. Please try again.', 502);
    await Chat.updateOne(
        { _id: chat._id },
        {
            $push: {
                messages: {
                    $each: [
                        { role: 'user', content: query, model: modelType },
                        {
                            _id: assistantId,
                            role: 'assistant',
                            content: responseText,
                            model: modelType,
                            citations: topSimilarityChunks,
                        },
                    ],
                },
            },
        }
    );

    // Increment query counter
    await User.findByIdAndUpdate(currUser._id, { $inc: { queryRequest: 1 } });

    return res.status(200).json({
        status: 'success',
        data: { response: responseText, citations: topSimilarityChunks, model: modelType },
        response: responseText,
        topChunks: topSimilarityChunks,
        messageId: assistantId,
    });
});

export const streamHandler = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const { query, chatId, modelType = 'openai' } = req.body;
    const currUser = req.user;

    if (!currUser) {
        return next(new AppError('User not authenticated', 401));
    }
    if (typeof query !== 'string' || !query.trim() || query.length > 10000 || typeof chatId !== 'string' || !chatId) {
        return next(new AppError('Both "query" and "chatId" are required', 400));
    }
    if (modelType !== 'openai' && modelType !== 'gemini-text') {
        return next(new AppError('Invalid modelType. Supported: "openai", "gemini-text"', 400));
    }

    const chat = await Chat.findById(chatId);
    if (!chat || !currUser.chats.some((userChatId) => userChatId.toString() === String(chatId))) {
        return next(new AppError('Chat not found or access denied', 404));
    }
    const document = await DocumentModel.findById(chat.documentId);
    if (!document) {
        return next(new AppError('Associated document not found', 404));
    }

    if (!document.isProcessed)
        return next(new AppError('This source needs indexing before you can chat. Retry processing this source.', 409));
    const queryEmbeddings = (await getEmbeddings(query)) as number[];
    const similarityResults = [];
    for (const file of document.Files) {
        for (const chunk of file.Chunks) {
            if (chunk.embeddings && chunk.embeddings.length > 0) {
                similarityResults.push({ chunk, similarity: cosineSimilarity(queryEmbeddings, chunk.embeddings) });
            }
        }
    }
    similarityResults.sort((a, b) => b.similarity - a.similarity);

    const topSimilarityChunks = similarityResults.slice(0, 5).map((result) => ({
        rawText: result.chunk.rawText,
        pageNumber: result.chunk.pageNumber,
        fileName: result.chunk.fileName,
    }));

    try {
        // Setup headers for SSE (Vercel compatible)
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
        });

        // Send the citations metadata first as a JSON event
        res.write(
            `event: metadata\ndata: ${JSON.stringify({ topChunks: similarityResults[0]?.similarity >= 0.3 ? topSimilarityChunks : [] })}\n\n`
        );

        if (similarityResults.length === 0 || similarityResults[0].similarity < 0.3) {
            const fallbackResponse = 'Sorry, I could not find relevant information in the uploaded document.';
            res.write(`data: ${JSON.stringify({ chunk: fallbackResponse })}\n\n`);
            await Chat.updateOne(
                { _id: chat._id },
                {
                    $push: {
                        messages: {
                            $each: [
                                { role: 'user', content: query, model: modelType },
                                { role: 'assistant', content: fallbackResponse, model: modelType, citations: [] },
                            ],
                        },
                    },
                }
            );
            await User.findByIdAndUpdate(currUser._id, { $inc: { queryRequest: 1 } });
            res.write(`event: end\ndata: [DONE]\n\n`);
            return res.end();
        }

        const contextText = topSimilarityChunks.map((c) => c.rawText).join('\n---\n');
        const systemPrompt = `You are DocTalker Bot that answers questions based ONLY on the provided context. If the answer cannot be found in the context, politely state that you cannot find it in the document.\n\nContext:\n${contextText}\n\nQuestion: ${query}`;

        let stream;
        if (modelType === 'openai') {
            const chatHistory = chat.messages.slice(-5).map((m) => ({ role: m.role, content: m.content }));
            chatHistory.push({ role: 'user', content: systemPrompt } as any);
            stream = await getStream(chatHistory, 'openai');
        } else {
            stream = await getStream(systemPrompt, 'gemini-text');
        }

        let fullResponse = '';
        for await (const chunk of stream) {
            const chunkText = modelType === 'openai' ? chunk.choices[0]?.delta?.content || '' : chunk.text();
            if (chunkText) {
                fullResponse += chunkText;
                res.write(`data: ${JSON.stringify({ chunk: chunkText })}\n\n`);
            }
        }

        if (!fullResponse.trim()) throw new Error('Empty model response');
        await Chat.updateOne(
            { _id: chat._id },
            {
                $push: {
                    messages: {
                        $each: [
                            { role: 'user', content: query, model: modelType },
                            {
                                role: 'assistant',
                                content: fullResponse,
                                model: modelType,
                                citations: topSimilarityChunks,
                            },
                        ],
                    },
                },
            }
        );
        await User.findByIdAndUpdate(currUser._id, { $inc: { queryRequest: 1 } });

        res.write(`event: end\ndata: [DONE]\n\n`);
        res.end();
    } catch (error) {
        if (!res.headersSent) return next(error);
        if (!res.destroyed) {
            res.write(
                `event: error\ndata: ${JSON.stringify({ message: 'The response could not be generated. Please try again.' })}\n\n`
            );
            res.end();
        }
    }
});

export default { handler, streamHandler };
