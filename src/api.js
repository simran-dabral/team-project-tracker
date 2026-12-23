const KEY = 'team_project_tracker_token';

export const getToken = () => localStorage.getItem(KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(KEY, token) : localStorage.removeItem(KEY);

export async function api(path, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
      ...(body && !isForm && { 'Content-Type': 'application/json' }),
    },
    body: isForm ? body : body && JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
