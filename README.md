# SaaSFlow — Multi-Tenant SaaS Management Platform

SaaSFlow is a full-stack workspace and delivery-management platform built to demonstrate practical SaaS engineering: tenant isolation, authentication, role-based authorization, invitations, project/task workflows, notifications, analytics, audit history and subscription integration.

> **Project status:** portfolio-ready development build with production-oriented configuration. It is not represented as a fully launched commercial SaaS. Live deployment, SMTP delivery, Stripe test/live flows, operational monitoring and security review require environment-specific setup and verification.

## Product problem and solution

Small and growing teams often use disconnected tools to manage organizations, access, project delivery and subscriptions. SaaSFlow provides a single multi-tenant application where each organization manages its people, projects and tasks while the backend enforces organization boundaries and role permissions.

## Feature set

### 1. Identity and authentication
- Custom Django user model using unique email as the login identifier.
- Registration with password confirmation and Django password validators.
- JWT access/refresh authentication, short-lived access tokens and refresh rotation/blacklisting.
- Profile updates and authenticated password change.
- Registration and login throttling.

### 2. Multi-tenant organizations
- Users can create and belong to multiple organizations.
- Organization owner, admin, manager and member roles.
- Membership-based organization query scoping on every organization API.
- Owner-only organization deletion; protected owner membership.
- Organization activity events and dashboard summaries.

**Isolation rule:** a request must first resolve the organization and verify that the authenticated user has a membership. Projects, tasks, invitations, notifications, billing and analytics are then queried through that organization. Frontend visibility is not treated as an authorization boundary.

### 3. Team and invitation workflow
- Invite an email address with admin, manager or member role.
- Seven-day expiring invitation token, duplicate-active-invitation prevention and revocation.
- Invitation email is sent through Django's configured email backend (console output by default in local development; SMTP can be configured).
- Authorized administrators can copy/share invitation links.
- Invitee must authenticate using the invited email address before acceptance.
- Invitation token is not exposed to ordinary members in the invitation listing response.

### 4. Departments, projects and tasks
- Create organization departments and associate projects with departments.
- Create projects with description, status, owner and due date.
- Create tasks under an organization project.
- Task statuses: To do, In progress, Blocked and Done.
- Task priorities: Low, Medium, High and Urgent.
- Assign tasks only to existing members of the same organization.
- Set due dates; task completion timestamp is maintained when status changes to Done.
- Owner/admin/manager can create projects; members can work on tasks assigned to them or created by them.
- Deleting a project cascades to its tasks.

### 5. Notifications and audit trail
- In-app notification created when a task is assigned to another member.
- User-scoped notification inbox and mark-as-read endpoint.
- Organization activity history for key workspace, invitation, membership, project and task changes.

### 6. Analytics and CSV export
- Project/task totals, completed tasks and overdue-task count.
- Task status and project status breakdowns.
- Authenticated CSV export of task, project, assignee, status, priority and due date.

### 7. Subscription and payment integration
- Free, Pro and Enterprise plan catalogue.
- Stripe Checkout session creation when server-side Stripe secret and configured Price IDs are available.
- Stripe webhook signature verification and event-ID idempotency record.
- Subscription state synchronization for checkout completion and subscription updates/deletion.
- Development-only manual plan selection when Stripe is not configured. Paid plan changes cannot be manually granted in production.

No real payment is processed unless Stripe credentials, recurring prices and webhook endpoint are configured and verified in Stripe test mode.

### 8. Operations and API documentation
- Django REST Framework APIs under `/api/v1/`.
- OpenAPI schema and Swagger UI.
- Liveness and database-readiness endpoints.
- PostgreSQL-ready settings, WhiteNoise static files, Gunicorn and Docker Compose configuration.
- Production settings enforce a non-default secret, PostgreSQL, HTTPS redirect, secure cookies, HSTS and host configuration.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 6, Lucide React |
| Backend | Python, Django 5.2, Django REST Framework |
| Authentication | SimpleJWT with token blacklist |
| Database | SQLite for local development; PostgreSQL for deployment |
| API docs | drf-spectacular / Swagger UI |
| Email | Django email backend; console locally, SMTP configurable |
| Payments | Stripe Checkout and signed webhooks |
| Static/proxy | WhiteNoise and Nginx |
| Containers | Docker Compose |

## Architecture

