/**
 * Formula-injection sanitizer for CSV and Excel exports.
 * Prefixes any string cell starting with =, +, -, @, \t, or \r with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number | boolean {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return '';
  const str = String(value);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

/** Formats a single CSV row with formula-injection protection and RFC 4180 quoting. */
export function formatSafeCsvRow(cells: unknown[]): string {
  return cells
    .map((cell) => {
      const safe = String(sanitizeSpreadsheetCell(cell));
      if (/[",\n\r]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
      }
      return safe;
    })
    .join(',');
}

/**
 * Normalizes text for standard jsPDF Latin-1 fonts:
 * maps Indian Rupee symbol to "Rs. ", replaces smart punctuation, and strips emojis/non-Latin1 glyphs.
 */
export function pdfSafeText(input: string): string {
  return input
    .replace(/₹\s*/g, 'Rs. ')
    .replace(/[•·]/g, ' - ')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
