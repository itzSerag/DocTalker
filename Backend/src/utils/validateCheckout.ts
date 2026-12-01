import type Stripe from 'stripe';
import type { IPayment } from '../models/Payment';
import AppError from './appError';

export function validateCheckout(session: Stripe.Checkout.Session, payment: IPayment): 'Gold' | 'Premium' {
    if (session.payment_status !== 'paid' || session.status !== 'complete') {
        throw new AppError('Payment has not been completed.', 400);
    }
    const subscription = session.metadata?.subscription_name;
    if (
        (subscription !== 'Gold' && subscription !== 'Premium') ||
        subscription !== payment.product ||
        session.client_reference_id !== payment.user.toString() ||
        session.metadata?.userId !== payment.user.toString() ||
        session.currency !== 'usd' ||
        session.amount_total !== Math.round(payment.amount * 100)
    )
        throw new AppError('Payment details do not match this purchase.', 400);
    return subscription;
}
