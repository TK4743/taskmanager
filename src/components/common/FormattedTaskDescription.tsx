import React from 'react';
import { cn } from '../../lib/utils';

const URL_REGEX = /^https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*/i;
const INLINE_URL_SPLIT_REGEX = /(https?:\/\/[^\s<>]+)/gi;

function isWordOrDigit(ch: string | undefined): boolean {
  return Boolean(ch && /[a-zA-Z0-9]/.test(ch));
}

function trimUrlTrailingPunctuation(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl;
  let trailing = '';
  while (url.length > 0 && /[.,;:!?'"\])]/.test(url[url.length - 1])) {
    // Keep balanced closing ')' if the URL contains an opening '('
    if (url[url.length - 1] === ')' && (url.match(/\(/g)?.length || 0) >= (url.match(/\)/g)?.length || 0)) {
      break;
    }
    trailing = url[url.length - 1] + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
}

/**
 * Normalizes multi-line bold (`**...**`), italic (`*...*`), and bold-italic (`***...***`)
 * blocks (e.g. when a user selects multiple lines/paragraphs and clicks Bold/Italic)
 * into per-line inline tokens so block/line parsing renders every paragraph cleanly.
 */
function normalizeMultilineEmphasis(raw: string): string {
  // Temporarily protect URLs so asterisks/underscores inside query params aren't altered
  const urls: string[] = [];
  let text = raw.replace(INLINE_URL_SPLIT_REGEX, (match) => {
    const token = `\u0000URL${urls.length}\u0000`;
    urls.push(match);
    return token;
  });

  const maskBalancedInlineForMarker = (line: string, marker: '***' | '**' | '*'): string => {
    const mask = (m: string) => ' '.repeat(m.length);
    let cleaned = line;
    if (marker === '***') {
      cleaned = cleaned.replace(/\*\*\*(?!\s)(?:(?!\*\*\*).)+?(?<!\s)\*\*\*/g, mask);
      cleaned = cleaned.replace(/\*\*(?!\s)(?:(?!\*\*).)+?(?<!\s)\*\*/g, mask);
      cleaned = cleaned.replace(/\*(?!\s)[^*\n]+?(?<!\s)\*/g, mask);
    } else if (marker === '**') {
      cleaned = cleaned.replace(/\*\*\*(?!\s)(?:(?!\*\*\*).)+?(?<!\s)\*\*\*/g, mask);
      cleaned = cleaned.replace(/\*\*(?!\s)(?:(?!\*\*).)+?(?<!\s)\*\*/g, mask);
    } else {
      cleaned = cleaned.replace(/\*\*\*(?!\s)(?:(?!\*\*\*).)+?(?<!\s)\*\*\*/g, mask);
      cleaned = cleaned.replace(/\*\*(?!\s)(?:(?!\*\*).)+?(?<!\s)\*\*/g, mask);
      cleaned = cleaned.replace(/\*(?!\s)[^*\n]+?(?<!\s)\*/g, mask);
    }
    return cleaned;
  };

  const applyMarkerToLine = (line: string, marker: '***' | '**' | '*'): string => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    // Do not double-wrap a standalone closing marker line
    if (trimmed === marker) return '';
    // Keep list prefix outside emphasis delimiters so list parsing remains intact
    const listMatch = line.match(/^(\s*(?:[-*•]|\d+\.)\s+)(.+)$/);
    if (listMatch) {
      const prefix = listMatch[1];
      const body = listMatch[2].trim();
      if (!body || body === marker) return listMatch[1];
      return `${prefix}${marker}${body}${marker}`;
    }
    const leadingWsMatch = line.match(/^(\s*)/);
    const leadingWs = leadingWsMatch ? leadingWsMatch[1] : '';
    const trailingWsMatch = line.match(/(\s*)$/);
    const trailingWs = trailingWsMatch ? trailingWsMatch[1] : '';
    return `${leadingWs}${marker}${trimmed}${marker}${trailingWs}`;
  };

  const normalizeMarkerBlocks = (input: string, marker: '***' | '**' | '*'): string => {
    const lines = input.split('\n');
    const escaped = marker.replace(/\*/g, '\\*');
    const openRe = new RegExp(`(^|[^*])${escaped}(?=\\S)(?!\\*)`);
    const closeStandaloneRe = new RegExp(`^\\s*${escaped}\\s*$`);
    const closeEndRe = new RegExp(`(?<!\\s)(?<!\\*)${escaped}(?=\\s|[.,;:!?)\\]}]|$)(?!\\*)`);

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      // Never treat bullet list markers (* item) as unclosed single-* italic
      if (marker === '*' && /^\s*\*\s+/.test(line)) {
        i++;
        continue;
      }

      const residual = maskBalancedInlineForMarker(line, marker);
      const openMatch = residual.match(openRe);
      if (!openMatch) {
        i++;
        continue;
      }

      // Search forward for the matching unpaired closing marker
      let closeIdx = -1;
      let closeResidual = '';
      for (let j = i + 1; j < lines.length; j++) {
        if (marker === '*' && /^\s*\*\s+/.test(lines[j])) {
          // If a bullet list starts before closing, abort multi-line italic match
          break;
        }
        const candidateResidual = maskBalancedInlineForMarker(lines[j], marker);
        if (closeStandaloneRe.test(candidateResidual) || closeEndRe.test(candidateResidual)) {
          closeIdx = j;
          closeResidual = candidateResidual;
          break;
        }
      }

      if (closeIdx === -1) {
        i++;
        continue;
      }

      // Remove only the unpaired opening marker on line i and closing marker on line closeIdx
      // (using exact indices from masked residuals), then wrap every non-empty line in [i..closeIdx].
      const origOpenIdx = residual.search(new RegExp(`${escaped}(?=\\S)(?!\\*)`));
      if (origOpenIdx !== -1) {
        lines[i] = lines[i].slice(0, origOpenIdx) + lines[i].slice(origOpenIdx + marker.length);
      }

      if (closeStandaloneRe.test(closeResidual)) {
        lines[closeIdx] = lines[closeIdx].replace(marker, '').trim() ? lines[closeIdx].replace(marker, '') : '';
      } else {
        const closeMatch = closeResidual.match(new RegExp(`(${escaped})(?=\\s|[.,;:!?)\\]}]|$)(?!\\*)`));
        if (closeMatch && typeof closeMatch.index === 'number') {
          lines[closeIdx] =
            lines[closeIdx].slice(0, closeMatch.index) +
            lines[closeIdx].slice(closeMatch.index + marker.length);
        }
      }

      for (let k = i; k <= closeIdx; k++) {
        if (lines[k].trim()) {
          lines[k] = applyMarkerToLine(lines[k], marker);
        }
      }

      i = closeIdx + 1;
    }

    return lines.join('\n');
  };

  text = normalizeMarkerBlocks(text, '***');
  text = normalizeMarkerBlocks(text, '**');
  text = normalizeMarkerBlocks(text, '*');

  return text.replace(/\u0000URL(\d+)\u0000/g, (_m, idx) => urls[Number(idx)] ?? '');
}

