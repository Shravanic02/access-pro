# AccessPro 360 — Smart User Management & Role-Based Access Control System

AccessPro 360 is an enterprise MERN-stack web application built with **MongoDB Atlas**, **Mongoose**, **Express.js**, **React**, **Tailwind CSS**, **Recharts**, and **JWT + bcrypt** authentication.

---

## Architecture Overview

```
server.ts                     # Express + Vite/static entry point (port 3000)
server/
  app.ts                      # Helmet, dynamic CORS, CSRF header check, rate limiters, API router
  config/
    db.ts                     # MongoDB Atlas Mongoose connection manager
    env.ts                    # Environment variables & in-memory JWT fallback keys
  models/                     # User, Role, Permission, Task, AuditLog, Notification, RefreshToken
  middleware/                 # auth (JWT + suspension + RBAC), sanitize (NoSQL), rateLimiters, errorHandler
  controllers/                # authController, userController, roleController, taskController, analyticsController, auditController
  routes/                     # REST endpoints under /api/*
  services/                   # auditService (with secret redaction) & notification creation
  validators/                 # express-validator request validation rules
  utils/                      # bcrypt/JWT/cookie helpers & RBAC bootstrapper
  scripts/seed.ts             # Database initialization & optional demo data seeder
src/
  context/                    # AuthContext (in-memory JWT session), ToastContext
  layouts/                    # DashboardLayout (dark navy collapsible sidebar + top bar)
  pages/                      # AuthPage, AdminDashboard, UserManagementPage, RolesPermissionsPage,
                              # ManagerDashboard, ManagerTeamPage, UserDashboard, TasksPage, AuditLogsPage, ProfilePage
  routes/ProtectedRoute.tsx   # Role & permission frontend route guard
  services/api.ts             # Axios instance with single-flight refresh rotation interceptor
```

---

## Database Setup (Local Embedded MongoDB & MongoDB Atlas)

### Zero-Config Local Workspace Mode (Default in Development)
When `MONGODB_URI` is not set in development, AccessPro 360 automatically launches a real local `mongod` instance (via `mongodb-memory-server`) backed by WiredTiger disk storage in `./.mongodb-data/` and initializes default RBAC roles and permissions on startup. You can immediately claim your initial Administrator account directly from the first-run web UI.

### MongoDB Atlas (Cloud / Production)
1. Create a free or dedicated cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allowlist your deployment IP (or `0.0.0.0/0` for cloud deployments).
3. Copy your SRV connection string and configure `MONGODB_URI` in your environment or AI Studio Secrets panel:
   ```env
   MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/accesspro360?retryWrites=true&w=majority"
   ```
4. Optionally run `npm run seed` against your Atlas URI (or let the server auto-initialize roles and claim your first Admin in the UI).
   > **Security Note:** No hardcoded administrator password is created by default. If `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` are not set during seeding, open the web UI to claim the initial Administrator account securely on first run.

---

## Installation & Local Development

```bash
npm install
cp .env.example .env
# Edit .env and set MONGODB_URI
npm run seed
npm run dev
```

The server listens on `http://localhost:3000`.

### Production Build & Start

```bash
npm run build
NODE_ENV=production npm start
```

---

## REST API Documentation

### System
- `GET /api/health` — Reports API and MongoDB Atlas connection state.

