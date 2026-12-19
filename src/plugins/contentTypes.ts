import type React from 'react';
import type { ContentTypeId } from '../types/models';
import { htmlPlugin } from './HtmlPlugin';
import { imagePlugin } from './ImagePlugin';
import { jsonPlugin } from './JsonPlugin';
import { markdownPlugin } from './MarkdownPlugin';
import { plainPlugin } from './PlainPlugin';

export interface ContentEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onUploadImage?: (file: File) => Promise<string>;
  resolvedAttachments?: Record<string, string>;
  onTogglePreview?: () => void;
  isDark: boolean;
}

export interface ContentDisplayProps {
  value: string;
  compact?: boolean;
  isDark?: boolean;
  resolvedAttachments?: Record<string, string>;
  onToggleChecklist?: (checkboxIndex: number) => void;
}

export interface ContentPlugin {
  id: ContentTypeId;
  mimeType: string;
  label: string;
  icon: string;
  description: string;
  EditorComponent: React.ComponentType<ContentEditorProps>;
  DisplayComponent: React.ComponentType<ContentDisplayProps>;
}

const pluginRegistry = new Map<ContentTypeId, ContentPlugin>();

export function registerContentPlugin(plugin: ContentPlugin): void {
  pluginRegistry.set(plugin.id, plugin);
}

export function getContentPlugin(id: ContentTypeId | undefined): ContentPlugin {
  if (id && pluginRegistry.has(id)) {
    return pluginRegistry.get(id)!;
  }
  return markdownPlugin;
}

export function getAllContentPlugins(): ContentPlugin[] {
  return Array.from(pluginRegistry.values());
}

// Register built-in sticky note content types
registerContentPlugin(markdownPlugin);
registerContentPlugin(htmlPlugin);
registerContentPlugin(jsonPlugin);
registerContentPlugin(plainPlugin);
registerContentPlugin(imagePlugin);
