import { Schema, model } from 'mongoose';

// Short-lived, one-use handoff. The JWT never appears in a redirect URL.
export default model(
    'OAuthTicket',
    new Schema({
        codeHash: { type: String, required: true, unique: true },
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        expiresAt: { type: Date, required: true, expires: 0 },
    })
);
