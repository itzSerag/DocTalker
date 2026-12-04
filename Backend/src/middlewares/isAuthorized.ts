import User from '../models/User';
import catchAsync from '../utils/catchAsync';
import { Request, Response, NextFunction } from 'express';
import AppError from '../utils/appError';
import { SubscriptionType } from '../models/User';

interface SubscriptionPlan {
    supportedFiles: string[];
    queryMax: number;
    maxUploadRequest: number;
}

export const SUBSCRIPTIONS: Record<SubscriptionType, SubscriptionPlan> = {
    free: {
        supportedFiles: ['pdf'],
        queryMax: 10,
        maxUploadRequest: 5,
    },
    Gold: {
        supportedFiles: ['pdf', 'docx', 'txt'],
        queryMax: 200,
        maxUploadRequest: 30,
    },
    Premium: {
        supportedFiles: ['all'],
        queryMax: 500,
        maxUploadRequest: 50,
    },
    admin: {
        supportedFiles: ['all'],
        queryMax: 10000,
        maxUploadRequest: 1000,
    },
};

export const checkSubscription = () => {
    return (req: Request, _res: Response, next: NextFunction): void => {
        if (!req.user) {
            return next(new AppError('User not authenticated', 401));
        }

        const { subscription } = req.user;

        // Check if subscription expired
        if (req.user.subscription_Expires_Date && new Date(req.user.subscription_Expires_Date) < new Date()) {
            req.user.subscription = 'free';
            req.user.save().catch((err) => console.error('Failed to downgrade expired user:', err));
        }

        if (!subscription || !SUBSCRIPTIONS[req.user.subscription]) {
            return next(new AppError('Invalid or missing subscription tier', 400));
        }

        const currentSub = req.user.subscription;
        if (currentSub === 'Premium' || currentSub === 'admin') {
            return next();
        }

        return next(new AppError('You need a Premium subscription to access this feature', 403));
    };
};

export const checkUploadRequest = (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
        return next(new AppError('User not authenticated', 401));
    }

    const subscription = req.user.subscription || 'free';
    const plan = SUBSCRIPTIONS[subscription] || SUBSCRIPTIONS.free;

    const requestedUploads = Array.isArray(req.files) ? req.files.length : 1;
    if (req.user.uploadRequest + requestedUploads <= plan.maxUploadRequest) {
        return next();
    }

    return next(
        new AppError(
            `This upload exceeds your remaining daily upload allowance (${Math.max(0, plan.maxUploadRequest - req.user.uploadRequest)} of ${plan.maxUploadRequest} files remaining).`,
            403
        )
    );
};

export const checkQueryRequest = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError('Please sign in to ask a question.', 401));
    const plan = SUBSCRIPTIONS[req.user.subscription] || SUBSCRIPTIONS.free;
    const reserved = await User.findOneAndUpdate(
        { _id: req.user._id, queryRequest: { $lt: plan.queryMax } },
        { $inc: { queryRequest: 1 }, $set: { queryMax: plan.queryMax } },
        { new: true }
    );
    if (!reserved)
        return next(
            new AppError(
                `You have used your ${plan.queryMax} daily questions. Come back tomorrow or choose a larger plan.`,
                403
            )
        );
    let settled = false;
    const settle = () => {
        if (settled) return;
        settled = true;
        if (!res.locals.querySucceeded) {
            void User.updateOne(
                { _id: req.user!._id, lastResetDate: reserved.lastResetDate, queryRequest: { $gt: 0 } },
                { $inc: { queryRequest: -1 } }
            ).catch(() => {});
        }
    };
    res.once('finish', settle);
    res.once('close', settle);
    next();
});

export const checkFileType = (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
        return next(new AppError('User not authenticated', 401));
    }

    let files: Express.Multer.File[] = [];

    if (req.file) {
        files.push(req.file);
    } else if (req.files) {
        if (Array.isArray(req.files)) {
            files = req.files;
        } else {
            // Multiple fields
            Object.values(req.files).forEach((fieldFiles) => {
                files.push(...fieldFiles);
            });
        }
    }

    if (files.length === 0) {
        return next(new AppError('No files found in upload request', 400));
    }

    const subscription = req.user.subscription || 'free';
    const plan = SUBSCRIPTIONS[subscription] || SUBSCRIPTIONS.free;
    const supported = plan.supportedFiles;

    for (const file of files) {
        const ext = file.originalname.split('.').pop()?.toLowerCase() || '';
        if (supported.includes('all') || supported.includes(ext)) {
            continue;
        } else {
            return next(
                new AppError(
                    `File type ".${ext}" is not supported on your "${subscription}" plan. Supported formats: ${supported.join(', ')}`,
                    400
                )
            );
        }
    }

    return next();
};

export default {
    checkSubscription,
    checkUploadRequest,
    checkQueryRequest,
    checkFileType,
};
