import "server-only";
import { getSupabaseAdmin, type MediaAsset } from "@/lib/supabase";
import { ALLOWED_ATTACHMENT_TYPES, ATTACHMENTS_BUCKET, MAX_FILE_BYTES } from "@/lib/media";

/** Why a file can't be saved, or null if it can. */
export function mediaProblem(type: string, size: number): string | null {
  if (!(ALLOWED_ATTACHMENT_TYPES as readonly string[]).includes(type)) {
    return `Unsupported file type "${type || "unknown"}" — use JPEG, PNG, WebP, PDF, or Word docs`;
  }
  if (size > MAX_FILE_BYTES) {
    return `File is too large (${(size / (1024 * 1024)).toFixed(1)}MB) — max 8MB per file`;
  }
  return null;
}

/**
 * Stores a file and adds it to the user's Cloud. The bucket is private with no
 * storage policies, so this uses the service-role client: callers must pass the
 * id of the signed-in user, never one from the request.
 */
export async function saveMedia(
  userId: string,
  file: { name: string; type: string; bytes: ArrayBuffer }
): Promise<MediaAsset> {
  const supabase = getSupabaseAdmin();
  const storagePath = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  const { error: uploadError } = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .upload(storagePath, file.bytes, { contentType: file.type, upsert: false });
  if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      user_id: userId,
      file_name: file.name,
      storage_path: storagePath,
      content_type: file.type,
      size_bytes: file.bytes.byteLength,
    })
    .select()
    .single();
  if (error) {
    await supabase.storage.from(ATTACHMENTS_BUCKET).remove([storagePath]);
    throw new Error(`Failed to save upload: ${error.message}`);
  }
  return data;
}
