import { ZodError } from 'zod';

export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

export function notFound(req, res) {
  res.status(404).json({ error: 'Not found' });
}

// Express recognises error handlers by their four arguments.
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const [issue] = err.issues;
    const field = issue.path.join('.');
    return res.status(400).json({ error: field ? `${field}: ${issue.message}` : issue.message });
  }
  if (err.name === 'CastError') return res.status(404).json({ error: 'Not found' });
  if (err.name === 'MulterError') return res.status(400).json({ error: err.message });
  const status = err.status ?? 500;
  if (status >= 500 && !err.expose) console.error(err);
  res.status(status).json({ error: status < 500 || err.expose ? err.message : 'Something went wrong' });
}
