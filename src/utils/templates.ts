import type { ContentTypeId } from '../types/models';
import { getLocalDateKey } from './search';

export interface NoteTemplate {
  id: string;
  icon: string;
  label: string;
  description: string;
  contentType: ContentTypeId;
  importanceId: string;
  tags: string[];
  buildNote: (nowMs?: number) => { title: string; body: string };
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    icon: '📝',
    label: 'Blank Sticky Note',
    description: 'Clean Markdown note',
    contentType: 'markdown',
    importanceId: 'medium',
    tags: [],
    buildNote: () => ({ title: '', body: '' }),
  },
  {
    id: 'daily-diary',
    icon: '📅',
    label: "Today's Diary",
    description: 'Daily focus, tasks & evening reflection',
    contentType: 'markdown',
    importanceId: 'info',
    tags: ['daily-diary'],
    buildNote: (nowMs = Date.now()) => {
      const dateStr = getLocalDateKey(nowMs);
      return {
        title: `Diary — ${dateStr}`,
        body: `### ☀️ Top Focus\n- [ ] Main priority for today\n- [ ] Follow-up item\n\n### 💡 Notes & Thoughts\n\n\n### ✨ Wins & Gratitude\n- `,
      };
    },
  },
  {
    id: 'checklist',
    icon: '✅',
    label: 'Task Checklist',
    description: 'Actionable to-do list with checkboxes',
    contentType: 'markdown',
    importanceId: 'high',
    tags: ['tasks'],
    buildNote: () => ({
      title: 'Action Checklist',
      body: `- [ ] First task\n- [ ] Second task\n- [ ] Third task`,
    }),
  },
  {
    id: 'meeting',
    icon: '🤝',
    label: 'Meeting Notes',
    description: 'Agenda, key decisions & action items',
    contentType: 'markdown',
    importanceId: 'medium',
    tags: ['meeting'],
    buildNote: (nowMs = Date.now()) => ({
      title: `Meeting Notes — ${getLocalDateKey(nowMs)}`,
      body: `**Attendees:** \n\n### 📋 Agenda\n- \n\n### 💬 Key Decisions\n- \n\n### ✅ Next Steps\n- [ ] `,
    }),
  },
  {
    id: 'json-snippet',
    icon: '💻',
    label: 'JSON / Config Snippet',
    description: 'Structured JSON viewer & editor',
    contentType: 'json',
    importanceId: 'info',
    tags: ['snippet'],
    buildNote: () => ({
      title: 'JSON Snippet',
      body: JSON.stringify({ key: 'value', enabled: true, items: [] }, null, 2),
    }),
  },
  {
    id: 'rich-html',
    icon: '🌐',
    label: 'Rich HTML Document',
    description: 'Visual HTML layout with styles, tables & media',
    contentType: 'html',
    importanceId: 'info',
    tags: ['html', 'layout'],
    buildNote: () => ({
      title: 'Rich HTML Document',
      body: `<header style="padding: 10px 14px; border-radius: 8px; background: linear-gradient(135deg, #1677ff 0%, #722ed1 100%); color: #ffffff;"><h2 style="margin: 0;">Rich HTML Document</h2></header><p>Edit text, colours, gradients, animations, tables, lists, media, and layouts using the toolbar above.</p>`,
    }),
  },
];