```mermaid
flowchart TB
    U[Browser / React + Vite] -->|HTTPS / JSON + JWT| N[Nginx reverse proxy]
    N -->|/api/*| D[Django REST Framework]
    N -->|SPA assets| UI[React static assets]
    D --> A[Accounts and JWT]
    D --> W[Organizations / Memberships / RBAC]
    D --> P[Departments / Projects / Tasks]
    D --> I[Invitations / Notifications / Activity]
    D --> B[Billing and Stripe webhook]
    A --> DB[(PostgreSQL)]
    W --> DB
    P --> DB
    I --> DB
    B --> DB
    D --> E[Configured email backend]
    B <-->|Signed events| S[Stripe]
```

## Repository layout

```text
SaaSFlow/
├── backend/
│   ├── accounts/             # Custom user, registration, login, profile
│   ├── config/settings/      # Shared, development and production settings
│   ├── core/                 # Health and readiness endpoints
│   ├── workspaces/           # Tenancy, RBAC, invitations, projects, tasks,
│   │                         # notifications, analytics and billing
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/App.jsx           # React application and workspace screens
│   ├── src/styles.css
│   └── package.json
├── docker-compose.yml
└── README.md
```

## Local development — Windows PowerShell

### Prerequisites
- Python 3.12 (recommended for the supplied Docker/Python baseline)
- Node.js 20 or newer
- Git (optional)

### 1. Backend setup

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set a unique `DJANGO_SECRET_KEY`. Keep `DB_ENGINE=sqlite` for local use.

```powershell
python manage.py check
python manage.py migrate
python manage.py createsuperuser
python manage.py test
python manage.py runserver
```

Backend:
- API root: http://127.0.0.1:8000/
- Swagger: http://127.0.0.1:8000/api/docs/
- OpenAPI schema: http://127.0.0.1:8000/api/schema/
- Health: http://127.0.0.1:8000/api/v1/health/
- Readiness: http://127.0.0.1:8000/api/v1/ready/
- Django admin: http://127.0.0.1:8000/admin/

### 2. Frontend setup

Open a second terminal from the repository root:

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

Open http://localhost:5173. Register an account and create an organization. The creator becomes the owner.

### 3. Run checks

```powershell
# Backend
cd backend
python manage.py check
python manage.py test

# Frontend (from repository root)
cd ..\frontend
npm ci
npm run build
```

## API reference

All authenticated workspace endpoints use `Authorization: Bearer <access-token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register/` | Register account |
| POST | `/api/v1/auth/login/` | Obtain JWT pair |
| GET | `/api/v1/auth/me/` | Current account |
| POST | `/api/v1/auth/logout/` | Blacklist refresh token |
| POST | `/api/token/refresh/` | Refresh access token |
| GET, POST | `/api/v1/organizations/` | List/create organizations |
| GET, PATCH, DELETE | `/api/v1/organizations/{org_id}/` | Organization details/settings |
| GET | `/api/v1/organizations/{org_id}/dashboard/` | Workspace summary |
| GET | `/api/v1/organizations/{org_id}/members/` | Members |
| PATCH, DELETE | `/api/v1/organizations/{org_id}/members/{member_id}/` | Change role/remove member |
| GET, POST | `/api/v1/organizations/{org_id}/invitations/` | List/create invitations |
| POST | `/api/v1/organizations/{org_id}/invitations/{id}/revoke/` | Revoke invitation |
| POST | `/api/v1/invitations/accept/` | Accept invitation |
| GET, POST | `/api/v1/organizations/{org_id}/departments/` | List/create departments |
| GET, POST | `/api/v1/organizations/{org_id}/projects/` | List/create projects |
| GET, PATCH, DELETE | `/api/v1/organizations/{org_id}/projects/{id}/` | Read/update/delete project |
| GET, POST | `/api/v1/organizations/{org_id}/tasks/` | List/create tasks; optional `?project={id}` or `?status=todo` |
| PATCH, DELETE | `/api/v1/organizations/{org_id}/tasks/{id}/` | Update/delete task |
| GET | `/api/v1/organizations/{org_id}/notifications/` | Current user's notifications |
| POST | `/api/v1/organizations/{org_id}/notifications/{id}/read/` | Mark notification read |
| GET | `/api/v1/organizations/{org_id}/analytics/` | Workspace analytics |
| GET | `/api/v1/organizations/{org_id}/analytics/?format=csv` | Download task CSV |
| GET | `/api/v1/organizations/{org_id}/activity/` | Audit/activity feed |
| GET, POST | `/api/v1/organizations/{org_id}/billing/` | Plans/subscription/checkout |
| GET, PATCH | `/api/v1/profile/` | View/update profile |
| POST | `/api/v1/profile/password/` | Change password |
| POST | `/api/webhooks/stripe/` | Signed Stripe webhook receiver |

## Role and authorization matrix

