import { supabase } from './supabase';

const BUCKET = 'floor-plans';

function parseDataUrl(dataUrl: string): { mime: string; ext: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (!match) return null;

  const mime = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const subtype = mime.split('/')[1]?.toLowerCase() ?? 'png';
  const ext = subtype === 'jpeg' ? 'jpg' : subtype;

  return { mime, ext, bytes };
}

export function isDataUrl(value: string): boolean {
  return value.startsWith('data:image/');
}

export async function uploadFloorImage(
  companyId: string,
  floorId: string,
  imageSource: string,
): Promise<string> {
  if (!isDataUrl(imageSource)) {
    return imageSource;
  }

  const parsed = parseDataUrl(imageSource);
  if (!parsed) {
    throw new Error('Invalid floor image data');
  }

  const path = `${companyId}/${floorId}.${parsed.ext}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, parsed.bytes, { upsert: true, contentType: parsed.mime });

  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function deleteFloorImage(companyId: string, floorId: string): Promise<void> {
  const { data: files } = await supabase.storage
    .from(BUCKET)
    .list(companyId, { search: floorId });

  if (!files?.length) return;

  const paths = files
    .filter((f) => f.name.startsWith(floorId))
    .map((f) => `${companyId}/${f.name}`);

  if (paths.length > 0) {
    await supabase.storage.from(BUCKET).remove(paths);
  }
}
