import { getVaultDb } from '../../core/db/vaultDb';

const MAX_FONT_BYTES = 2 * 1024 * 1024;

export async function saveAndLoadCustomFont(
  file: File,
): Promise<{ name: string; ok: boolean; error?: string }> {
  if (file.size > MAX_FONT_BYTES) {
    return { name: '', ok: false, error: 'Font file exceeds 2 MB limit.' };
  }
  const buffer = await file.arrayBuffer();
  const fontName = file.name.replace(/\.(woff2|ttf)$/i, '').slice(0, 40) || 'CustomFont';

  const db = await getVaultDb();
  await db.put('custom_fonts', { id: 'user_custom_font', name: fontName, buffer });

  const face = new FontFace(fontName, buffer);
  await face.load();
  document.fonts.add(face);
  return { name: fontName, ok: true };
}

export async function loadStoredCustomFont(): Promise<string | null> {
  const db = await getVaultDb();
  const row = (await db.get('custom_fonts', 'user_custom_font')) as
    | { name: string; buffer: ArrayBuffer }
    | undefined;
  if (!row) return null;
  const face = new FontFace(row.name, row.buffer);
  await face.load();
  document.fonts.add(face);
  return row.name;
}

export async function clearStoredCustomFont(): Promise<void> {
  const db = await getVaultDb();
  await db.delete('custom_fonts', 'user_custom_font');
}
