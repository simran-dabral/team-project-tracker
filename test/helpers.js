import express from 'express';

// Starts the API on a free port and returns a small client for it.
export async function startApi(router) {
  const app = express().use('/api', router);
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://localhost:${server.address().port}/api`;

  async function call(method, path, { token, body } = {}) {
    const isForm = body instanceof FormData;
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && !isForm && { 'Content-Type': 'application/json' }),
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  }

  async function signUp(name) {
    const { body } = await call('POST', '/auth/register', {
      body: { name, email: `${name}@example.com`, password: 'password123' },
    });
    return { token: body.token, id: body.user.id, role: body.user.role };
  }

  return { call, signUp, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}
