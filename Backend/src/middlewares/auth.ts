import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import AppError from '../utils/appError';
import { SUBSCRIPTIONS } from './isAuthorized';

interface DecodedToken {
    _id: string;
    iat?: number;
    exp?: number;
}

export const auth = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
        let token: string | undefined;

        // Prefer an explicit bearer token so a stale cookie cannot shadow a fresh login.
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
            token = req.headers.authorization.split(' ')[1];
        } else if (req.cookies?.jwt) {
            token = req.cookies.jwt;
        }

        if (!token) {
            return next(new AppError('No authorization token provided. Please log in.', 401));
        }

        const secret = process.env.JWT_SECRET_KEY;
        if (!secret) return next(new AppError('Authentication is not configured.', 500));
        const decoded = jwt.verify(token, secret) as DecodedToken;

        if (!decoded?._id) {
            return next(new AppError('Invalid token payload. Please log in again.', 401));
        }

        const user = await User.findById(decoded._id);
        if (!user) {
            return next(new AppError('User belonging to this token no longer exists.', 401));
        }

        // Automatically check and reset daily limits if day changed
        await user.resetDailyCountersIfNeeded();
        if (
            user.subscription !== 'free' &&
            user.subscription_Expires_Date &&
            user.subscription_Expires_Date < new Date()
        ) {
            user.subscription = 'free';
            user.queryMax = 10;
            user.maxUploadRequest = 5;
            user.subscription_Expires_Date = null;
            await user.save({ validateBeforeSave: false });
        }
        const plan = SUBSCRIPTIONS[user.subscription] || SUBSCRIPTIONS.free;
        if (user.queryMax !== plan.queryMax || user.maxUploadRequest !== plan.maxUploadRequest) {
            user.queryMax = plan.queryMax;
            user.maxUploadRequest = plan.maxUploadRequest;
            await user.save({ validateBeforeSave: false });
        }

        req.user = user;
        return next();
    } catch (error: any) {
        if (error.name === 'JsonWebTokenError') {
            return next(new AppError('Invalid token. Please log in again.', 401));
        }
        if (error.name === 'TokenExpiredError') {
            return next(new AppError('Token has expired. Please log in again.', 401));
        }
        return next(error);
    }
};

export default auth;
