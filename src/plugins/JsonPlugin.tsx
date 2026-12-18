import React, { useMemo, useState } from 'react';
import { Alert, Button, Input, Space } from 'antd';
import type { ContentDisplayProps, ContentEditorProps, ContentPlugin } from './contentTypes';

const { TextArea } = Input;

interface JsonNodeProps {
  name?: string;
  value: unknown;
  depth: number;
}

const JsonTreeNode: React.FC<JsonNodeProps> = ({ name, value, depth }) => {
  // Expand 2 levels by default (depth 0 and depth 1), deeper levels collapsed until clicked
  const [expanded, setExpanded] = useState<boolean>(depth < 2);

  const isArray = Array.isArray(value);
  const isObject = typeof value === 'object' && value !== null;

  if (!isObject) {
    let colorClass = 'text-emerald-600 dark:text-emerald-400';
    let formatted: string;
    if (typeof value === 'string') {
      formatted = `"${value}"`;
      colorClass = 'text-amber-700 dark:text-amber-300';
    } else if (typeof value === 'number') {
      formatted = String(value);
      colorClass = 'text-blue-600 dark:text-blue-400';
    } else if (typeof value === 'boolean') {
      formatted = String(value);
      colorClass = 'text-purple-600 dark:text-purple-400';
    } else {
      formatted = 'null';
      colorClass = 'text-slate-500';
    }

    return (
      <div className="leading-relaxed font-mono text-xs" style={{ paddingLeft: depth * 12 }}>
        {name !== undefined && <span className="font-semibold opacity-80">{name}: </span>}
        <span className={colorClass}>{formatted}</span>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((item, idx) => [String(idx), item] as const)
    : Object.entries(value as Record<string, unknown>);

  const openBracket = isArray ? '[' : '{';
  const closeBracket = isArray ? ']' : '}';

  return (
    <div className="font-mono text-xs leading-relaxed">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((prev) => !prev);
        }}
        className="text-left hover:opacity-80 cursor-pointer bg-transparent border-0 p-0 text-inherit"
        style={{ paddingLeft: depth * 12 }}
        aria-expanded={expanded}
      >
        <span className="inline-block w-3.5 opacity-70">{expanded ? '▾' : '▸'}</span>
        {name !== undefined && <span className="font-semibold">{name}: </span>}
        <span className="opacity-70">
          {openBracket}
          {!expanded && ` ${entries.length} ${entries.length === 1 ? 'item' : 'items'} ${closeBracket}`}
        </span>
      </button>

      {expanded && (
        <div>
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} name={isArray ? `[${k}]` : k} value={v} depth={depth + 1} />
          ))}
          <div style={{ paddingLeft: depth * 12 + 14 }} className="opacity-70">
            {closeBracket}
          </div>
        </div>
      )}
    </div>
  );
};

export const JsonEditor: React.FC<ContentEditorProps> = ({ value, onChange, isDark }) => {
  const [parseError, setParseError] = useState<string | null>(null);

  const handleFormat = () => {
    try {
      const parsed: unknown = JSON.parse(value || '{}');
      onChange(JSON.stringify(parsed, null, 2));
      setParseError(null);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b"
        style={{
          borderColor: isDark ? '#232632' : '#e5e7eb',
          backgroundColor: isDark ? '#14161d' : '#fafafa',
        }}
      >
        <span className="text-xs opacity-75">application/json · Plain text JSON box</span>
        <Space size="small">
          <Button size="small" onClick={handleFormat}>
            ✨ Format JSON
          </Button>
        </Space>
      </div>
      {parseError && (
        <Alert type="warning" banner title={`JSON syntax: ${parseError}`} />
      )}
      <TextArea
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          try {
            if (e.target.value.trim()) JSON.parse(e.target.value);
            setParseError(null);
          } catch (err) {
            setParseError(err instanceof Error ? err.message : 'Invalid JSON');
          }
        }}
        placeholder='{\n  "key": "value"\n}'
        variant="borderless"
        className="flex-1 resize-none font-mono text-xs mac-scroll"
        style={{ minHeight: 260, padding: 12, backgroundColor: 'transparent' }}
      />
    </div>
  );
};

export const JsonDisplay: React.FC<ContentDisplayProps> = ({ value }) => {
  const parsed = useMemo<{ ok: true; data: unknown } | { ok: false; error: string }>(() => {
    if (!value.trim()) return { ok: true, data: {} };
    try {
      return { ok: true, data: JSON.parse(value) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  }, [value]);

  if (!parsed.ok) {
    return (
      <div className="font-mono text-xs whitespace-pre-wrap opacity-85">
        {value}
      </div>
    );
  }

  return <JsonTreeNode value={parsed.data} depth={0} />;
};

export const jsonPlugin: ContentPlugin = {
  id: 'json',
  mimeType: 'application/json',
  label: 'JSON',
  icon: '{ }',
  description: 'Plain JSON box with interactive 2-level expandable object tree',
  EditorComponent: JsonEditor,
  DisplayComponent: JsonDisplay,
};
