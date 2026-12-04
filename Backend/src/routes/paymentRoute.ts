import { Router } from 'express';
import { createCheckoutSession, paymentSuccess, paymentCancel } from '../controllers/paymentController';
import { auth } from '../middlewares/auth';
import { validateStripeID } from '../middlewares/idChecks/validateStripeID';
import { paymentsCheck } from '../middlewares/paymentsCheck';
import { isUserValid } from '../middlewares/userChecks/isValid';
import { paymentsConfigured } from '../config/payments';

const router = Router();
router.get('/availability', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ available: paymentsConfigured() });
});

// Initiate checkout
router.post('/process-payment', auth, isUserValid, paymentsCheck, createCheckoutSession);

// Payment callbacks
router.get('/success', validateStripeID, paymentSuccess);
router.get('/cancel', validateStripeID, paymentCancel);

export default router;
