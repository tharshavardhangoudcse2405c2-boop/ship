import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiAvailable: Boolean(ai) });
});

interface AutoRadioEventPayload {
  eventType:
    | 'ARRIVAL_REQUEST'
    | 'ROUTE_ASSIGNED'
    | 'ROUTE_APPROVED'
    | 'ROUTE_REJECTED'
    | 'ENTRY_AUTHORIZED'
    | 'DEPARTURE_REQUEST'
    | 'DEPARTURE_AUTHORIZED'
    | 'EMERGENCY_ALERT'
    | 'CHANNEL_CLOSED';
  portCallSign: string;
  shipName: string;
  berthCode: string | null;
  channelName: string | null;
  weatherCondition: string;
  emergencyType?: string;
}

app.post('/api/radio/auto-dialogue', async (req, res) => {
  try {
    const body = req.body as AutoRadioEventPayload;
    if (!body || !body.eventType || !body.shipName) {
      res.status(400).json({ error: 'eventType and shipName are required.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key not configured; using local maritime radio dialogue.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const prompt = `Generate a realistic, concise 1-2 line maritime VHF radio transmission exchange (IMO SMCP style) for this exact port simulation state:
Event: ${body.eventType}
Port Control Call Sign: ${body.portCallSign}
Vessel: ${body.shipName}
Assigned Berth: ${body.berthCode ?? 'Pending'}
Assigned Channel: ${body.channelName ?? 'Main Channel'}
Weather: ${body.weatherCondition}
Emergency: ${body.emergencyType ?? 'NONE'}

STRICT RULE: Never state that a ship is approved or authorized unless the Event explicitly says ROUTE_APPROVED, ENTRY_AUTHORIZED, or DEPARTURE_AUTHORIZED.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING },
                  role: { type: Type.STRING, description: 'PORT_CONTROL or SHIP_CAPTAIN or EMERGENCY' },
                  text: { type: Type.STRING },
                },
                required: ['speaker', 'role', 'text'],
              },
            },
          },
          required: ['lines'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ ok: true, lines: parsed.lines ?? [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Auto radio error';
    res.status(502).json({ error: message, code: 'GEMINI_UPSTREAM_ERROR' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Port Control Simulator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