/**
 * Finds the matching closing delimiter (`***`, `**`, `*`, `___`, `__`, `_`) starting from `fromIdx`,
 * allowing nested single/double emphasis inside (e.g. `**bold *italic* bold**` or `**bold *italic***`).
 */
function findClosingDelimiter(
  text: string,
  fromIdx: number,
  marker: '***' | '**' | '*' | '___' | '__' | '_'
): number {
  const ch = marker[0];
  const targetLen = marker.length;
  let i = fromIdx;
  let nestedSingleOpen = false;
  let nestedDoubleOpen = false;

  while (i < text.length) {
    if (text[i] === '`') {
      const endCode = text.indexOf('`', i + 1);
      if (endCode !== -1) {
        i = endCode + 1;
        continue;
      }
    }

    if (text[i] === ch) {
      let runLen = 0;
      while (i + runLen < text.length && text[i + runLen] === ch) {
        runLen++;
      }

      const prevChar = i > 0 ? text[i - 1] : undefined;
      const nextChar = i + runLen < text.length ? text[i + runLen] : undefined;
      const prevIsSpace = !prevChar || /\s/.test(prevChar);
      const nextIsSpace = !nextChar || /\s/.test(nextChar);

      // For underscore markers, enforce word-boundary checks so snake_case isn't split
      if (ch === '_') {
        if (runLen === targetLen && !prevIsSpace && !isWordOrDigit(nextChar)) {
          return i;
        }
        i += runLen;
        continue;
      }

      if (targetLen === 3) {
        if (runLen >= 3 && !prevIsSpace) {
          return i + (runLen - 3);
        }
      } else if (targetLen === 2) {
        if (runLen === 2 && !prevIsSpace) {
          if (!nestedSingleOpen) return i;
        } else if (runLen >= 3 && !prevIsSpace) {
          // If nested *italic* is open, 1 star closes *italic* and last 2 close **bold**;
          // otherwise first 2 close **bold** and remaining stars stay for following *italic*.
          return nestedSingleOpen ? i + (runLen - 2) : i;
        } else if (runLen === 1) {
          if (!nestedSingleOpen && !nextIsSpace) {
            nestedSingleOpen = true;
          } else if (nestedSingleOpen && !prevIsSpace) {
            nestedSingleOpen = false;
          }
        }
      } else if (targetLen === 1) {
        if (runLen === 1 && !prevIsSpace && !nestedDoubleOpen) {
          return i;
        } else if (runLen >= 3 && !prevIsSpace) {
          return nestedDoubleOpen ? i + (runLen - 1) : i;
        } else if (runLen === 2) {
          if (!nestedDoubleOpen && !nextIsSpace) {
            nestedDoubleOpen = true;
          } else if (nestedDoubleOpen && !prevIsSpace) {
            nestedDoubleOpen = false;
          }
        }
      }

      i += runLen;
      continue;
    }

    i++;
  }

  return -1;
}

