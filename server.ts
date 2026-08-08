import express from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialized Gemini Client
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'operon-ai' } },
      });
    }
  }
  return aiClient;
}

// API Health
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'Operon',
    serverTime: new Date().toISOString(),
    geminiConfigured: !!process.env.GEMINI_API_KEY,
  });
});

// Generic Gemini text endpoint
app.post('/api/gemini/generate', async (req, res) => {
  try {
    const { prompt, model = 'gemini-3.6-flash', systemInstruction } = req.body;
    const client = getGeminiClient();

    if (!client) {
      return res.status(200).json({
        text: `[Demo Mode / API Key Not Set] Operon response to: "${prompt.slice(0, 50)}..."`,
        fallback: true,
      });
    }

    const response = await client.models.generateContent({
      model,
      contents: prompt,
      config: systemInstruction ? { systemInstruction } : undefined,
    });

    res.json({ text: response.text });
  } catch (err: any) {
    console.error('Gemini Generate Endpoint Error:', err);
    res.status(500).json({ error: err?.message || 'Failed to generate content' });
  }
});

// Multi-Agent Orchestration endpoint
app.post('/api/gemini/orchestrate', async (req, res) => {
  try {
    const { payload, workspace = 'support' } = req.body;
    const client = getGeminiClient();

    if (!client) {
      return res.json({
        overallConfidence: 91,
        recommendedAction: 'APPROVE',
        reasoning: [
          'Intent Analyst classified customer payload.',
          'Context Memory verified positive customer tenure and zero fraud flags.',
          'Release Guardian enforced $100 policy threshold; routed to human approval queue.',
        ],
        steps: [
          {
            id: 'step-1',
            agentRole: 'analyst',
            agentName: 'Intent Analyst',
            stepName: 'Intent Classification & Verification',
            status: 'completed',
            output: `Analyzed customer input: "${payload || 'Standard customer request'}"`,
            confidenceScore: 98,
          },
          {
            id: 'step-2',
            agentRole: 'planner',
            agentName: 'Workflow Planner',
            stepName: 'Policy & Guardrail Boundary Evaluation',
            status: 'completed',
            output: `Workspace [${workspace.toUpperCase()}] policy evaluation passed. Calculated risk index: Low.`,
            confidenceScore: 94,
          },
          {
            id: 'step-3',
            agentRole: 'release_guardian',
            agentName: 'Release Guardian',
            stepName: 'Human Sign-off Gate',
            status: 'awaiting_approval',
            output: 'Policy limit threshold reached. Case queued for human authorization.',
            confidenceScore: 91,
          },
        ],
      });
    }

    const systemPrompt = `You are the Operon Autonomous Ops Multi-Agent Orchestrator. 
Analyze the customer payload and return a JSON object with this exact structure:
{
  "overallConfidence": 92,
  "recommendedAction": "APPROVE" or "REJECT",
  "reasoning": ["point 1", "point 2", "point 3"],
  "steps": [
    {
      "id": "step-1",
      "agentRole": "analyst",
      "agentName": "Intent Analyst",
      "stepName": "Intent Classification",
      "status": "completed",
      "output": "summary of intent analysis",
      "confidenceScore": 96
    },
    {
      "id": "step-2",
      "agentRole": "planner",
      "agentName": "Workflow Planner",
      "stepName": "Policy Evaluation",
      "status": "completed",
      "output": "summary of policy check",
      "confidenceScore": 92
    },
    {
      "id": "step-3",
      "agentRole": "release_guardian",
      "agentName": "Release Guardian",
      "stepName": "Human Approval Gate",
      "status": "awaiting_approval",
      "output": "human review trigger explanation",
      "confidenceScore": 89
    }
  ]
}`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Workspace: ${workspace}\nPayload: ${payload}`,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json(parsed);
  } catch (err: any) {
    console.error('Orchestrate Endpoint Error:', err);
    res.status(500).json({ error: 'Orchestration failed' });
  }
});

// Serve frontend in development via Vite middleware or static dist in production
const distPath = path.join(process.cwd(), 'dist');

async function setupFrontend() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Operon Server running on http://0.0.0.0:${PORT}`);
  });
}

setupFrontend();
