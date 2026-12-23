import { Server } from 'socket.io';
import { Project } from './models.js';

// Lets members listen to a project, and returns a function that announces a change to it.
export function attachSockets(httpServer, userFromToken) {
  const io = new Server(httpServer);

  io.use(async (socket, next) => {
    const user = await userFromToken(socket.handshake.auth.token);
    if (!user) return next(new Error('Please sign in'));
    socket.data.userId = user.id;
    next();
  });

  io.on('connection', (socket) => {
    socket.on('open project', async (projectId, done) => {
      const isMember = await Project.exists({ _id: String(projectId), members: socket.data.userId }).catch(() => null);
      for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
      if (isMember) socket.join(String(projectId));
      if (typeof done === 'function') done(Boolean(isMember));
    });
  });

  return (projectId) => io.to(String(projectId)).emit('project changed');
}
