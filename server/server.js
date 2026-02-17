const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB, getDB, saveDB } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Chatbot Endpoint ────────────────────────────────────────────
app.post('/api/get-answer', (req, res) => {
    try {
        const db = getDB();
        const { question } = req.body;
        if (!question || typeof question !== 'string') {
            return res.json({ answer: 'Fadlan su\'aal qor.' });
        }

        // Normalize: lowercase, trim, remove punctuation
        const normalized = question
            .toLowerCase()
            .trim()
            .replace(/[?!.,؟]/g, '');

        // Get all Q&A from database
        const result = db.exec('SELECT question, answer FROM chatbot_answers');
        if (!result.length) {
            return res.json({ answer: 'Waan ka xumahay, su\'aashaas ma aqaano.' });
        }

        const rows = result[0].values; // [[question, answer], ...]

        let bestMatch = null;
        let bestScore = 0;

        for (const [dbQuestion, dbAnswer] of rows) {
            const dbQ = dbQuestion.toLowerCase().trim();

            // Exact match
            if (normalized === dbQ) {
                return res.json({ answer: dbAnswer });
            }

            // Check if user's question contains the DB question or vice versa
            if (normalized.includes(dbQ) || dbQ.includes(normalized)) {
                const score = dbQ.length;
                if (score > bestScore) {
                    bestScore = score;
                    bestMatch = dbAnswer;
                }
            }

            // Word overlap scoring
            const userWords = normalized.split(/\s+/);
            const dbWords = dbQ.split(/\s+/);
            let overlap = 0;
            for (const w of userWords) {
                if (w.length > 2 && dbWords.some(dw => dw.includes(w) || w.includes(dw))) {
                    overlap++;
                }
            }
            const score = overlap / Math.max(userWords.length, dbWords.length);
            if (score > bestScore && score >= 0.4) {
                bestScore = score;
                bestMatch = dbAnswer;
            }
        }

        if (bestMatch) {
            return res.json({ answer: bestMatch });
        }

        return res.json({ answer: 'Waan ka xumahay, su\'aashaas ma aqaano. Fadlan su\'aal kale weydii.' });
    } catch (err) {
        console.error('Chatbot error:', err);
        return res.status(500).json({ answer: 'Khalad ayaa dhacay. Fadlan isku day mar kale.' });
    }
});

// ─── Contact Form Endpoint ───────────────────────────────────────
app.post('/api/submit-contact', (req, res) => {
    try {
        const db = getDB();
        const { name, email, message } = req.body;

        if (!name || !email || !message) {
            return res.status(400).json({ success: false, error: 'All fields are required.' });
        }

        db.run('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)', [name, email, message]);
        saveDB();

        return res.json({ success: true, message: 'Fariintaada waa la diiwaan geliyay. Mahadsanid!' });
    } catch (err) {
        console.error('Contact form error:', err);
        return res.status(500).json({ success: false, error: 'Server error.' });
    }
});

// ─── Serve index.html for all other routes ───────────────────────
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ────────────────────────────────────────────────
async function start() {
    await initDB();
    app.listen(PORT, () => {
        console.log(`🚀 Portfolio server running at http://localhost:${PORT}`);
    });
}

start();
