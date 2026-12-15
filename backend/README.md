# Tusk Backend

Simple Express + MongoDB backend for Tusk.

## Setup

1. Open the `backend` folder.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` and `JWT_SECRET`.
4. Install packages:

```bash
npm install
```

5. Start the server:

```bash
npm run dev
```

The API runs on `http://localhost:5000` by default.

## Main API routes

- `POST /api/auth/register` - create developer or client account
- `POST /api/auth/login` - sign in
- `GET /api/auth/me` - get current user (needs token)
- `GET /api/projects` - list developer projects
- `POST /api/projects` - create project
- `GET /api/projects/:id` - get one project
- `PATCH /api/projects/:id` - update project / sharing
- `DELETE /api/projects/:id` - delete project
- `POST /api/projects/:id/milestones` - add milestone
- `PATCH /api/projects/:id/milestones/:milestoneId/toggle` - toggle milestone
- `DELETE /api/projects/:id/milestones/:milestoneId` - remove milestone
- `GET /api/tasks?projectId=` - list tasks
- `POST /api/tasks` - create task
- `POST /api/tasks/bulk` - create many tasks for one milestone
- `PATCH /api/tasks/:id` - update task
- `DELETE /api/tasks/:id` - delete task
- `GET /api/updates?projectId=` - list updates
- `POST /api/updates` - create update
- `PATCH /api/updates/:id` - update update
- `DELETE /api/updates/:id` - delete update
- `GET /api/messages/:projectId` - list project messages (developer)
- `POST /api/messages/:projectId` - send developer message
- `GET /api/client/:token` - get shared project data for client
- `POST /api/client/:token/messages` - client sends message
- `POST /api/bugs` - create bug report
- `GET /api/bugs` - admin list bug reports
- `PATCH /api/bugs/:id` - admin update bug report

## Notes

- Auth uses JWT (`Authorization: Bearer <token>`).
- MongoDB is required.
- This is a starter backend for the current Tusk frontend.
