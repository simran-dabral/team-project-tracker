import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';

export const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-blue-600';

export function Button({ kind = 'primary', className = '', ...props }) {
  const look = {
    primary: 'bg-blue-700 text-white hover:bg-blue-800',
    plain: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
    danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  }[kind];
  return (
    <button
      type="button"
      className={`rounded-md px-3 py-2 text-sm font-medium disabled:opacity-50 ${look} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, children }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function Select({ options, className = '', ...props }) {
  return (
    <select className={`${inputClass} ${className}`} {...props}>
      {options.map((o) => {
        const [value, label] = Array.isArray(o) ? o : [o, o];
        return <option key={value} value={value}>{label}</option>;
      })}
    </select>
  );
}

export const Card = ({ className = '', ...props }) => (
  <section className={`rounded-lg border border-slate-200 bg-white p-4 ${className}`} {...props} />
);

export const ErrorText = ({ children }) =>
  children ? <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{children}</p> : null;

// Runs an async action while tracking its busy and error state.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action) {
    setBusy(true);
    setError('');
    try {
      return await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function SignIn({ title, onUser }) {
  const [creating, setCreating] = useState(false);
  const { busy, error, run } = useAction();

  function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => {
      const { token, user } = await api(creating ? '/auth/register' : '/auth/login', { method: 'POST', body });
      setToken(token);
      onUser(user);
    });
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          {creating && <Field label="Name"><input name="name" required className={inputClass} /></Field>}
          <Field label="Email"><input name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
          <Field label="Password">
            <input name="password" type="password" required minLength={8} className={inputClass}
              autoComplete={creating ? 'new-password' : 'current-password'} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy} className="w-full">{creating ? 'Create account' : 'Sign in'}</Button>
        </form>
      </Card>
      <button type="button" className="mt-4 text-sm text-blue-700 underline" onClick={() => setCreating(!creating)}>
        {creating ? 'I already have an account' : 'Create a new account'}
      </button>
    </main>
  );
}

// Shows the sign-in form until there is a user, then the page itself.
export function Shell({ title, children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me').then(setUser, () => setToken(null)).finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  if (!user) return <SignIn title={title} onUser={setUser} />;
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h1 className="text-lg font-semibold">{title}</h1>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span>{user.name} ({user.role})</span>
            <Button kind="plain" onClick={() => { setToken(null); setUser(null); }}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">{children(user)}</main>
    </>
  );
}
