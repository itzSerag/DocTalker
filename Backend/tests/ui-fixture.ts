// Local-only UI test data. No database, credentials, emails, or provider requests.
// Run with: npm --prefix Backend exec -- tsx tests/ui-fixture.ts
import express from 'express';
import cors from 'cors';
const app = express();
app.use(cors({ origin: ['http://localhost:5175', 'http://127.0.0.1:5175'], credentials: true }));
app.use(express.json());
const user = {
    _id: '507f1f77bcf86cd799439011',
    firstName: 'Reader',
    email: 'reader@example.test',
    isVerified: true,
    subscription: 'free',
    queryMax: 10,
    queryRequest: 2,
    maxUploadRequest: 5,
    uploadRequest: 1,
};
let signedIn = false;
const names = [
    'Research notes.txt',
    'https://example.test/a-very-long-web-article-address-that-must-never-resize-the-chat-pane',
    'Lecture transcript.txt',
    'Handwritten notes.png',
];
const source = (index: number) => ({
    FileName: names[index],
    Files: [
        {
            FileName: names[index],
            Chunks: [
                {
                    rawText:
                        'Good public spaces invite people to stay, meet, and take part in everyday life. Shade, places to sit, and safe access help everyone feel welcome. '.repeat(
                            7
                        ),
                    pageNumber: 1,
                    fileName: names[index],
                },
            ],
        },
    ],
});
app.get('/api/user/auth/providers', (_req, res) => res.json({ google: true }));
app.get('/api/payment/availability', (_req, res) => res.json({ available: false }));
app.get('/api/user/me', (_req, res) =>
    signedIn ? res.json({ status: 'success', user }) : res.status(401).json({ message: 'Please sign in.' })
);
app.post('/api/user/login', (req, res) => {
    if (req.body.email !== 'reader@example.test' || req.body.password !== 'test-password')
        return res.status(401).json({ message: 'Incorrect email or password.' });
    signedIn = true;
    res.json({ status: 'success', token: 'synthetic-ui-test-token' });
});
app.get('/api/user/logout', (_req, res) => {
    signedIn = false;
    res.json({ status: 'success' });
});
app.post('/api/user/signup', (_req, res) =>
    res.status(409).json({ message: 'An account with this email already exists.' })
);
app.post('/api/user/forgetPassword', (_req, res) => res.json({ status: 'success' }));
app.post('/api/user/setNewPassword', (_req, res) =>
    res.status(400).json({ message: 'This code has expired. Please request a new one.' })
);
app.get('/api/chat', (_req, res) =>
    res.json({ allChats: names.map((chatName, i) => ({ id: `chat-${i}`, chatName })) })
);
app.get('/api/chat/:id', (req, res) => {
    const index = Number(req.params.id.split('-')[1]);
    res.json({
        theChat: {
            _id: req.params.id,
            chatName: names[index],
            documentId: source(index),
            messages: [
                { role: 'user', content: 'What makes a good public space?' },
                {
                    role: 'assistant',
                    model: 'gemini-text',
                    content:
                        'A good public space gives people a reason to stay. The notes highlight **shade**, places to sit, and safe access.',
                    citations: [
                        {
                            fileName: names[index],
                            pageNumber: 1,
                            rawText: 'Shade, places to sit, and safe access help everyone feel welcome.',
                        },
                    ],
                },
            ],
        },
    });
});
app.get('/api/chat/:id/files/:index', (_req, res) => {
    res.type('png').send(
        Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8u0AAAAASUVORK5CYII=',
            'base64'
        )
    );
});
app.post('/api/query/query-stream', (req, res) => {
    if (req.body.query.toLowerCase().includes('quota'))
        return res.status(429).json({
            message: 'Gemini’s free service is busy. Please try again later. This attempt will not use a question.',
        });
    user.queryRequest++;
    res.setHeader('Content-Type', 'text/event-stream');
    res.end(
        `event: metadata\ndata: ${JSON.stringify({ topChunks: [{ rawText: 'The source passage.', pageNumber: 1, fileName: names[0] }] })}\n\ndata: ${JSON.stringify({ chunk: 'Here is a concise answer grounded in the source.' })}\n\nevent: end\ndata: [DONE]\n\n`
    );
});
app.post('/api/extractions/extract-content', (_req, res) => res.json({ chatId: 'chat-1' }));
app.post('/api/upload/process', (_req, res) => res.json({ status: 'success' }));
app.listen(5005, '127.0.0.1', () => console.log('Synthetic UI fixture listening on 127.0.0.1:5005'));
