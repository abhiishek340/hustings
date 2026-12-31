import {
  exportFileName,
  redactDeep,
  renderHtml,
  renderMarkdown,
  buildReport,
  fold,
  type RedactOptions,
  type SessionEvent,
} from '@hustings/core';
import { htmlToPdf } from './pdf.ts';
import { invalid } from './errors.ts';

export const FORMATS = ['md', 'html', 'json', 'pdf'] as const;
export type Format = (typeof FORMATS)[number];

export async function exportSession(
  events: SessionEvent[],
  format: string,
  redact: RedactOptions | null,
): Promise<{ body: string | Buffer; type: string; name: string }> {
  if (!(FORMATS as readonly string[]).includes(format))
    throw invalid(`Unknown format "${format}". Use ${FORMATS.join(', ')}.`);
  const used = redact ? redactDeep(events, redact) : events;
  const s = fold(used);
  const name = exportFileName(s, format);
  switch (format as Format) {
    case 'md':
      return { body: renderMarkdown(s), type: 'text/markdown; charset=utf-8', name };
    case 'html':
      return { body: renderHtml(s), type: 'text/html; charset=utf-8', name };
    // The event log is included so another installation can replay the session.
    case 'json':
      return {
        body: `${JSON.stringify({ format: 'hustings-session', version: 1, report: buildReport(s), events: used }, null, 2)}\n`,
        type: 'application/json',
        name,
      };
    case 'pdf':
      return { body: await htmlToPdf(renderHtml(s)), type: 'application/pdf', name };
  }
}
