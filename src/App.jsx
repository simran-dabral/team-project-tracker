import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { api, getToken } from './api.js';
import { Button, Card, ErrorText, Field, Select, Shell, inputClass, useAction } from './ui.jsx';

const COLUMNS = [['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']];

function TaskForm({ task, members, onSave, onCancel }) {
  const { busy, error, run } = useAction();
  function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    run(() => onSave({ ...form, assignee: form.assignee || null }));
  }
  return (
    <Card>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Title"><input name="title" required maxLength={200} defaultValue={task?.title} className={inputClass} /></Field>
        <Field label="Description"><textarea name="description" rows={3} defaultValue={task?.description} className={inputClass} /></Field>
        <Field label="Assigned to">
          <Select name="assignee" defaultValue={task?.assignee?._id ?? ''} options={[['', 'Nobody'], ...members.map((m) => [m._id, m.name])]} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>{task ? 'Save task' : 'Add task'}</Button>
          <Button kind="plain" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

function NotesToTasks({ path, onAdd }) {
  const [notes, setNotes] = useState('');
  const [drafts, setDrafts] = useState(null);
  const { busy, error, run } = useAction();
  const change = (i, title) => setDrafts(drafts.map((d, n) => (n === i ? { ...d, title } : d)));
  const drop = (i) => setDrafts((all) => all.filter((_, n) => n !== i));

  return (
    <Card className="space-y-3">
      <Field label="Meeting notes"><textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} /></Field>
      <Button kind="plain" disabled={busy || !notes.trim()}
        onClick={() => run(async () => setDrafts((await api(`${path}/draft-tasks`, { method: 'POST', body: { notes } })).tasks))}>
        {busy ? 'Working…' : 'Draft tasks with AI'}
      </Button>
      <ErrorText>{error}</ErrorText>
      {drafts?.length === 0 && <p className="text-sm text-slate-600">No drafts left.</p>}
      {drafts?.map((d, i) => (
        <div key={i} className="space-y-2 rounded-md bg-blue-50 p-3">
          <input aria-label="Draft title" value={d.title} onChange={(e) => change(i, e.target.value)} className={inputClass} />
          <p className="text-sm">{d.description}</p>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => run(async () => { await onAdd(d); drop(i); })}>Add task</Button>
            <Button kind="plain" onClick={() => drop(i)}>Discard</Button>
          </div>
        </div>
      ))}
    </Card>
  );
}

