import { api } from './client';

export function createVideo({ description, hashtags, skills }) {
  return api.request('/video/videos', {
    method: 'POST',
    body: { description, hashtags, skills },
  });
}

// PUT the file bytes straight to the presigned object-storage URL (bypasses the gateway).
export async function uploadBytes(uploadUrl, fileUri) {
  const blob = await (await fetch(fileUri)).blob();
  const res = await fetch(uploadUrl, { method: 'PUT', body: blob });
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
}

export function completeUpload(videoId) {
  return api.request(`/video/videos/${videoId}/complete`, { method: 'POST' });
}

export function getVideo(videoId) {
  return api.request(`/video/videos/${videoId}`, { auth: false });
}

// All videos owned by a given user (used by the Profile screen).
export function getUserVideos(userId) {
  return api.request(`/video/users/${userId}/videos`, { auth: false });
}
