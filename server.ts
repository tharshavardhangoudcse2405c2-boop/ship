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

interface VhfRequestPayload {
  transcript: string;
  channel: number;
  selectedShipId?: string | null;
  simulationSnapshot: {
    portName: string;
    simTimeStr: string;
    weather: {
      condition: string;
      windSpeedKnots: number;
      windDirDeg: number;
      visibilityNm: number;
      seaState: number;
    };
    channels: Array<{
      id: string;
      name: string;
      status: string;
    }>;
    ships: Array<{
      id: string;
      name: string;
      callSign: string;
      type: string;
      speed: number;
      targetSpeed: number;
      heading: number;
      navStatus: string;
      arrivalAccepted: boolean;
      entryAuthorized: boolean;
      departureRequested: boolean;
      departureApproved: boolean;
      departureAuthorized: boolean;
      assignedBerthId: string | null;
      assignedChannelId: string | null;
      pilotStatus: string;
      tugCount: number;
      routeStatus: string;
      emergency: string;
    }>;
    berths: Array<{
      id: string;
      code: string;
      status: string;
      currentVesselId: string | null;
    }>;
  };
}

app.post('/api/vhf/communicate', async (req, res) => {
  try {
    const body = req.body as VhfRequestPayload;
    if (!body || typeof body.transcript !== 'string' || !body.transcript.trim()) {
      res.status(400).json({ error: 'Transcript is required.' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Using local maritime parser.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const { transcript, channel, selectedShipId, simulationSnapshot } = body;

    const systemInstruction = `You are the Bridge Officer / Master of an AI-controlled vessel or maritime unit communicating via marine VHF radio (Channel ${channel}) with Port Control (VTS Officer) at ${simulationSnapshot.portName}.
CRITICAL SIMULATION TRUTH RULES:
1. You MUST inspect the provided simulationSnapshot JSON carefully before responding.
2. NEVER claim your vessel has moved, anchored, entered the harbour, docked, or departed unless the simulationSnapshot confirms its navStatus / authorizations match!
3. If Port Control instructs a vessel to enter harbour or proceed to berth, check:
   - Is entryAuthorized true? If false, politely remind Port Control that entry authorization has not been granted yet.
   - Is assignedChannelId open? If CLOSED, refuse entry citing the closed channel.
   - Is routeStatus LOCKED? If not LOCKED, note awaiting locked navigation route.
   - Is assignedBerthId assigned? If not, request berth allocation before berthing.
4. If Port Control instructs a vessel to depart, check departureAuthorized and exit channel status.
5. Identify which ship from simulationSnapshot.ships is being addressed (either by name, callsign, or fallback to selectedShipId if unspecified).
6. Output a concise, realistic 1-2 sentence IMO Standard Marine Communication Phrases (SMCP) VHF radio readback from the vessel's Master, AND a structured command action that the simulation engine should execute ONLY if physically & procedurally valid.`;

    const prompt = `Active VHF Channel: ${channel}
Selected Vessel ID in VTS Console: ${selectedShipId ?? 'None'}
Port Control Officer Transmission: "${transcript}"

Live Simulation Snapshot:
${JSON.stringify(simulationSnapshot)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            targetShipId: {
              type: Type.STRING,
              description: 'Exact id of the ship addressed from simulationSnapshot.ships, or empty string if unclear.',
            },
            senderName: {
              type: Type.STRING,
              description: 'Name of the responding vessel (e.g. MV Ocean Star).',
            },
            replyText: {
              type: Type.STRING,
              description: 'Authentic, concise IMO SMCP VHF radio response from the ship bridge officer.',
            },
            command: {
              type: Type.STRING,
              description:
                'One of: NONE, HOLD_POSITION, PROCEED, STOP, REDUCE_SPEED, INCREASE_SPEED, CHANGE_COURSE, FOLLOW_ROUTE, WAIT_ANCHORAGE, ENTER_HARBOUR, PROCEED_TO_BERTH, STAND_BY, CONFIRM_STATUS, DEPART, EMERGENCY_ACK',
            },
            numericValue: {
              type: Type.NUMBER,
              description: 'Target speed in knots (for REDUCE_SPEED/INCREASE_SPEED) or course in degrees (for CHANGE_COURSE), or -1 if not applicable.',
            },
            channelName: {
              type: Type.STRING,
              description: 'Channel name or ID if mentioned (e.g., Alpha, Bravo), or empty string.',
            },
            proceduralRefusal: {
              type: Type.BOOLEAN,
              description: 'True if the ship could not execute the order because authorization, channel, route lock, or berth is missing/closed.',
            },
          },
          required: ['targetShipId', 'senderName', 'replyText', 'command', 'numericValue', 'proceduralRefusal'],
        },
      },
    });

    const text = (response.text ?? '{}').trim();
    const parsed = JSON.parse(text);
    res.json({ ok: true, result: parsed });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'VHF AI communication error';
    console.error('VHF Gemini error:', message);
    res.status(502).json({
      error: message,
      code: 'GEMINI_UPSTREAM_ERROR',
    });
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