### Authentication (`/api/auth`)
- `GET /api/auth/bootstrap-status` — Checks whether an initial administrator still needs to be claimed.
- `POST /api/auth/claim-admin` — Atomically creates the first Administrator account (locked once any admin exists).
- `POST /api/auth/register` — Registers a new user with the standard `USER` role.
- `POST /api/auth/login` — Authenticates credentials, enforces account lockouts & suspension checks, issues in-memory JWT + `HttpOnly` refresh cookie.
- `POST /api/auth/refresh` — Rotates the `HttpOnly` refresh token and returns a fresh short-lived access JWT.
- `POST /api/auth/logout` — Revokes refresh token, clears cookie, and writes an audit log entry.
- `POST /api/auth/forgot-password` — Records a hashed 15-minute password reset token and audit event.
- `POST /api/auth/reset-password` — Verifies reset token, updates bcrypt hash, and invalidates prior sessions.
- `GET /api/auth/me` — Returns authenticated user profile, role, and effective permissions.
- `PUT /api/auth/me` — Updates the signed-in user's own profile fields.
- `POST /api/auth/change-password` — Verifies current password and rotates credentials.
- `GET /api/auth/notifications` — Fetches personal notifications.
- `PATCH /api/auth/notifications/:id/read` — Marks notification(s) as read.
- `GET /api/auth/my-activity` — Fetches the signed-in user's audit history.

### User Management (`/api/users`)
- `GET /api/users` *(Admin, `users.view`)* — Paginated directory with search, role filter, status filter, and sorting.
- `POST /api/users` *(Admin, `users.create`)* — Creates a user account with role and optional manager assignment.
- `GET /api/users/:id` *(Admin, `users.view`)* — Fetches a single user record.
- `PUT /api/users/:id` *(Admin, `users.update`)* — Updates user details and manager assignment.
- `DELETE /api/users/:id` *(Admin, `users.delete`)* — Permanently deletes a user (with sole-admin & self-delete protection).
- `PATCH /api/users/:id/role` *(Admin, `users.assign_role`)* — Changes user role with privilege escalation guards.
- `PATCH /api/users/:id/status` *(Admin, `users.suspend`)* — Suspends or reactivates an account and revokes active tokens.
- `POST /api/users/:id/reset-token` *(Admin, `users.update`)* — Generates a one-time 15-minute reset token.
- `GET /api/users/managers` *(Admin/Manager)* — Lists active managers.
- `GET /api/users/my-team` *(Admin/Manager)* — Lists direct reports assigned to the current manager.

### Roles & Permissions (`/api/roles`, `/api/permissions`)
- `GET /api/roles` *(Admin, `settings.manage`)* — Lists all roles with populated permissions and user counts.
- `POST /api/roles` *(Admin, `settings.manage`)* — Creates a custom role.
- `PUT /api/roles/:id` *(Admin, `settings.manage`)* — Updates role metadata.
- `GET /api/permissions` *(Admin, `settings.manage`)* — Lists all system permissions grouped by category.
- `PUT /api/roles/:id/permissions` *(Admin, `settings.manage`)* — Updates role permission matrix with escalation guards.

### Tasks (`/api/tasks`)
- `GET /api/tasks` — Role-scoped task list (Admin: all, Manager: team tasks, User: assigned tasks).
- `POST /api/tasks` *(Admin/Manager, `tasks.create` + `tasks.assign`)* — Creates and assigns a task (Managers restricted to their team).
- `PUT /api/tasks/:id` *(Admin/Manager, `tasks.update`)* — Updates task fields within team scope.
- `PATCH /api/tasks/:id/status` *(Authenticated, `tasks.update`)* — Updates task status, progress percentage, and notes.
- `DELETE /api/tasks/:id` *(Admin/Manager)* — Deletes a task within team scope.

### Analytics & Audit Logs
- `GET /api/analytics/overview` *(Admin, `analytics.view`)* — System KPIs, recent users, and recent audit events.
- `GET /api/analytics/users` *(Admin, `analytics.view`)* — Monthly growth trends and account status breakdown.
- `GET /api/analytics/roles` *(Admin, `analytics.view`)* — User counts per role.
- `GET /api/analytics/team` *(Manager/Admin, `analytics.view`)* — Team workload and member performance charts.
- `GET /api/analytics/personal` *(Authenticated)* — Personal task completion summary.
- `GET /api/audit-logs` *(Admin, `audit.view`)* — Paginated, filterable security and operational audit log.
