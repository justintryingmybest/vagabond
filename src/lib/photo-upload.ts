/**
 * Uploading travelers' photos of what they ordered. Every photo is redrawn
 * on the device (src/lib/photo-pick.ts), then stripped of all metadata
 * (src/lib/jpeg-clean.ts), checked again, and only then uploaded, into the
 * traveler's own folder of the stop-photos bucket under a random name
 * (migration 0009). Trips save the result as "upload/<user id>/<photo id>.jpg".
 */
import { randomUUID } from 'expo-crypto';

import { hasNoMetadata, stripJpegMetadata } from './jpeg-clean';
import { uploadPath, uploadRef } from './photos';
import { supabase } from './supabase';

const BUCKET = 'stop-photos';
/** Same as the bucket's limit in migration 0009. */
export const PHOTO_MAX_BYTES = 1_572_864;

/** Whether this build can upload photos at all (it needs accounts). */
export const canUploadPhotos = () => !!supabase;

/** Uploads one JPEG for the signed-in traveler. Returns the entry to save on the stop. Throws with a message to show. */
export async function uploadStopPhoto(jpeg: Uint8Array): Promise<string> {
  if (!supabase) throw new Error('Photo uploads need an account.');
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) throw new Error('Sign in to add photos.');
  let clean: Uint8Array;
  try {
    clean = stripJpegMetadata(jpeg);
  } catch {
    throw new Error('Couldn’t read that photo. Try another one.');
  }
  // Never upload something that still has metadata in it.
  if (!hasNoMetadata(clean)) throw new Error('Couldn’t remove the photo’s details. Try another one.');
  if (clean.length > PHOTO_MAX_BYTES) throw new Error('That photo is too big.');
  const path = `${uid}/${randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, clean.slice().buffer, {
    contentType: 'image/jpeg',
    upsert: false,
    cacheControl: '31536000',
  });
  if (error) {
    throw new Error(/quota|row-level/i.test(error.message) ? 'You’ve added a lot of photos today. Try again tomorrow.' : 'Upload failed. Try again.');
  }
  return uploadRef(path);
}

/**
 * Deletes uploaded photos the traveler added and then dropped before saving.
 * Saved photos are kept even if later removed, since forks of a published
 * trip may still show them. Best effort.
 */
export async function discardStopPhotos(refs: string[]): Promise<void> {
  const paths = refs.map(uploadPath).filter((p): p is string => !!p);
  if (!supabase || !paths.length) return;
  await supabase.storage.from(BUCKET).remove(paths);
}

/** Deletes every photo the signed-in traveler uploaded. Used when they delete their account. Best effort. */
export async function deleteAllMyPhotos(): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return;
  for (let round = 0; round < 20; round++) {
    const { data: files, error } = await supabase.storage.from(BUCKET).list(uid, { limit: 100 });
    if (error || !files?.length) return;
    const { error: delError } = await supabase.storage.from(BUCKET).remove(files.map((f) => `${uid}/${f.name}`));
    if (delError) return;
  }
}
