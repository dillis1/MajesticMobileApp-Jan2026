export type InsightsBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'body'; text: string };

/**
 * Recursively unwrap a value that may have been JSON-stringified multiple times,
 * then normalise escaped newlines and return a plain string. Mirrors the web
 * app's `while (typeof rawContent === 'string') { rawContent = JSON.parse(...) }`
 * unwrap, with a safety cap and a graceful fallback when parsing fails.
 */
export function unwrapInsightsContent(input: unknown): string {
  let cur: unknown = input;
  for (let i = 0; i < 4; i++) {
    if (typeof cur !== 'string') break;
    try {
      const parsed = JSON.parse(cur);
      if (typeof parsed === 'string' || (parsed && typeof parsed === 'object')) {
        cur = parsed;
        continue;
      }
      break;
    } catch {
      break;
    }
  }
  if (typeof cur !== 'string') {
    try {
      return JSON.stringify(cur, null, 2);
    } catch {
      return String(cur ?? '');
    }
  }
  return cur.replace(/\\n/g, '\n');
}

/**
 * Split an insights/context text body into heading + body blocks so RN can
 * render them with distinct styles. Recognises:
 *   - Numbered bold headings: "1. **How your ...**"
 *   - Markdown headings: "# Title", "## Title", "### Title"
 *   - Bold-with-colon labels: "**Key finding:** ..."
 * Anything else is a body paragraph. Empty lines are dropped.
 */
export function formatInsightsText(text: string): InsightsBlock[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/);
  const blocks: InsightsBlock[] = [];
  let bodyBuffer: string[] = [];

  const flushBody = () => {
    const joined = bodyBuffer.join('\n').trim();
    if (joined) blocks.push({ kind: 'body', text: stripBold(joined) });
    bodyBuffer = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushBody();
      continue;
    }

    const numberedBold = line.match(/^\d+\.\s+\*\*(.+?)\*\*:?\s*(.*)$/);
    if (numberedBold) {
      flushBody();
      blocks.push({ kind: 'heading', text: numberedBold[1].trim() });
      if (numberedBold[2]) bodyBuffer.push(numberedBold[2].trim());
      continue;
    }

    const mdHeading = line.match(/^#{1,4}\s+(.+)$/);
    if (mdHeading) {
      flushBody();
      blocks.push({ kind: 'heading', text: stripBold(mdHeading[1]).trim() });
      continue;
    }

    const boldLabel = line.match(/^\*\*([^*]+?):\*\*\s*(.*)$/);
    if (boldLabel) {
      flushBody();
      blocks.push({ kind: 'heading', text: boldLabel[1].trim() });
      if (boldLabel[2]) bodyBuffer.push(boldLabel[2].trim());
      continue;
    }

    bodyBuffer.push(line);
  }

  flushBody();
  return blocks;
}

function stripBold(s: string): string {
  return s.replace(/\*\*/g, '');
}
