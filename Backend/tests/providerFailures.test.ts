import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { googleRequest } from '../src/services/googleRequest';
import { providerError } from '../src/config/ai';
import { textStream } from '../src/services/gemini';
import { paymentsConfigured, stripeRequest, PAYMENTS_UNAVAILABLE_MESSAGE } from '../src/config/payments';
import { createCheckoutSession } from '../src/controllers/paymentController';
import { globalErrorHandler } from '../src/controllers/errorController';
import { responseError } from '../../Frontend/src/api/requestError';
import logger from '../src/utils/logger';
import AppError from '../src/utils/appError';

const context = { operation: 'stream' as const, model: 'gemini-3.8-flash' };
const failure = (status: number) => Object.assign(new Error('PROVIDER_PRIVATE_DIAGNOSTIC'), { status });

test('temporary Google overload is retried once, then succeeds', async () => {
    let attempts = 0;
    const value = await googleRequest(
        async () => {
            if (++attempts === 1) throw failure(503);
            return 'answer';
        },
        context,
        { retryDelayMs: 0 }
    );
    assert.equal(value, 'answer');
    assert.equal(attempts, 2);
});

test('persistent Google overload remains 503 instead of being mislabeled 502', async () => {
    let attempts = 0;
    await assert.rejects(
        googleRequest(
            async () => {
                attempts++;
                throw failure(503);
            },
            context,
            { retryDelayMs: 0 }
        ),
        (error: unknown) => {
            assert.ok(error instanceof AppError);
            assert.equal(error.statusCode, 503);
            assert.match(error.message, /high demand/);
            assert.ok(!error.message.includes('PROVIDER_PRIVATE_DIAGNOSTIC'));
            return true;
        }
    );
    assert.equal(attempts, 2);
});

test('quota and configuration failures are not retried or sent to another provider', async () => {
    for (const status of [400, 401, 403, 404, 429]) {
        let attempts = 0;
        await assert.rejects(
            googleRequest(
                async () => {
                    attempts++;
                    throw failure(status);
                },
                context,
                { retryDelayMs: 0 }
            )
        );
        assert.equal(attempts, 1);
    }
    assert.equal(providerError(failure(429)).statusCode, 429);
    assert.equal(providerError(failure(404)).statusCode, 503);
});

test('Google request deadlines abort the request and return a timeout category', async () => {
    const keepAlive = setInterval(() => {}, 1000);
    try {
        await assert.rejects(
            googleRequest(
                (signal) =>
                    new Promise((_resolve, reject) => {
                        signal.addEventListener('abort', () => reject(new Error('aborted')));
                    }),
                context,
                { timeoutMs: 5 }
            ),
            (error: unknown) => {
                assert.ok(error instanceof AppError);
                assert.equal(error.statusCode, 504);
                return true;
            }
        );
    } finally {
        clearInterval(keepAlive);
    }
});

test('an interrupted SDK stream is handled without replay or an unhandled aggregate rejection', async () => {
    const original = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'synthetic-test-key';
    let requests = 0;
    const model = mock.method(
        GoogleGenerativeAI.prototype,
        'getGenerativeModel',
        () =>
            ({
                generateContentStream: async () => {
                    requests++;
                    return {
                        stream: (async function* () {
                            yield { text: () => 'First part' };
                        })(),
                        response: Promise.reject(failure(503)),
                    };
                },
            }) as never
    );
    try {
        const stream = await textStream('Synthetic question');
        const chunks: string[] = [];
        await assert.rejects(async () => {
            for await (const chunk of stream) chunks.push(chunk.text());
        });
        assert.deepEqual(chunks, ['First part']);
        assert.equal(requests, 1);
    } finally {
        model.mock.restore();
        if (original === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = original;
    }
});

test('frontend distinguishes provider JSON failures from HTML gateway errors', async () => {
    const busy = await responseError(
        new globalThis.Response(JSON.stringify({ message: 'Gemini is busy.', code: 'AI_BUSY' }), { status: 503 })
    );
    assert.equal(busy.status, 503);
    assert.equal(busy.code, 'AI_BUSY');
    assert.equal(busy.message, 'Gemini is busy.');
    const gateway = await responseError(new globalThis.Response('<h1>Bad Gateway</h1>', { status: 502 }));
    assert.match(gateway.message, /API server is temporarily unavailable/);
    assert.ok(!gateway.message.includes('<h1>'));
});

test('placeholder payment keys disable checkout before Stripe receives any request', async () => {
    const previous = process.env.STRIPE_SECRET_KEY;
    try {
        for (const key of ['', 'your_stripe_secret_key', 'sk_test_placeholder', 'pk_test_' + 'a'.repeat(30)]) {
            process.env.STRIPE_SECRET_KEY = key;
            assert.equal(paymentsConfigured(), false);
            const error = await new Promise<AppError>((resolve) =>
                createCheckoutSession(
                    { user: { _id: 'synthetic-user' } } as unknown as Request,
                    {} as Response,
                    (error) => resolve(error as AppError)
                )
            );
            assert.equal(error.statusCode, 503);
            assert.equal(error.message, PAYMENTS_UNAVAILABLE_MESSAGE);
            assert.ok(!error.message.includes(key || 'PRIVATE_DIAGNOSTIC'));
        }
    } finally {
        if (previous === undefined) delete process.env.STRIPE_SECRET_KEY;
        else process.env.STRIPE_SECRET_KEY = previous;
    }
});

test('Stripe authentication failures never leak provider messages to API responses or logs', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const logs: unknown[] = [];
    const errorLog = mock.method(logger, 'error', (...args: unknown[]) => {
        logs.push(args);
    });
    const warnLog = mock.method(logger, 'warn', (...args: unknown[]) => {
        logs.push(args);
    });
    const providerFailure = {
        type: 'StripeAuthenticationError',
        statusCode: 401,
        message: 'Invalid API Key provided: PRIVATE_PROVIDER_VALUE',
        stack: 'PRIVATE_STACK_VALUE',
    };
    try {
        await assert.rejects(
            stripeRequest(async () => {
                throw providerFailure;
            }),
            { message: PAYMENTS_UNAVAILABLE_MESSAGE }
        );
        let body: unknown;
        let status: number | undefined;
        const res = {
            headersSent: false,
            setHeader: () => {},
            status: (value: number) => {
                status = value;
                return res;
            },
            json: (value: unknown) => {
                body = value;
            },
        };
        globalErrorHandler(
            providerFailure,
            { method: 'POST', originalUrl: '/api/payment/process-payment' } as Request,
            res as unknown as Response,
            () => {}
        );
        assert.equal(status, 503);
        assert.equal((body as { message: string }).message, PAYMENTS_UNAVAILABLE_MESSAGE);
        assert.ok(!JSON.stringify(body).includes('PRIVATE_'));
        assert.ok(!JSON.stringify(logs).includes('PRIVATE_'));
    } finally {
        errorLog.mock.restore();
        warnLog.mock.restore();
        if (previous === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = previous;
    }
});
