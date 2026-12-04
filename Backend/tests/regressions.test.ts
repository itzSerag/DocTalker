import { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { once, EventEmitter } from 'node:events';
import type { Request, RequestHandler, Response } from 'express';
import type Stripe from 'stripe';
import { App } from '../src/app';
import Chat from '../src/models/Chat';
import type { IPayment } from '../src/models/Payment';
import { createChat, starMessage } from '../src/controllers/chatController';
import { feedbackController } from '../src/controllers/feedbackController';
import { handler, streamHandler } from '../src/controllers/queryController';
import { paymentsCheck } from '../src/middlewares/paymentsCheck';
import { cosineSimilarity } from '../src/utils/cosineSimilarity';
import { splitTextIntoChunks, extractPdfChunks } from '../src/utils/extractDataFromDocs';
import { validateCheckout } from '../src/utils/validateCheckout';
import { publicUrl, isPublicAddress } from '../src/utils/publicUrl';
import { readEvents } from '../../Frontend/src/utils/eventStream';
import { renderMarkdown } from '../../Frontend/src/utils/renderMarkdown';
import User from '../src/models/User';
import { SUBSCRIPTIONS, checkQueryRequest } from '../src/middlewares/isAuthorized';
import { resolveModel, providerError } from '../src/config/ai';
import { googleCallbackUrl } from '../src/config/oauth';
import { retrieveSources } from '../src/services/retrieval';
import { getEmbeddings } from '../src/services/embeddings';
import { GoogleGenerativeAI } from '@google/generative-ai';
import type { IDocumentRecord } from '../src/models/Document';
import OAuthTicket from '../src/models/OAuthTicket';
import { exchangeGoogleCode } from '../src/controllers/authController';

const user = { _id: '507f1f77bcf86cd799439011', chats: [], subscription: 'free' };
type InvokeResult = { statusCode?: number };
const invoke = (handler: RequestHandler, body: unknown) =>
    new Promise<InvokeResult>((resolve, reject) => {
        const res = { status: () => res, json: (data: unknown) => resolve(data as InvokeResult) };
        try {
            handler(
                { body, user, params: { id: 'unknown' } } as unknown as Request,
                res as unknown as Response,
                (error) => resolve(error as InvokeResult)
            );
        } catch (error) {
            reject(error);
        }
    });

test('chat creation cannot link another user’s document', async () => {
    const stub = mock.method(Chat, 'exists', async () => null);
    try {
        assert.equal((await invoke(createChat, { documentId: '507f1f77bcf86cd799439012' })).statusCode, 404);
    } finally {
        stub.mock.restore();
    }
});

test('star and feedback reject access to unowned chats before database access', async () => {
    for (const handler of [starMessage, feedbackController]) {
        const error = await invoke(handler, { chatId: 'other', messageId: 'message', feedbackMessage: 'Test' });
        assert.equal(error.statusCode, 404);
    }
});

test('invalid chat name is a validation error', async () => {
    assert.equal((await invoke(createChat, { chatName: { bad: true } })).statusCode, 400);
});

test('free accounts have exactly ten questions and unsupported models cannot reach a provider', async () => {
    assert.equal(SUBSCRIPTIONS.free.queryMax, 10);
    assert.equal(new User({ firstName: 'Reader', email: 'reader@example.test' }).queryMax, 10);
    assert.equal(resolveModel(), 'gemini-3.8-flash');
    assert.equal(resolveModel('gemini-hydrogen'), 'gemini-4-hydrogen');
    for (const modelType of ['openai', 'gpt-4o', 'gemini-4-carbon', '__proto__']) {
        assert.throws(() => resolveModel(modelType));
        assert.equal((await invoke(handler, { query: 'A valid question', chatId: 'chat', modelType })).statusCode, 400);
    }
    assert.equal(providerError({ status: 429 }).statusCode, 429);
});

test('quota reservation enforces ten atomically and refunds failed answers', async () => {
    let count = 9;
    const date = new Date();
    let refunds = 0;
    const reserve = mock.method(User, 'findOneAndUpdate', async (filter: { queryRequest: { $lt: number } }) => {
        assert.equal(filter.queryRequest.$lt, 10);
        if (count >= 10) return null;
        count++;
        return { lastResetDate: date };
    });
    const refund = mock.method(User, 'updateOne', async () => {
        count--;
        refunds++;
        return {};
    });
    const request = { user } as unknown as Request;
    const response = Object.assign(new EventEmitter(), { locals: {} }) as unknown as Response;
    try {
        await new Promise<void>((resolve) =>
            checkQueryRequest(request, response, (error) => {
                assert.equal(error, undefined);
                resolve();
            })
        );
        assert.equal(count, 10);
        const denied = await invoke(checkQueryRequest, {});
        assert.equal(denied.statusCode, 403);
        response.emit('finish');
        response.emit('close');
        await new Promise((resolve) => setImmediate(resolve));
        assert.equal(refunds, 1);
        assert.equal(count, 9);
    } finally {
        reserve.mock.restore();
        refund.mock.restore();
    }
});

test('successful answers keep their quota reservation', async () => {
    const reserve = mock.method(User, 'findOneAndUpdate', async () => ({ lastResetDate: new Date() }));
    const refund = mock.method(User, 'updateOne', async () => {
        throw new Error('Success must not refund');
    });
    const response = Object.assign(new EventEmitter(), { locals: { querySucceeded: true } }) as unknown as Response;
    try {
        await new Promise<void>((resolve) =>
            checkQueryRequest({ user } as unknown as Request, response, () => resolve())
        );
        response.emit('finish');
        response.emit('close');
        assert.equal(refund.mock.callCount(), 0);
    } finally {
        reserve.mock.restore();
        refund.mock.restore();
    }
});

test('Google callback resolves the literal environment placeholder', () => {
    const base = process.env.BASE_URL,
        callback = process.env.GOOGLE_CALLBACK_URL;
    try {
        process.env.BASE_URL = 'https://api.example.test';
        process.env.GOOGLE_CALLBACK_URL = '${BASE_URL}/api/user/auth/google/callback';
        assert.equal(googleCallbackUrl(), 'https://api.example.test/api/user/auth/google/callback');
        delete process.env.GOOGLE_CALLBACK_URL;
        assert.equal(googleCallbackUrl(), 'https://api.example.test/api/user/auth/google/callback');
    } finally {
        if (base === undefined) delete process.env.BASE_URL;
        else process.env.BASE_URL = base;
        if (callback === undefined) delete process.env.GOOGLE_CALLBACK_URL;
        else process.env.GOOGLE_CALLBACK_URL = callback;
    }
});

test('Google handoff codes are hashed, checked for expiry, and usable once', async () => {
    let consumed = false;
    const secret = process.env.JWT_SECRET_KEY;
    process.env.JWT_SECRET_KEY = 'local-test-signing-secret';
    const tickets = mock.method(
        OAuthTicket,
        'findOneAndDelete',
        async (filter: { codeHash: string; expiresAt: { $gt: Date } }) => {
            assert.notEqual(filter.codeHash, 'a'.repeat(64));
            assert.ok(filter.expiresAt.$gt instanceof Date);
            if (consumed) return null;
            consumed = true;
            return { userId: user._id };
        }
    );
    const users = mock.method(
        User,
        'findById',
        () => ({ select: async () => ({ ...user, isVerified: true }) }) as never
    );
    const exchange = () =>
        new Promise<{ token?: string; statusCode?: number }>((resolve) => {
            const response = { cookie: () => {}, setHeader: () => {}, json: resolve };
            exchangeGoogleCode(
                { body: { code: 'a'.repeat(64) } } as Request,
                response as unknown as Response,
                (error) => resolve(error as { statusCode?: number })
            );
        });
    try {
        assert.ok((await exchange()).token);
        assert.equal((await exchange()).statusCode, 401);
    } finally {
        tickets.mock.restore();
        users.mock.restore();
        if (secret === undefined) delete process.env.JWT_SECRET_KEY;
        else process.env.JWT_SECRET_KEY = secret;
    }
});

test('indexing uses Google embeddings even when an OpenAI key exists', async () => {
    const key = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'synthetic-test-key';
    const google = mock.method(GoogleGenerativeAI.prototype, 'getGenerativeModel', (options: { model: string }) => {
        assert.equal(options.model, 'gemini-embedding-001');
        return {
            batchEmbedContents: async (request: { requests: unknown[] }) => ({
                embeddings: request.requests.map(() => ({ values: [0.1, 0.2, 0.3] })),
            }),
        } as never;
    });
    try {
        assert.deepEqual(await getEmbeddings(['First passage', 'Second passage']), [
            [0.1, 0.2, 0.3],
            [0.1, 0.2, 0.3],
        ]);
    } finally {
        google.mock.restore();
        if (key === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = key;
    }
});

test('legacy OpenAI document text remains searchable without a provider request', async () => {
    const document = {
        Files: [
            {
                FileName: 'notes.pdf',
                Chunks: [
                    { rawText: 'Operating costs increased by 12%.', pageNumber: 2, embeddings: [1, 0] },
                    { rawText: 'Public spaces need shade and seating.', pageNumber: 4, embeddings: [0, 1] },
                ],
            },
        ],
    } as IDocumentRecord;
    const sources = await retrieveSources(document, 'What are the operating costs?');
    assert.equal(sources[0].pageNumber, 2);
    assert.equal(sources[0].fileName, 'notes.pdf');
});

test('query endpoints reject blank and non-string questions', async () => {
    for (const endpoint of [handler, streamHandler]) {
        for (const query of ['   ', {}, 'a'.repeat(10001)]) {
            assert.equal((await invoke(endpoint, { query, chatId: 'chat' })).statusCode, 400);
        }
    }
});

test('checkout ignores client prices and rejects inherited product names', async () => {
    const request = { body: { name: 'Gold', price: 1 }, user } as unknown as Request;
    paymentsCheck(request, {} as Response, () => {});
    assert.equal(request.price, 29);
    for (const name of ['toString', '__proto__', 'Unknown']) {
        assert.equal((await invoke(paymentsCheck, { name })).statusCode, 400);
    }
});

test('checkout requires a completed payment with matching owner, plan, currency, and amount', () => {
    const payment = { user: user._id, product: 'Gold', amount: 29 } as unknown as IPayment;
    const session = {
        payment_status: 'paid',
        status: 'complete',
        metadata: { subscription_name: 'Gold', userId: user._id },
        client_reference_id: user._id,
        currency: 'usd',
        amount_total: 2900,
    } as unknown as Stripe.Checkout.Session;
    assert.equal(validateCheckout(session, payment), 'Gold');
    const invalidChanges: Partial<Stripe.Checkout.Session>[] = [
        { payment_status: 'unpaid' },
        { status: 'open' },
        { currency: 'eur' },
        { amount_total: 1 },
        { client_reference_id: 'someone-else' },
        { metadata: { subscription_name: 'Premium', userId: user._id } },
    ];
    for (const patch of invalidChanges) {
        assert.throws(() => validateCheckout({ ...session, ...patch }, payment));
    }
});

test('web sources reject private addresses, credentials, and non-HTTP protocols', () => {
    for (const address of [
        '127.0.0.1',
        '10.0.0.2',
        '169.254.169.254',
        '192.168.1.1',
        '::1',
        '::ffff:127.0.0.1',
        'fc00::1',
    ])
        assert.equal(isPublicAddress(address), false);
    assert.equal(isPublicAddress('8.8.8.8'), true);
    for (const url of [
        'file:///etc/passwd',
        'http://127.0.0.1',
        'https://[::1]',
        'https://user:pass@example.com',
        'http://example.com:8080',
    ])
        assert.throws(() => publicUrl(url));
    assert.equal(publicUrl('https://example.com/article').pathname, '/article');
});

test('PDF chunks retain the actual page number', async () => {
    // Use the real multi-page PDF distributed with our parser dependency.
    const fixture = path.join(path.dirname(require.resolve('pdf-parse/package.json')), 'test/data/01-valid.pdf');
    const chunks = await extractPdfChunks(readFileSync(fixture), 'sample.pdf');
    assert.ok(chunks.some((chunk) => chunk.pageNumber === 1));
    assert.ok(chunks.some((chunk) => chunk.pageNumber === 14));
    assert.ok(
        chunks.every((chunk) => chunk.pageNumber! >= 1 && chunk.pageNumber! <= 14 && chunk.fileName === 'sample.pdf')
    );
});

test('citations survive Mongoose serialization', () => {
    const chat = new Chat({
        documentId: '507f1f77bcf86cd799439012',
        messages: [
            {
                role: 'assistant',
                content: 'Answer',
                citations: [{ rawText: 'Evidence', pageNumber: 3, fileName: 'report.pdf' }],
            },
        ],
    });
    assert.equal(chat.toObject().messages[0].citations?.[0].pageNumber, 3);
});

test('invalid embedding dimensions and non-finite values cannot create false matches', () => {
    assert.equal(cosineSimilarity([1, 0], [1]), 0);
    assert.equal(cosineSimilarity([NaN], [1]), 0);
    assert.equal(cosineSimilarity([0, 0], [0, 0]), 0);
    assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
});

test('chunking rejects non-progressing overlaps and keeps trailing content', () => {
    assert.throws(() => splitTextIntoChunks('test', 10, 10));
    assert.deepEqual(splitTextIntoChunks('abcdefghijk', 5, 1), ['abcde', 'efghi', 'ijk']);
});

test('model HTML is escaped before markdown rendering', () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)"> **safe**');
    assert.ok(!html.includes('<img'));
    assert.ok(html.includes('&lt;img'));
    assert.ok(html.includes('<strong>safe</strong>'));
});

test('SSE parser handles every byte split, UTF-8, and CRLF', async () => {
    const bytes = new TextEncoder().encode(
        'event: metadata\r\ndata: {"topChunks":[]}\r\n\r\ndata: {"chunk":"مرحبا"}\r\n\r\nevent: end\r\ndata: [DONE]\r\n\r\n'
    );
    const stream = new ReadableStream({
        start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
        },
    });
    const events = [];
    for await (const event of readEvents(stream)) events.push(event);
    assert.equal(events.length, 3);
    assert.equal(JSON.parse(events[1].data).chunk, 'مرحبا');
    assert.equal(events[2].event, 'end');
});

test('API health, missing authentication, malformed JSON, and unknown routes', async () => {
    process.env.SESSION_SECRET = 'local-regression-test-only';
    const server = App().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;
    try {
        assert.equal((await fetch(`${base}/api/health`)).status, 200);
        assert.equal((await fetch(`${base}/api/chat`)).status, 401);
        const malformed = await fetch(`${base}/api/user/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{bad',
        });
        assert.equal(malformed.status, 400);
        assert.match((await malformed.json()).message, /valid JSON/);
        assert.equal((await fetch(`${base}/api/missing`)).status, 404);
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});
