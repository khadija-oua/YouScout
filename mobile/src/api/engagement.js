import { api } from './client';

export const getFeed = () => api.request('/engagement/feed');
export const likeVideo = (id) => api.request(`/engagement/videos/${id}/likes`, { method: 'POST' });
export const addComment = (id, text) =>
  api.request(`/engagement/videos/${id}/comments`, { method: 'POST', body: { text } });
export const getComments = (id) => api.request(`/engagement/videos/${id}/comments`, { auth: false });
