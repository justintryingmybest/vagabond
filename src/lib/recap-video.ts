/** The route video is recorded in the browser for now (see recap-video.web.ts). */
import type { Trip } from './types';

export type VideoInput = {
  trip: Trip;
  handle: string;
  link: string;
  photos: Blob[];
  voiceOver: boolean;
  onProgress?: (fraction: number) => void;
};
export type VideoResult = { blob: Blob; ext: 'mp4' | 'webm'; seconds: number };

export const MAX_VIDEO_PHOTOS = 6;
export const videoSupported = false;

export async function renderRouteVideo(_input: VideoInput): Promise<VideoResult | null> {
  return null;
}

export async function shareVideo(_result: VideoResult, _filename: string): Promise<string> {
  return 'Sharing videos is coming to the iPhone app.';
}