| Capability | Owner | Admin | Manager | Member |
|---|:---:|:---:|:---:|:---:|
| View own organization data | Yes | Yes | Yes | Yes |
| Invite/revoke invitations | Yes | Yes | No | No |
| Change member roles | Yes | Yes | No | No |
| Delete organization | Yes | No | No | No |
| Create/update projects | Yes | Yes | Yes | No |
| Delete projects | Yes | Yes | No | No |
| Create tasks | Yes | Yes | Yes | Yes |
| Update own/assigned tasks | Yes | Yes | Yes | Yes |
| Delete tasks | Yes | Yes | Yes | No |
| View own notifications | Yes | Yes | Yes | Yes |
| View analytics/activity | Yes | Yes | Yes | Yes |
| Change subscription | Yes | Yes | No | No |

## Email configuration

Local development uses Django's console email backend, so invitation messages appear in the backend terminal. For SMTP delivery, configure provider-issued credentials in `backend/.env`:

```env
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
DEFAULT_FROM_EMAIL=notifications@yourdomain.com
EMAIL_HOST=smtp.yourprovider.com
EMAIL_PORT=587
EMAIL_HOST_USER=your-smtp-username
EMAIL_HOST_PASSWORD=your-smtp-app-password
EMAIL_USE_TLS=True
```

Use provider-generated credentials, not a personal mailbox password. Configure SPF, DKIM and DMARC before production sending. Invitation links use `FRONTEND_URL`; use the public HTTPS frontend URL after deployment.

## Stripe configuration

Create recurring monthly prices in Stripe and set the server-side variables in `backend/.env`:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PRO=price_...
STRIPE_PRICE_ENTERPRISE=price_...
FRONTEND_URL=https://app.example.com
```

Configure the webhook URL `https://api.example.com/api/webhooks/stripe/` for `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`. Test checkout, renewal, cancellation, duplicate delivery and webhook retry behavior in Stripe test mode before enabling live payments.

## Docker Compose deployment

1. Copy `.env.compose.example` to the repository root `.env` and replace the database password.
2. Configure `backend/.env` with a unique secret, production host/CORS/CSRF domains, PostgreSQL connection settings, SMTP and optional Stripe credentials.
3. Ensure `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and `FRONTEND_URL` use the actual deployed domains.
4. Build and start:

```powershell
docker compose up --build -d
docker compose logs -f backend
```

The Compose backend waits for PostgreSQL, applies migrations and starts Gunicorn. Nginx serves the React app and proxies `/api/`, `/admin/` and `/static/` to Django. Put a TLS-terminating reverse proxy/load balancer in front of this stack before public use.

## Production hardening still required before real customers

- Use secure HttpOnly refresh/access cookie handling with CSRF protection (the current React starter stores JWTs in localStorage).
- Add verified-email and password-reset workflows; consider MFA/SSO for higher assurance.
- Add formal billing reconciliation for invoices, failed payments, refunds, tax and customer portal management.
- Add persistent background jobs for email/notification delivery at scale.
- Add object/file storage only with authorization, scanning and retention controls if attachments are introduced.
- Add observability (structured centralized logs, error tracking, metrics, traces), alerting, backups and restore drills.
- Run dependency/security scans, penetration testing and a privacy/data-retention review.
- Configure domain DNS, HTTPS certificates, reverse-proxy limits, secrets management and deployment rollback.
- Review plan quotas against actual backend enforcement before charging customers. The current plan catalogue is descriptive and does not yet enforce all advertised quota limits.

## Interview preparation: explain the important engineering decisions

1. **Why multi-tenancy?** One deployed application can serve multiple organizations while organization-scoped queries and membership checks prevent cross-tenant access.
2. **Where is authorization enforced?** In Django API views/serializers and database filters, not only in React navigation or disabled buttons.
3. **How are roles different?** Owner controls lifecycle, admin manages people and billing, manager manages delivery, member performs assigned work.
4. **How does invitation acceptance work?** A random UUID token expires after seven days; the authenticated user's normalized email must match the invitation email; membership creation is atomic.
5. **How do you prevent cross-tenant task assignment?** The selected project and assignee are validated against the current organization before saving.
6. **How are task updates auditable?** Key mutations create organization activity events; task assignment creates a recipient-specific notification.
7. **How does billing stay trustworthy?** Checkout is created server-side, webhook signatures are verified, and event IDs are stored to avoid processing the same event twice.
8. **What would you improve next?** Move tokens to secure cookies, add email verification/password reset/MFA, background jobs, quota enforcement, stronger billing reconciliation and full deployment observability.

## License

Add a license file before publishing this repository publicly. Do not include real credentials, `.env` files, database dumps or customer information.
