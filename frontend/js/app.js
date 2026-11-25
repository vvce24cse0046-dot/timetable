// Use the same server when served by Express; point to port 5000 when using VS Code Live Server (port 5500).
const API_BASE = (location.port === '5500') ? 'http://localhost:5000' : '';

async function api(path, options = {}) {
  const res = await fetch(API_BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('Request failed: ' + res.status));
  return data;
}

async function loadState() {
  try {
    state = await api('/api/state');
  } catch (e) {
    console.error(e);
    alert('Could not reach the server. Is the backend running (npm run dev)?');
    state = defaultState();
  }
}

async function doSave() {
  try {
    await api('/api/state', { method: 'PUT', body: JSON.stringify(state) });
    flashSaved();
  } catch (e) { console.error('Save failed', e); }
}