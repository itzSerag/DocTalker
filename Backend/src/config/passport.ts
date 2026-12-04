import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import User from '../models/User';
import { googleCallbackUrl, googleConfigured } from './oauth';

if (googleConfigured()) {
    passport.use(
        new GoogleStrategy(
            {
                clientID: process.env.GOOGLE_CLIENT_ID!.trim(),
                clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
                callbackURL: googleCallbackUrl(),
                state: true,
            },
            async (_accessToken, _refreshToken, profile, done) => {
                try {
                    let user = await User.findOne({ googleId: profile.id });

                    if (!user) {
                        const email = profile.emails?.[0]?.value?.trim().toLowerCase();
                        if (!email) {
                            return done(new Error('No email found in Google profile'), undefined);
                        }

                        // Check if user exists with this email
                        user = await User.findOne({ email });
                        if (user) {
                            user.googleId = profile.id;
                            user.isVerified = true;
                            await user.save();
                        } else {
                            user = new User({
                                googleId: profile.id,
                                firstName: profile.displayName || profile.name?.givenName || 'User',
                                lastName: profile.name?.familyName || null,
                                email,
                                isVerified: true,
                            });
                            await user.save();
                        }
                    }

                    return done(null, user);
                } catch (error: any) {
                    return done(error, undefined);
                }
            }
        )
    );
} else {
    console.warn('Google OAuth credentials not provided. Google auth is disabled.');
}

passport.serializeUser((user: any, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id: string, done) => {
    try {
        const user = await User.findById(id);
        done(null, user);
    } catch (error) {
        done(error, null);
    }
});

export default passport;
