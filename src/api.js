// Every call to the server goes through here, so errors always arrive as a readable message.
async function call(method, path, body) {
  const isForm = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: isForm || body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: isForm || body === undefined ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error('The server cannot be reached.'); // no status: worth another try
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || 'The server did not answer as expected.'), { status: res.status, data });
  return data;
}

export const listDemoPeople = () => call('GET', '/users');
export const createAccount = (fields) => call('POST', '/users', fields);
export const listTeammates = () => call('GET', '/people');
export const currentUser = () => call('GET', '/session');
export const signIn = (email, password) => call('POST', '/session', { email, password });
export const signOut = () => call('DELETE', '/session');

export const listDocuments = () => call('GET', '/documents');
export const createDocument = (fields = {}) => call('POST', '/documents', fields);
export const openDocument = (id, since) => call('GET', `/documents/${id}${since ? `?since=${since}` : ''}`);
export const saveDocument = (id, fields) => call('PATCH', `/documents/${id}`, fields);
export const deleteDocument = (id) => call('DELETE', `/documents/${id}`);
// existing: what to do if the user already has this file, 'replace' or 'copy'
export const importFile = (file, existing) => {
  const form = new FormData();
  form.append('file', file);
  return call('POST', `/documents/import${existing ? `?existing=${existing}` : ''}`, form);
};

export const share = (id, email, role) => call('PUT', `/documents/${id}/shares`, { email, role });
export const unshare = (id, userId) => call('DELETE', `/documents/${id}/shares/${userId}`);
