import { describe, expect, it } from 'vitest';
import { formatSafeCsvRow, pdfSafeText, sanitizeSpreadsheetCell } from '../exportSanitizers';

describe('exportSanitizers', () => {
  it('neutralizes formula injection prefixes for spreadsheets', () => {
    expect(sanitizeSpreadsheetCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeSpreadsheetCell('+1+1')).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell('-2+3')).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell('\tcmd')).toBe("'\tcmd");
    expect(sanitizeSpreadsheetCell('\rcmd')).toBe("'\rcmd");
    expect(sanitizeSpreadsheetCell('Normal text')).toBe('Normal text');
    expect(sanitizeSpreadsheetCell(42)).toBe(42);
    expect(sanitizeSpreadsheetCell(Number.NaN)).toBe(0);
  });

  it('quotes CSV values safely after neutralizing formulas', () => {
    expect(formatSafeCsvRow(['=1+1', 'Hello, "World"', 10])).toBe('\'=1+1,"Hello, ""World""",10');
  });

  it('converts rupee symbols and strips unsupported emojis for jsPDF', () => {
    expect(pdfSafeText('₹500 🎯')).toBe('Rs. 500');
    expect(pdfSafeText('Focus • 2h — Great 🚀')).toBe('Focus - 2h - Great');
  });
});
