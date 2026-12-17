// Small, dependency-free CSV parser. Handles quoted fields, embedded
// commas/newlines inside quotes, and "" as an escaped quote - the common
// cases that break a naive .split(','). Not a full RFC4180 implementation,
// but covers everything a CSV exported from Excel/Sheets/Numbers produces.
export function parseCsv(text: string): string[][] {
  // Strip a UTF-8 BOM if present (Excel adds one on export).
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += char;
      i++;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (char === ',') {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (char === '\r') {
      i++;
      continue;
    }
    if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
      continue;
    }
    field += char;
    i++;
  }

  // Flush the last field/row if the file didn't end with a newline.
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop fully-blank rows (e.g. a trailing empty line).
  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}
