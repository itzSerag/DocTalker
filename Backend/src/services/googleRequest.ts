import { setTimeout as delay } from 'node:timers/promises';
import { providerError, upstreamStatus, type ProviderContext } from '../config/ai';
import logger from '../utils/logger';

interface Options {
    timeoutMs?: number;
    retryDelayMs?: number;
}

// Retry only transient server failures, once. Daily 429 limits and configuration errors
// need attention, not more requests. Never retry a stream after text has been delivered.
export async function googleRequest<T>(
    request: (signal: AbortSignal) => Promise<T>,
    context: ProviderContext,
    options: Options = {}
): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);
        timer.unref();
        try {
            return await request(controller.signal);
        } catch (error) {
            if (
                !controller.signal.aborted &&
                attempt === 0 &&
                [500, 502, 503, 504].includes(upstreamStatus(error) ?? 0)
            ) {
                logger.info(
                    { event: 'ai_provider_retry', ...context, upstreamStatus: upstreamStatus(error), attempt: 2 },
                    'Retrying a temporary Google AI failure'
                );
            } else {
                throw providerError(
                    controller.signal.aborted ? new DOMException('Request deadline exceeded', 'TimeoutError') : error,
                    context
                );
            }
        } finally {
            clearTimeout(timer);
        }
        await delay(options.retryDelayMs ?? 750 + Math.floor(Math.random() * 250));
    }
}
