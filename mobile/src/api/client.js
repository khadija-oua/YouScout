// Base URL of the YouScout API gateway (Traefik).
// IMPORTANT: 'localhost' will NOT reach your machine from a phone or emulator.
//  - Android emulator:  http://10.0.2.2:8080
//  - iOS simulator:     http://localhost:8080
//  - Physical device:   http://<YOUR_COMPUTER_LAN_IP>:8080  (e.g. http://192.168.1.20:8080)
export const API_BASE = 'https://stoneware-oblong-chaste.ngrok-free.dev';

let authToken = null;
export function setToken(token) {
  authToken = token;
}
export function getToken() {
  return authToken;
}

async function request(path, { method = 'GET', body, auth = true, raw = false } = {}) {
  const headers = {};
  headers['ngrok-skip-browser-warning'] = 'true';
  if (body && !raw) headers['Content-Type'] = 'application/json';
  if (auth && authToken) headers['Authorization'] = `Bearer ${authToken}`;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`${response.status} ${response.statusText} — ${text}`);
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') || '';
  return contentType.includes('application/json') ? response.json() : response.text();
}

export const api = { request };
