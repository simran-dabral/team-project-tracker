import { existsSync } from 'node:fs';
import express from 'express';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { attachSockets } from './sockets.js';

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/team_project_tracker');
const app = express();
const server = createServer(app);
let notify = () => {};
const { router, userFromToken } = createApp({ notify: (projectId) => notify(projectId) });
app.use('/api', router);
notify = attachSockets(server, userFromToken);
if (existsSync('dist')) app.use(express.static('dist'));

const port = process.env.PORT || 4003;
server.listen(port, () => console.log(`Server running on http://localhost:${port}`));
