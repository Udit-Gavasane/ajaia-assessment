// Every call to the server goes through here, so errors always arrive as a readable message.
async function call(path, options = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...options });
  } catch {
    throw new Error('The server cannot be reached.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'The server did not answer as expected.');
  return data;
}

export const listItems = () => call('/items');
export const addItem = (title) => call('/items', { method: 'POST', body: JSON.stringify({ title }) });
export const setDone = (id, done) => call(`/items/${id}`, { method: 'PATCH', body: JSON.stringify({ done }) });
export const removeItem = (id) => call(`/items/${id}`, { method: 'DELETE' });
