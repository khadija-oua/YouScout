import { api } from './client';

// Current authenticated user's profile.
export const getMe = () => api.request('/identity/users/me');

// Update the current user's profile (e.g. { display_name }).
export const updateProfile = (body) =>
  api.request('/identity/users/me', { method: 'PATCH', body });
