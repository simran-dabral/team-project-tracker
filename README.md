# Team Project Tracker

A shared task board that updates live for everyone on the project.

## Tech stack

React.js, Tailwind CSS, Node.js, Express.js, MongoDB (Mongoose), Socket.IO, Claude API

## Features

- Create, read, update and delete projects and tasks
- Drag tasks between columns, with live updates for other members
- JWT sign-in, and projects that only their members can see
- AI turns meeting notes into draft tasks to edit before adding

## Run it

You need Node.js 22.13 or newer and MongoDB running locally.

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. Create a second account in another browser and add it to a project to see live updates.

The AI feature is optional. To turn it on, set `ANTHROPIC_API_KEY` in `.env`. Everything else works without it.

For a production build, run `npm run build` and then `npm start`.

## Tests

```bash
npm test
```

The tests call the real API routes and database, and replace the AI with a fixed answer.

## Main API routes

| Method | Route | Use |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | Create an account, sign in |
| GET, POST | /api/projects | List, create |
| PATCH, DELETE | /api/projects/:id | Rename, delete |
| POST | /api/projects/:id/members | Add a member |
| GET, POST | /api/projects/:id/tasks | List, create |
| PATCH, DELETE | /api/projects/:id/tasks/:taskId | Update, delete |
| POST | /api/projects/:id/draft-tasks | AI drafts from notes |
