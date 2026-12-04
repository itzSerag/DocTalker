import AppError from '../utils/appError';
import logger from '../utils/logger';

export const PAYMENTS_UNAVAILABLE_MESSAGE =
    'Payments aren’t available right now. You can continue using the free plan.';
export function paymentsConfigured(): boolean {
    const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
    return /^sk_(?:test|live)_[A-Za-z0-9]{24,}$/.test(key) && !/placeholder|example|your|changeme/i.test(key);
}
export function paymentsUnavailable() {
    return Object.assign(new AppError(PAYMENTS_UNAVAILABLE_MESSAGE, 503), { code: 'PAYMENTS_UNAVAILABLE' });
}
export async function stripeRequest<T>(operation: () => Promise<T>): Promise<T> {
    try {
        return await operation();
    } catch (error) {
        const failure = error as { type?: unknown; statusCode?: unknown };
        // Stripe's raw message can contain key fragments; log only safe categories.
        logger.error(
            {
                event: 'payment_provider_failure',
                provider: 'stripe',
                type: typeof failure?.type === 'string' && /^[A-Za-z]+$/.test(failure.type) ? failure.type : 'unknown',
                upstreamStatus: typeof failure?.statusCode === 'number' ? failure.statusCode : undefined,
            },
            'Payment service request failed'
        );
        throw paymentsUnavailable();
    }
}