export function FormattedTaskDescription({ content, className = '' }: { content?: string; className?: string }) {
  if (!content || !content.trim()) {
    return <span className="text-zinc-400 italic">No description provided.</span>;
  }

  let keyCounter = 0;
  const nextKey = () => `ftd-${keyCounter++}`;

  const renderInline = (text: string): React.ReactNode[] => {
    if (!text) return [];
    const nodes: React.ReactNode[] = [];
    let buffer = '';
    let i = 0;

    const flushBuffer = () => {
      if (buffer) {
        nodes.push(buffer);
        buffer = '';
      }
    };

    while (i < text.length) {
      // 1. Bare HTTP/HTTPS links (protect underscores/asterisks inside URLs)
      if ((text[i] === 'h' || text[i] === 'H') && /^https?:\/\//i.test(text.slice(i, i + 8))) {
        const prevChar = i > 0 ? text[i - 1] : undefined;
        if (!prevChar || /[\s([{"'<]/.test(prevChar)) {
          const urlMatch = text.slice(i).match(URL_REGEX);
          if (urlMatch) {
            const { url, trailing } = trimUrlTrailingPunctuation(urlMatch[0]);
            if (url.length > 8) {
              flushBuffer();
              nodes.push(
                <a
                  key={nextKey()}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 dark:text-sky-400 hover:underline font-medium break-all"
                >
                  {url}
                </a>
              );
              if (trailing) buffer += trailing;
              i += urlMatch[0].length;
              continue;
            }
          }
        }
      }

      // 2. Inline code `...`
      if (text[i] === '`') {
        const closeIdx = text.indexOf('`', i + 1);
        if (closeIdx > i + 1) {
          flushBuffer();
          nodes.push(
            <code
              key={nextKey()}
              className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-[0.85em]"
            >
              {text.slice(i + 1, closeIdx)}
            </code>
          );
          i = closeIdx + 1;
          continue;
        }
      }

      // 3. Inline HTML tags (<b>, <strong>, <i>, <em>, <u>) with recursive inline parsing
      if (text[i] === '<') {
        const htmlMatch = text.slice(i).match(/^<(b|strong|i|em|u)>([\s\S]*?)<\/\1>/i);
        if (htmlMatch) {
          flushBuffer();
          const tag = htmlMatch[1].toLowerCase();
          const inner = renderInline(htmlMatch[2]);
          if (tag === 'b' || tag === 'strong') {
            nodes.push(
              <strong key={nextKey()} className="font-bold text-zinc-900 dark:text-white">
                {inner}
              </strong>
            );
          } else if (tag === 'i' || tag === 'em') {
            nodes.push(
              <em key={nextKey()} className="italic text-zinc-800 dark:text-zinc-100">
                {inner}
              </em>
            );
          } else {
            nodes.push(
              <u key={nextKey()} className="underline underline-offset-2">
                {inner}
              </u>
            );
          }
          i += htmlMatch[0].length;
          continue;
        }
      }

      // 4. Asterisk emphasis: ***bold italic***, **bold**, *italic*
      if (text[i] === '*') {
        let runLen = 0;
        while (i + runLen < text.length && text[i + runLen] === '*') {
          runLen++;
        }

        const nextChar = text[i + runLen];
        if (nextChar && !/\s/.test(nextChar)) {
          if (runLen === 3) {
            const closeIdx = findClosingDelimiter(text, i + 3, '***');
            if (closeIdx !== -1 && closeIdx > i + 3) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 3, closeIdx));
              nodes.push(
                <strong key={nextKey()} className="font-bold text-zinc-900 dark:text-white">
                  <em className="italic">{inner}</em>
                </strong>
              );
              i = closeIdx + 3;
              continue;
            }
          }

          if (runLen >= 2) {
            const closeIdx = findClosingDelimiter(text, i + 2, '**');
            if (closeIdx !== -1 && closeIdx > i + 2) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 2, closeIdx));
              nodes.push(
                <strong key={nextKey()} className="font-bold text-zinc-900 dark:text-white">
                  {inner}
                </strong>
              );
              i = closeIdx + 2;
              continue;
            }
          }

          if (runLen === 1) {
            const closeIdx = findClosingDelimiter(text, i + 1, '*');
            if (closeIdx !== -1 && closeIdx > i + 1) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 1, closeIdx));
              nodes.push(
                <em key={nextKey()} className="italic text-zinc-800 dark:text-zinc-100">
                  {inner}
                </em>
              );
              i = closeIdx + 1;
              continue;
            }
          }
        }

        // No valid emphasis match: consume run as plain characters
        buffer += text.slice(i, i + runLen);
        i += runLen;
        continue;
      }

      // 5. Underscore emphasis: ___bold italic___, __bold__, _italic_ (respecting word boundaries)
      if (text[i] === '_') {
        let runLen = 0;
        while (i + runLen < text.length && text[i + runLen] === '_') {
          runLen++;
        }
        const prevChar = i > 0 ? text[i - 1] : undefined;
        const nextChar = text[i + runLen];

        if (!isWordOrDigit(prevChar) && nextChar && !/\s/.test(nextChar)) {
          if (runLen === 3) {
            const closeIdx = findClosingDelimiter(text, i + 3, '___');
            if (closeIdx !== -1 && closeIdx > i + 3) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 3, closeIdx));
              nodes.push(
                <strong key={nextKey()} className="font-bold text-zinc-900 dark:text-white">
                  <em className="italic">{inner}</em>
                </strong>
              );
              i = closeIdx + 3;
              continue;
            }
          }

          if (runLen === 2) {
            const closeIdx = findClosingDelimiter(text, i + 2, '__');
            if (closeIdx !== -1 && closeIdx > i + 2) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 2, closeIdx));
              nodes.push(
                <strong key={nextKey()} className="font-bold text-zinc-900 dark:text-white">
                  {inner}
                </strong>
              );
              i = closeIdx + 2;
              continue;
            }
          }

          if (runLen === 1) {
            const closeIdx = findClosingDelimiter(text, i + 1, '_');
            if (closeIdx !== -1 && closeIdx > i + 1) {
              flushBuffer();
              const inner = renderInline(text.slice(i + 1, closeIdx));
              nodes.push(
                <em key={nextKey()} className="italic text-zinc-800 dark:text-zinc-100">
                  {inner}
                </em>
              );
              i = closeIdx + 1;
              continue;
            }
          }
        }

        buffer += text.slice(i, i + runLen);
        i += runLen;
        continue;
      }

      buffer += text[i];
      i++;
    }

    flushBuffer();
    return nodes;
  };

  const normalizedContent = normalizeMultilineEmphasis(content.replace(/\r\n/g, '\n'));
  const lines = normalizedContent.split('\n');
  const elements: React.ReactNode[] = [];
  let currentBullets: string[] = [];
  let currentNumbers: string[] = [];
  let currentParagraph: string[] = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      const pLines = [...currentParagraph];
      elements.push(
        <p key={`p-${elements.length}`} className="mb-2.5 last:mb-0 leading-relaxed text-zinc-600 dark:text-zinc-200">
          {pLines.map((line, lIdx) => (
            <React.Fragment key={lIdx}>
              {renderInline(line)}
              {lIdx < pLines.length - 1 && <br />}
            </React.Fragment>
          ))}
        </p>
      );
      currentParagraph = [];
    }
  };

  const flushBullets = () => {
    if (currentBullets.length > 0) {
      const items = [...currentBullets];
      elements.push(
        <ul key={`ul-${elements.length}`} className="list-disc pl-5 my-2 space-y-1 text-zinc-600 dark:text-zinc-200">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      currentBullets = [];
    }
  };

  const flushNumbers = () => {
    if (currentNumbers.length > 0) {
      const items = [...currentNumbers];
      elements.push(
        <ol key={`ol-${elements.length}`} className="list-decimal pl-5 my-2 space-y-1 text-zinc-600 dark:text-zinc-200">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      currentNumbers = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushBullets();
      flushNumbers();
      flushParagraph();
      continue;
    }

    const headingMatch = line.match(/^\s*(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushBullets();
      flushNumbers();
      flushParagraph();
      const level = headingMatch[1].length;
      const headingCls =
        level === 1
          ? 'text-base font-extrabold text-zinc-900 dark:text-white mt-3 mb-1.5 first:mt-0'
          : level === 2
          ? 'text-sm font-extrabold text-zinc-900 dark:text-white mt-2.5 mb-1 first:mt-0'
          : 'text-sm font-bold text-zinc-800 dark:text-zinc-100 mt-2 mb-1 first:mt-0';
      elements.push(
        <div key={`h-${elements.length}`} className={headingCls}>
          {renderInline(headingMatch[2])}
        </div>
      );
      continue;
    }

    const bulletMatch = line.match(/^(\s*)(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      flushNumbers();
      flushParagraph();
      currentBullets.push(bulletMatch[2]);
      continue;
    }

    const numberMatch = line.match(/^(\s*)\d+\.\s+(.+)$/);
    if (numberMatch) {
      flushBullets();
      flushParagraph();
      currentNumbers.push(numberMatch[2]);
      continue;
    }

    flushBullets();
    flushNumbers();
    currentParagraph.push(line);
  }

  flushBullets();
  flushNumbers();
  flushParagraph();

  return (
    <div className={cn("formatted-task-description whitespace-normal break-words", className)}>
      {elements}
    </div>
  );
}

export default FormattedTaskDescription;
