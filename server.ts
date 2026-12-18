import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface TriageNoteInput {
  id: string;
  title: string;
  body: string;
  url?: string;
  type?: string;
  tags?: string[];
}

interface TriageGroupInput {
  id: string;
  name: string;
}

interface TriageRequestBody {
  notes: TriageNoteInput[];
  groups: TriageGroupInput[];
}

const PRIORITY_LEVELS = [
  'Reference only: low urgency, archival or passive reading material',
  'Low priority: optional nice-to-have item with no deadline',
  'Medium priority: useful task or study note to address this week',
  'High priority: important deliverable or time-sensitive trading/work item',
  'Critical: urgent action required today with high consequence',
];

function createDecisionsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);

  app.use(express.json({ limit: '2mb' }));

  app.get('/stickydiary-extension.zip', (_req: Request, res: Response) => {
    const zipPath = path.resolve(__dirname, 'stickydiary-extension.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Extension zip has not been built yet.' });
      return;
    }
    res.download(zipPath, 'stickydiary-extension.zip');
  });

  app.post('/api/decisions/triage', async (req: Request, res: Response) => {
    const decisionsAi = createDecisionsClient();
    if (!decisionsAi) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use Gemini Decision 2 Smart Triage.',
      });
      return;
    }

    const body = req.body as Partial<TriageRequestBody> | undefined;
    const notes = Array.isArray(body?.notes) ? body.notes.slice(0, 12) : [];
    const groups = Array.isArray(body?.groups) ? body.groups : [];

    if (notes.length === 0) {
      res.status(400).json({ error: 'Provide at least one note to analyze.' });
      return;
    }

    // Build criteria map for group routing (keys must be non-empty strings)
    const groupCriteria: Record<string, string> = {
      inbox: 'General ungrouped note or personal scratchpad that does not match any named group.',
    };
    const keyToGroupId = new Map<string, string | null>([['inbox', null]]);

    for (let i = 0; i < groups.length; i += 1) {
      const grp = groups[i];
      const safeKey = `group_${i}_${grp.id.replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 56);
      groupCriteria[safeKey] = `Notes, clips, or tasks related to "${grp.name}".`;
      keyToGroupId.set(safeKey, grp.id);
    }

    try {
      const results = await Promise.all(
        notes.map(async (note) => {
          const payload = {
            title: note.title || '(Untitled)',
            type: note.type || 'note',
            tags: note.tags ?? [],
            url: note.url || '',
            content: (note.body || '').slice(0, 6000),
          };

          const decisionRes = await decisionsAi.decisions.create({
            model: 'gemini-decision-2',
            input: [{ type: 'text', text: JSON.stringify(payload) }],
            questions: {
              is_actionable: {
                type: 'noul',
                instructions:
                  'Does this note contain an actionable task, checklist, deadline, or next step for the user?',
                criteria: {
                  true_description: 'Contains tasks, checkboxes, deadlines, action items, or decisions to execute.',
                  false_description: 'Pure reference, passive bookmark, schema snippet, or informational note.',
                },
              },
              importance: {
                type: 'choice',
                instructions: 'Which importance level best matches the urgency and impact of this note?',
                criteria: {
                  critical: 'Urgent blocker, critical risk, or immediate deadline today.',
                  high: 'Important deliverable, active strategy, or near-term action.',
                  medium: 'Useful task, study plan, or ongoing work item.',
                  low: 'Optional reading, nice-to-have idea, or background note.',
                  info: 'Reference documentation, web clip, or technical snippet.',
                },
              },
              suggested_group: {
                type: 'choice',
                instructions: 'Which notebook group is the best fit for this note?',
                criteria: groupCriteria,
              },
              priority_score: {
                type: 'score',
                instructions: 'Rate the overall priority and urgency of this note on the ordered rubric.',
                criteria: PRIORITY_LEVELS,
              },
              needs_reminder: {
                type: 'noul',
                instructions: 'Does this note mention a specific time, schedule, or upcoming event that warrants a reminder?',
              },
            },
          });

          if (!decisionRes.answers) {
            throw new Error(
              `Decision model returned no answers for note "${note.title || note.id}".`,
            );
          }

          const actionable = decisionRes.answers.is_actionable;
          const importance = decisionRes.answers.importance;
          const groupAns = decisionRes.answers.suggested_group;
          const priority = decisionRes.answers.priority_score;
          const reminder = decisionRes.answers.needs_reminder;

          let priorityLabel = PRIORITY_LEVELS[2];
          let priorityScore = 0;
          let priorityNormalized = 0;
          if (priority?.type === 'score') {
            priorityScore = priority.score;
            priorityNormalized = priority.score / (PRIORITY_LEVELS.length - 1);
            const topEntry = Object.entries(priority.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0];
            if (topEntry && priority.legend[topEntry]) {
              priorityLabel = priority.legend[topEntry].split(':')[0];
            }
          }

          return {
            noteId: note.id,
            isActionable: actionable?.type === 'noul' ? actionable.noul >= 0.5 : false,
            actionableProbability: actionable?.type === 'noul' ? actionable.noul : 0.5,
            suggestedImportanceId: importance?.type === 'choice' ? importance.choice : 'info',
            importanceConfidence: importance?.type === 'choice' ? importance.confidence : 0,
            suggestedGroupId:
              groupAns?.type === 'choice' ? (keyToGroupId.get(groupAns.choice) ?? null) : null,
            groupConfidence: groupAns?.type === 'choice' ? groupAns.confidence : 0,
            priorityScore,
            priorityNormalized,
            priorityLabel,
            needsReminder: reminder?.type === 'noul' ? reminder.noul >= 0.6 : false,
            reminderProbability: reminder?.type === 'noul' ? reminder.noul : 0,
          };
        }),
      );

      res.json({ results });
    } catch (err) {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message = err instanceof Error ? err.message : 'Gemini Decision 2 request failed.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);

    app.get('/', async (_req, res, next) => {
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf-8');
        const transformed = await vite.transformIndexHtml('/', template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`StickyDiary server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StickyDiary server:', err);
  process.exit(1);
});
