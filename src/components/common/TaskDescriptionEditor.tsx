import React, { useState, useRef } from 'react';
import { Bold, Italic, List, ListOrdered } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FormattedTaskDescription } from './FormattedTaskDescription';

function getEmphasisState(text: string): { isBold: boolean; isItalic: boolean; inner: string } {
  if (text.startsWith('***') && text.endsWith('***') && text.length > 6) {
    return { isBold: true, isItalic: true, inner: text.slice(3, -3) };
  }
  if (text.startsWith('**') && text.endsWith('**') && text.length > 4) {
    return { isBold: true, isItalic: false, inner: text.slice(2, -2) };
  }
  if (text.startsWith('*') && text.endsWith('*') && text.length > 2) {
    return { isBold: false, isItalic: true, inner: text.slice(1, -1) };
  }
  return { isBold: false, isItalic: false, inner: text };
}

function wrapEmphasis(inner: string, isBold: boolean, isItalic: boolean): string {
  const prefix = isBold && isItalic ? '***' : isBold ? '**' : isItalic ? '*' : '';
  return `${prefix}${inner}${prefix}`;
}

export function TaskDescriptionEditor({
  value,
  onChange,
  required = false,
  placeholder = "Enter comprehensive task specifications and instructions..."
}: {
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const [isPreview, setIsPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const applyFormatting = (type: 'bold' | 'italic' | 'bullet' | 'number') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    let start = textarea.selectionStart;
    let end = textarea.selectionEnd;
    const val = textarea.value;
    let selectedText = val.substring(start, end);

    let replacement = '';
    let selectStart = start;
    let selectEnd = start;

    if (type === 'bold' || type === 'italic') {
      if (selectedText) {
        // Keep leading/trailing whitespace outside emphasis markers so ** ... ** or multi-line trailing \n never break
        const leadingMatch = selectedText.match(/^(\s*)/);
        const trailingMatch = selectedText.match(/(\s*)$/);
        const leadingWs = leadingMatch ? leadingMatch[1] : '';
        const trailingWs = trailingMatch ? trailingMatch[1] : '';
        const coreStart = start + leadingWs.length;
        const coreEnd = end - trailingWs.length;
        const core = val.substring(coreStart, coreEnd);

        if (!core) {
          const placeholderText = type === 'bold' ? '**bold text**' : '*italic text*';
          const pad = type === 'bold' ? 2 : 1;
          replacement = placeholderText;
          selectStart = start + pad;
          selectEnd = start + placeholderText.length - pad;
        } else if (core.includes('\n')) {
          // Multi-line selection: apply bold/italic per non-empty line (preserving list prefixes)
          const lines = core.split('\n');
          const parsedLines = lines.map(line => {
            if (!line.trim()) return { raw: line, empty: true, prefix: '', lead: '', trail: '', state: { isBold: false, isItalic: false, inner: '' } };
            const listMatch = line.match(/^(\s*(?:[-*•]|\d+\.)\s+)(.*)$/);
            const prefix = listMatch ? listMatch[1] : '';
            const body = listMatch ? listMatch[2] : line;
            const bLead = body.match(/^(\s*)/)?.[1] || '';
            const bTrail = body.match(/(\s*)$/)?.[1] || '';
            const trimmedBody = body.trim();
            return {
              raw: line,
              empty: !trimmedBody,
              prefix,
              lead: bLead,
              trail: bTrail,
              state: getEmphasisState(trimmedBody)
            };
          });

          const nonEmpty = parsedLines.filter(p => !p.empty);
          const shouldEnable =
            type === 'bold'
              ? nonEmpty.some(p => !p.state.isBold)
              : nonEmpty.some(p => !p.state.isItalic);

          const formattedCore = parsedLines
            .map(p => {
              if (p.empty) return p.raw;
              const nextBold = type === 'bold' ? shouldEnable : p.state.isBold;
              const nextItalic = type === 'italic' ? shouldEnable : p.state.isItalic;
              return `${p.prefix}${p.lead}${wrapEmphasis(p.state.inner, nextBold, nextItalic)}${p.trail}`;
            })
            .join('\n');

          replacement = `${leadingWs}${formattedCore}${trailingWs}`;
          selectStart = start + leadingWs.length;
          selectEnd = start + leadingWs.length + formattedCore.length;
        } else {
          // Single-line selection: also detect markers immediately surrounding the selection
          // (e.g. clicking Bold then Italic while inner text remains highlighted)
          const before3 = val.slice(Math.max(0, coreStart - 3), coreStart);
          const after3 = val.slice(coreEnd, Math.min(val.length, coreEnd + 3));
          let surroundingLen = 0;
          if (!core.startsWith('*') && !core.endsWith('*')) {
            if (before3 === '***' && after3 === '***') surroundingLen = 3;
            else if (before3.endsWith('**') && after3.startsWith('**')) surroundingLen = 2;
            else if (before3.endsWith('*') && after3.startsWith('*')) surroundingLen = 1;
          }

          if (surroundingLen > 0) {
            start = coreStart - surroundingLen;
            end = coreEnd + surroundingLen;
            const combined = val.substring(start, end);
            const state = getEmphasisState(combined);
            const nextBold = type === 'bold' ? !state.isBold : state.isBold;
            const nextItalic = type === 'italic' ? !state.isItalic : state.isItalic;
            const nextMarkerLen = (nextBold ? 2 : 0) + (nextItalic ? 1 : 0);
            replacement = wrapEmphasis(state.inner, nextBold, nextItalic);
            selectStart = start + nextMarkerLen;
            selectEnd = selectStart + state.inner.length;
          } else {
            const state = getEmphasisState(core);
            const nextBold = type === 'bold' ? !state.isBold : state.isBold;
            const nextItalic = type === 'italic' ? !state.isItalic : state.isItalic;
            const formattedCore = wrapEmphasis(state.inner, nextBold, nextItalic);
            replacement = `${leadingWs}${formattedCore}${trailingWs}`;
            selectStart = start + leadingWs.length;
            selectEnd = selectStart + formattedCore.length;
          }
        }
      } else {
        // No selection: check if cursor sits directly inside empty/highlighted markers or insert template
        replacement = type === 'bold' ? '**bold text**' : '*italic text*';
        const pad = type === 'bold' ? 2 : 1;
        selectStart = start + pad;
        selectEnd = start + replacement.length - pad;
      }
    } else if (type === 'bullet') {
      if (selectedText) {
        const lines = selectedText.split('\n');
        const allBulleted = lines.filter(l => l.trim()).every(l => /^\s*[-*•]\s/.test(l));
        replacement = lines
          .map(line => {
            if (!line.trim()) return line;
            return allBulleted ? line.replace(/^(\s*)[-*•]\s+/, '$1') : (/^\s*[-*•]\s/.test(line) ? line : `- ${line}`);
          })
          .join('\n');
        selectStart = start;
        selectEnd = start + replacement.length;
      } else {
        const before = val.substring(0, start);
        const needsNewline = before.length > 0 && !before.endsWith('\n');
        replacement = (needsNewline ? '\n' : '') + '- List item';
        selectStart = start + (needsNewline ? 3 : 2);
        selectEnd = start + replacement.length;
      }
    } else if (type === 'number') {
      if (selectedText) {
        const lines = selectedText.split('\n');
        const allNumbered = lines.filter(l => l.trim()).every(l => /^\s*\d+\.\s/.test(l));
        let count = 1;
        replacement = lines
          .map(line => {
            if (!line.trim()) return line;
            if (allNumbered) {
              return line.replace(/^(\s*)\d+\.\s+/, '$1');
            }
            const stripped = line.replace(/^\s*\d+\.\s+/, '');
            const res = `${count}. ${stripped}`;
            count++;
            return res;
          })
          .join('\n');
        selectStart = start;
        selectEnd = start + replacement.length;
      } else {
        const before = val.substring(0, start);
        const needsNewline = before.length > 0 && !before.endsWith('\n');
        replacement = (needsNewline ? '\n' : '') + '1. List item';
        selectStart = start + (needsNewline ? 4 : 3);
        selectEnd = start + replacement.length;
      }
    }

    const updated = val.substring(0, start) + replacement + val.substring(end);
    onChange(updated);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(selectStart, selectEnd);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      applyFormatting('bold');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      applyFormatting('italic');
    }
  };

  return (
    <div className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] focus-within:ring-2 focus-within:ring-black/5 focus-within:border-black dark:focus-within:border-zinc-500 transition-all overflow-hidden shadow-xs">
      {/* Formatting Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-50 dark:bg-[#1a1a20] border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 select-none">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isPreview}
            onClick={() => applyFormatting('bold')}
            className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-white active:scale-95 transition-all text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Bold (Ctrl+B)"
            aria-label="Bold"
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            disabled={isPreview}
            onClick={() => applyFormatting('italic')}
            className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-white active:scale-95 transition-all text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Italic (Ctrl+I)"
            aria-label="Italic"
          >
            <Italic size={15} />
          </button>
          <div className="h-4 w-[1px] bg-zinc-300 dark:bg-zinc-700 mx-1" />
          <button
            type="button"
            disabled={isPreview}
            onClick={() => applyFormatting('bullet')}
            className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-white active:scale-95 transition-all text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Bullet list"
            aria-label="Bullet list"
          >
            <List size={15} />
          </button>
          <button
            type="button"
            disabled={isPreview}
            onClick={() => applyFormatting('number')}
            className="p-1.5 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-700 hover:text-zinc-900 dark:hover:text-white active:scale-95 transition-all text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Numbered list"
            aria-label="Numbered list"
          >
            <ListOrdered size={15} />
          </button>
        </div>

        <div className="flex items-center gap-1 bg-zinc-200/70 dark:bg-zinc-800 p-0.5 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setIsPreview(false)}
            className={cn(
              "px-2.5 py-0.5 rounded-md transition-all cursor-pointer text-[11px]",
              !isPreview ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs font-bold" : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            )}
          >
            Write
          </button>
          <button
            type="button"
            onClick={() => setIsPreview(true)}
            className={cn(
              "px-2.5 py-0.5 rounded-md transition-all cursor-pointer text-[11px]",
              isPreview ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs font-bold" : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            )}
          >
            Preview
          </button>
        </div>
      </div>

      {/* Editor Content Area */}
      {!isPreview ? (
        <textarea
          ref={textareaRef}
          placeholder={placeholder}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          required={required}
          className="w-full px-4 py-3 text-sm min-h-[120px] resize-y bg-white dark:bg-[#141418] text-zinc-900 dark:text-zinc-100 focus:outline-none border-0 block"
        />
      ) : (
        <div className="p-4 min-h-[120px] text-sm bg-white dark:bg-[#141418] overflow-y-auto">
          {value ? (
            <FormattedTaskDescription content={value} />
          ) : (
            <span className="text-zinc-400 italic">No description entered yet. Switch to Write to enter text.</span>
          )}
        </div>
      )}
    </div>
  );
}

export default TaskDescriptionEditor;
