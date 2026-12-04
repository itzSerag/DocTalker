import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import AppError from '../utils/appError';
import logger from '../utils/logger';
import { paymentsUnavailable } from '../config/payments';

const handleCastErrorDB = (err: any): AppError => {
    return new AppError(`Invalid ${err.path}: ${err.value}.`, 400);
};

const handleDuplicateFieldsDB = (err: any): AppError => {
    const keys = Object.keys(err.keyValue || {});
    const field = keys.length > 0 ? keys[0] : 'field';
    return new AppError(`${field} already exists. Please use another value.`, 400);
};

const handleValidationErrorDB = (err: any): AppError => {
    const errors = Object.values(err.errors || {}).map((el: any) => el.message);
    return new AppError(`Invalid input data: ${errors.join('. ')}`, 400);
};

const handleJWTError = (): AppError => new AppError('Invalid token. Please log in again.', 401);

const handleJWTExpiredError = (): AppError => new AppError('Your token has expired. Please log in again.', 401);

export const globalErrorHandler: ErrorRequestHandler = (
    err: any,
    req: Request,
    res: Response,
    _next: NextFunction
): void => {
    if (res.headersSent) return _next(err);
    let error = { ...err };
    error.message = err.message || 'Something went wrong';
    error.statusCode = err.statusCode || 500;
    error.status = err.status || 'error';

    // Handle DB & JWT specific errors first so statusCode and message are accurate
    if (err.name === 'CastError') error = handleCastErrorDB(err);
    if (err.code === 11000) error = handleDuplicateFieldsDB(err);
    if (err.name === 'ValidationError') error = handleValidationErrorDB(err);
    if (err.name === 'JsonWebTokenError') error = handleJWTError();
    if (err.name === 'TokenExpiredError') error = handleJWTExpiredError();
    if (err.type === 'entity.parse.failed') error = new AppError('Request body must contain valid JSON.', 400);
    if (err.type === 'entity.too.large') error = new AppError('Request body is too large.', 413);
    if (err.name === 'MulterError') {
        error = new AppError(
            err.code === 'LIMIT_FILE_SIZE'
                ? 'Each file must be 50 MB or smaller.'
                : 'Too many files or invalid upload fields.',
            400
        );
    }
    if (typeof err.type === 'string' && err.type.startsWith('Stripe')) error = paymentsUnavailable();

    // Clean logging: Only dump stack trace for genuine 500 server bugs, NOT normal 4xx user errors
    if (error.statusCode >= 500 && !error.isOperational) {
        logger.error(
            {
                err,
                method: req.method,
                url: req.originalUrl,
                statusCode: error.statusCode,
            },
            `[500 Server Error] ${req.method} ${req.originalUrl}: ${error.message}`
        );
    } else {
        logger.warn(
            {
                method: req.method,
                url: req.originalUrl,
                statusCode: error.statusCode,
            },
            `[${error.statusCode}] ${req.method} ${req.originalUrl} - ${error.message}`
        );
    }

    if (error.retryAfterSeconds) res.setHeader('Retry-After', String(error.retryAfterSeconds));
    res.status(error.statusCode).json({
        status: error.status,
        statusCode: error.statusCode,
        ...(typeof error.code === 'string' && (error.code.startsWith('AI_') || error.code === 'PAYMENTS_UNAVAILABLE')
            ? { code: error.code }
            : {}),
        ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        message:
            error.statusCode >= 500 && !error.isOperational && process.env.NODE_ENV === 'production'
                ? 'Something went wrong. Please try again later.'
                : error.message,
        ...(process.env.NODE_ENV === 'development' && error.statusCode >= 500 && !error.isOperational
            ? { stack: err.stack }
            : {}),
    });
};

export default globalErrorHandler;
