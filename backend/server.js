import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createClient } from '@libsql/client';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// ==========================================
//          TURSO DATABASE SETUP (libSQL)
// ==========================================
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

// Initialize database schema in cloud
async function initDb() {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        raw_text TEXT,
        amount REAL NOT NULL,
        merchant TEXT,
        category TEXT NOT NULL,
        description TEXT,
        date TEXT NOT NULL
      )
    `);
    console.log('✅ Turso Database Table Initialized Successfully');
  } catch (err) {
    console.error('❌ Database Init Error:', err);
  }
}

initDb();

// Helper to query Gemini with Multi-Model Fallback
async function queryGemini(prompt, systemInstruction) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in your .env file');
  }

  const models = [
    'gemini-flash-latest',
    'gemini-1.5-pro',
    'gemini-2.0-flash',
    'gemini-1.5-flash'
  ];

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: [
            { parts: [{ text: prompt }] }
          ],
          generationConfig: {
            response_mime_type: 'application/json'
          }
        })
      });

      const responseText = await response.text();

      if (response.ok) {
        const data = JSON.parse(responseText);
        const jsonOutput = data.candidates?.[0]?.content?.parts?.[0]?.text;
        return JSON.parse(jsonOutput);
      }
    } catch (err) {
      console.warn(`⚠️ Network connection error with model ${model}. Trying next...`);
    }
  }

  throw new Error('All Gemini model endpoints are busy. Please try again.');
}

// ==========================================
//                 ROUTES
// ==========================================

// 1. GET ALL EXPENSES
app.get('/api/expenses', async (req, res) => {
  try {
    const result = await db.execute('SELECT * FROM expenses ORDER BY id DESC');
    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. PARSE NATURAL LANGUAGE VIA GEMINI AI
app.post('/api/expenses/parse', async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    const systemInstruction = `You are a financial parser. Extract the numerical amount, merchant/vendor name, primary category, and description.
Allowed categories ONLY: Food & Dining, Transportation, Shopping, Subscriptions, Utilities, Books & Education, Entertainment, Health, Miscellaneous.
Return raw JSON strictly formatted as: {"amount": number, "merchant": string, "category": string, "description": string}`;

    const parsedData = await queryGemini(
      `Extract expense details from this input: "${prompt}"`,
      systemInstruction
    );

    res.json({ success: true, data: parsedData });

  } catch (error) {
    console.error('Gemini Parsing Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// 3. CREATE NEW EXPENSE
app.post('/api/expenses', async (req, res) => {
  try {
    const { raw_text, amount, merchant, category, description, date } = req.body;

    if (!amount || !category) {
      return res.status(400).json({ error: 'Amount and category are required' });
    }

    const expenseDate = date || new Date().toISOString();

    const result = await db.execute({
      sql: `INSERT INTO expenses (raw_text, amount, merchant, category, description, date)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        raw_text || 'Manual Entry',
        Number(amount),
        merchant || 'Unknown',
        category,
        description || '',
        expenseDate
      ]
    });

    const newExpense = {
      id: Number(result.lastInsertRowid),
      raw_text: raw_text || 'Manual Entry',
      amount: Number(amount),
      merchant: merchant || 'Unknown',
      category,
      description: description || '',
      date: expenseDate
    };

    res.status(201).json({ success: true, data: newExpense });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. DELETE AN EXPENSE
app.delete('/api/expenses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.execute({
      sql: 'DELETE FROM expenses WHERE id = ?',
      args: [id]
    });
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. AI FINANCIAL INSIGHTS
app.get('/api/insights', async (req, res) => {
  try {
    const result = await db.execute('SELECT * FROM expenses ORDER BY id DESC');
    const expenses = result.rows;

    if (expenses.length === 0) {
      return res.json({
        success: true,
        data: {
          money_leak: "No spending data available yet.",
          saving_tips: ["Add a few expenses to generate personalized savings tips."]
        }
      });
    }

    const categoryTotals = expenses.reduce((acc, exp) => {
      acc[exp.category] = (acc[exp.category] || 0) + Number(exp.amount);
      return acc;
    }, {});

    const totalSpent = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);

    const summaryPrompt = `Analyze this spending data:
Total Spent: $${totalSpent}
Category Totals: ${JSON.stringify(categoryTotals)}
Recent Expenses: ${JSON.stringify(expenses.slice(0, 10))}`;

    const systemInstruction = `You are a financial analyst. Return raw JSON matching: {"money_leak": "1-sentence explanation of biggest leak", "saving_tips": ["tip 1", "tip 2", "tip 3"]}`;

    const insights = await queryGemini(summaryPrompt, systemInstruction);

    res.json({ success: true, data: insights });

  } catch (error) {
    console.error('Insights Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// START SERVER
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));