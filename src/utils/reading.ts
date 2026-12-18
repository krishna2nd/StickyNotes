import type { Note } from '../types/models';

export function estimateReadingTimeMin(text: string): number {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (words === 0) return 1;
  return Math.max(1, Math.ceil(words / 200));
}

export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    parsed.hash = '';
    const pathname = parsed.pathname.endsWith('/') && parsed.pathname.length > 1
      ? parsed.pathname.slice(0, -1)
      : parsed.pathname;
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return trimmed;
  }
}

export function extractDomain(rawUrl: string): string {
  if (!rawUrl.trim()) return '';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function findDuplicateUrlNote(notes: Note[], rawUrl: string): Note | undefined {
  const target = normalizeUrl(rawUrl);
  if (!target) return undefined;
  return notes.find((n) => n.url && normalizeUrl(n.url) === target);
}
