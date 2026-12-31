const MAX_ROWS = 2000;

/** RFC 4180, plus semicolon and tab separators. */
function parse(text: string): string[][] {
  const first = text.slice(0, text.search(/\r?\n|$/));
  const separator = [',', ';', '\t'].reduce((a, b) =>
    first.split(b).length > first.split(a).length ? b : a,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows
    .map((r) => r.map((v) => v.replace(/\s+/g, ' ').trim()))
    .filter((r) => r.some(Boolean));
}

/** One line per row with its column names, so that a passage still makes sense on its own. */
export function renderCsv(text: string): string {
  const [header, ...rows] = parse(text);
  if (!header) return '';
  const names = header.map((h, i) => h || `Column ${i + 1}`);
  const lines = rows.slice(0, MAX_ROWS).map((row, i) => {
    const cells = row.flatMap((v, c) => (v ? [`${names[c] ?? `Column ${c + 1}`}: ${v}`] : []));
    return `Row ${i + 1}. ${cells.join('; ')}`;
  });
  if (rows.length > MAX_ROWS)
    lines.push(
      `[${rows.length - MAX_ROWS} more rows were left out; only the first ${MAX_ROWS} were read.]`,
    );
  return [`Columns: ${names.join(', ')} (${rows.length} rows)`, ...lines].join('\n');
}
