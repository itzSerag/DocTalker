export function googleCallbackUrl(): string {
    const base = (process.env.BASE_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
    const configured = process.env.GOOGLE_CALLBACK_URL?.trim();
    // dotenv does not interpolate ${BASE_URL}. Resolve only this known setting.
    return configured ? configured.replace(/\$\{BASE_URL\}/g, base) : `${base}/api/user/auth/google/callback`;
}
export function googleConfigured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}
