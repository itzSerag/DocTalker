import { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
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
    for (const patch of [
        { payment_status: 'unpaid' },
        { status: 'open' },
        { currency: 'eur' },
        { amount_total: 1 },
        { client_reference_id: 'someone-else' },
        { metadata: { subscription_name: 'Premium', userId: user._id } },
    ]) {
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
