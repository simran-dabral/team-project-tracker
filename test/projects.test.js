import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { io } from 'socket.io-client';
import { createApp } from '../server/app.js';
import { attachSockets } from '../server/sockets.js';
import { startApi } from './helpers.js';

let api, owner, member, outsider, project, task, socketServer, notify;
const drafts = { tasks: [{ title: 'Write release notes', description: 'By Friday' }] };

before(async () => {
  await mongoose.connect(`mongodb://127.0.0.1:27017/team_project_tracker_test_${process.pid}`);
  await mongoose.connection.syncIndexes();
  const { router, userFromToken } = createApp({ ai: async () => drafts, notify: (id) => notify(id) });
  socketServer = createServer();
  notify = attachSockets(socketServer, userFromToken);
  await new Promise((resolve) => { socketServer.listen(0, resolve); });
  api = await startApi(router);
  owner = await api.signUp('owner');
  member = await api.signUp('member');
  outsider = await api.signUp('outsider');
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await api.close();
  socketServer.closeAllConnections();
  socketServer.close();
});

test('a project is created, renamed and shared by its owner', async () => {
  const created = await api.call('POST', '/projects', { ...owner, body: { name: 'Website' } });
  project = `/projects/${created.body._id}`;
  assert.equal((await api.call('GET', `${project}/tasks`, outsider)).status, 404);
  assert.equal((await api.call('POST', `${project}/members`, { ...owner, body: { email: 'nobody@example.com' } })).status, 404);
  const shared = await api.call('POST', `${project}/members`, { ...owner, body: { email: 'member@example.com' } });
  assert.equal(shared.body.members.length, 2);
  assert.equal((await api.call('PATCH', project, { ...member, body: { name: 'Mine' } })).status, 403);
  assert.equal((await api.call('PATCH', project, { ...owner, body: { name: 'New website' } })).body.name, 'New website');
});

test('members create, read, move and delete tasks', async () => {
  const add = (user, body) => api.call('POST', `${project}/tasks`, { ...user, body });
  assert.equal((await add(outsider, { title: 'x' })).status, 404);
  assert.equal((await add(member, { title: 'Design', assignee: outsider.id })).status, 400);
  const created = await add(member, { title: 'Design', assignee: owner.id });
  assert.equal(created.body.assignee.name, 'owner');
  task = `${project}/tasks/${created.body._id}`;
  assert.equal((await api.call('PATCH', task, { ...owner, body: { status: 'doing' } })).body.status, 'doing');
  assert.equal((await api.call('PATCH', task, { ...owner, body: { status: 'lost' } })).status, 400);
  assert.equal((await api.call('GET', `${project}/tasks`, member)).body.length, 1);
});

test('members get live updates and outsiders do not', async () => {
  const url = `http://localhost:${socketServer.address().port}`;
  const open = async (user) => {
    const socket = io(url, { auth: { token: user.token }, forceNew: true });
    const joined = await socket.emitWithAck('open project', project.split('/')[2]);
    return { socket, joined };
  };
  const [inside, outside] = await Promise.all([open(member), open(outsider)]);
  assert.equal(inside.joined, true);
  assert.equal(outside.joined, false);
  let leaked = false;
  outside.socket.on('project changed', () => { leaked = true; });
  const heard = new Promise((resolve) => { inside.socket.on('project changed', resolve); });
  await api.call('PATCH', task, { ...owner, body: { status: 'done' } });
  await heard;
  assert.equal(leaked, false);
  inside.socket.close();
  outside.socket.close();
});

test('AI drafts are returned without being saved', async () => {
  const res = await api.call('POST', `${project}/draft-tasks`, { ...member, body: { notes: 'Release notes by Friday' } });
  assert.deepEqual(res.body, drafts);
  assert.equal((await api.call('GET', `${project}/tasks`, member)).body.length, 1);
});

test('tasks and projects can be deleted', async () => {
  assert.equal((await api.call('DELETE', task, member)).status, 204);
  assert.equal((await api.call('DELETE', task, member)).status, 404);
  assert.equal((await api.call('DELETE', project, member)).status, 403);
  assert.equal((await api.call('DELETE', project, owner)).status, 204);
  assert.equal((await api.call('GET', '/projects', owner)).body.length, 0);
});
