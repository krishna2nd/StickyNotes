import React from 'react';
import { Input } from 'antd';
import type { ContentDisplayProps, ContentEditorProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

export const PlainEditor: React.FC<ContentEditorProps> = ({ value, onChange, isDark }) => (
  <div className="flex flex-col h-full">
    <div
      className="px-3 py-1.5 border-b text-xs opacity-75"
      style={{
        borderColor: isDark ? '#232632' : '#e5e7eb',
        backgroundColor: isDark ? '#14161d' : '#fafafa',
      }}
    >
      text/plain · Plain text editor
    </div>
    <TextArea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Write plain text note..."
      variant="borderless"
      className="flex-1 resize-none text-sm mac-scroll"
      style={{ minHeight: 260, padding: 12, backgroundColor: 'transparent' }}
    />
  </div>
);

export const PlainDisplay: React.FC<ContentDisplayProps> = ({ value, compact }) => (
  <div className={`whitespace-pre-wrap break-words leading-relaxed ${compact ? 'text-xs' : 'text-sm'}`}>
    {value || (compact ? '' : 'Empty note')}
  </div>
);

export const plainPlugin: ContentPlugin = {
  id: 'plain',
  mimeType: 'text/plain',
  label: 'Plain Text',
  icon: '📄',
  description: 'Clean plain text editor and display',
  EditorComponent: PlainEditor,
  DisplayComponent: PlainDisplay,
};