function ProjectSettings({ project, path, onChanged }) {
  const { busy, error, run } = useAction();
  const send = (suffix, method) => (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    run(async () => { await api(path + suffix, { method, body }); if (suffix) form.reset(); await onChanged(); });
  };
  return (
    <Card className="space-y-4">
      <form onSubmit={send('', 'PATCH')} className="flex flex-wrap items-end gap-2">
        <Field label="Project name"><input name="name" required maxLength={100} defaultValue={project.name} className={inputClass} /></Field>
        <Button type="submit" kind="plain" disabled={busy}>Rename</Button>
      </form>
      <form onSubmit={send('/members', 'POST')} className="flex flex-wrap items-end gap-2">
        <Field label="Add a member by email"><input name="email" type="email" required className={inputClass} /></Field>
        <Button type="submit" kind="plain" disabled={busy}>Add member</Button>
      </form>
      <Button kind="danger" disabled={busy}
        onClick={() => confirm('Delete this project and all its tasks?') && run(async () => { await api(path, { method: 'DELETE' }); await onChanged(); })}>
        Delete project
      </Button>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function Board({ project, user, onProjectChanged }) {
  const path = `/projects/${project._id}`;
  const [tasks, setTasks] = useState([]);
  const [panel, setPanel] = useState(null); // null, 'new', 'notes', 'settings' or the task being edited
  const [over, setOver] = useState(null);
  const { error, run } = useAction();
  const load = async () => setTasks(await api(`${path}/tasks`));

  useEffect(() => {
    run(load);
    const socket = io({ auth: { token: getToken() } });
    socket.on('connect', () => socket.emit('open project', project._id));
    socket.on('project changed', () => { load().catch(() => {}); onProjectChanged(); });
    return () => socket.close();
  }, [project._id]);

  const add = async (body) => { await api(`${path}/tasks`, { method: 'POST', body }); await load(); };
  const update = async (id, body) => { await api(`${path}/tasks/${id}`, { method: 'PATCH', body }); await load(); };
  const remove = async (id) => { await api(`${path}/tasks/${id}`, { method: 'DELETE' }); await load(); };
  const toggle = (name) => setPanel(panel === name ? null : name);

  function drop(event, status) {
    event.preventDefault();
    setOver(null);
    const id = event.dataTransfer.getData('text/plain');
    if (tasks.some((t) => t._id === id && t.status !== status)) run(() => update(id, { status }));
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => toggle('new')}>New task</Button>
        <Button kind="plain" onClick={() => toggle('notes')}>Tasks from notes</Button>
        {project.owner?._id === user.id && <Button kind="plain" onClick={() => toggle('settings')}>Project settings</Button>}
        <span className="text-sm text-slate-600">Members: {project.members.map((m) => m.name).join(', ')}</span>
      </div>
      <ErrorText>{error}</ErrorText>
      {panel === 'notes' && <NotesToTasks path={path} onAdd={add} />}
      {panel === 'settings' && <ProjectSettings project={project} path={path} onChanged={onProjectChanged} />}
      {panel === 'new' && <TaskForm members={project.members} onCancel={() => setPanel(null)} onSave={async (b) => { await add(b); setPanel(null); }} />}
      {panel?._id && (
        <TaskForm key={panel._id} task={panel} members={project.members} onCancel={() => setPanel(null)}
          onSave={async (b) => { await update(panel._id, b); setPanel(null); }} />
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map(([status, label]) => (
          <section key={status} aria-label={label} onDrop={(e) => drop(e, status)}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }} onDragLeave={() => setOver(null)}
            className={`min-h-40 space-y-3 rounded-lg p-3 ${over === status ? 'bg-blue-100' : 'bg-slate-200'}`}>
            <h2 className="font-semibold">{label}</h2>
            {tasks.filter((t) => t.status === status).map((t) => (
              <article key={t._id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t._id)}
                className="cursor-grab space-y-2 rounded-md border border-slate-300 bg-white p-3">
                <h3 className="font-medium break-words">{t.title}</h3>
                {t.description && <p className="text-sm break-words whitespace-pre-wrap text-slate-700">{t.description}</p>}
                <p className="text-sm text-slate-600">{t.assignee?.name ?? 'Not assigned'}</p>
                <Select aria-label={`Move ${t.title}`} options={COLUMNS} value={t.status} onChange={(e) => run(() => update(t._id, { status: e.target.value }))} />
                <div className="flex gap-2">
                  <Button kind="plain" onClick={() => setPanel(t)}>Edit</Button>
                  <Button kind="danger" onClick={() => confirm('Delete this task?') && run(() => remove(t._id))}>Delete</Button>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function Tracker({ user }) {
  const [projects, setProjects] = useState([]);
  const [openId, setOpenId] = useState(null);
  const { busy, error, run } = useAction();
  const load = async () => setProjects(await api('/projects'));
  useEffect(() => { run(load); }, []);
  const project = projects.find((p) => p._id === openId) ?? projects[0];

  function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    run(async () => {
      const created = await api('/projects', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      await load();
      setOpenId(created._id);
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        {project && <Field label="Project"><Select options={projects.map((p) => [p._id, p.name])} value={project._id} onChange={(e) => setOpenId(e.target.value)} /></Field>}
        <form onSubmit={create} className="flex items-end gap-2">
          <Field label="New project name"><input name="name" required maxLength={100} className={inputClass} /></Field>
          <Button type="submit" kind="plain" disabled={busy}>Create</Button>
        </form>
      </div>
      <ErrorText>{error}</ErrorText>
      {project ? <Board key={project._id} project={project} user={user} onProjectChanged={() => load().catch(() => {})} />
        : <p className="text-slate-600">Create a project to start adding tasks.</p>}
    </>
  );
}

export default function App() {
  return <Shell title="Team Project Tracker">{(user) => <Tracker user={user} />}</Shell>;
}
