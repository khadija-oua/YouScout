import { api, setToken } from './client';

export async function register(email, password, displayName) {
  const data = await api.request('/identity/auth/register', {
    method: 'POST',
    auth: false,
    body: { email, password, display_name: displayName },
  });
  setToken(data.access_token);
  return data;
}

export async function login(email, password) {
  const data = await api.request('/identity/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password },
  });
  setToken(data.access_token);
  return data;
}
