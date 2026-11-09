# SaaSFlow Feature Guide and Interview Demo Script

This guide describes the workflows in the current source tree and a practical sequence for demonstrating them.

## 1. First-time setup

1. Start PostgreSQL or use SQLite for local development.
2. Start Django and React using the README setup steps.
3. Register an account and create an organization.
4. Confirm the new account is shown as `owner` in Team members.
5. Create a second test account in a separate browser/incognito session for invitation and role testing.

## 2. Organization and multi-tenancy demo

1. Create two organizations using the owner account.
2. Switch between them using the workspace selector.
3. Confirm the organization-specific dashboard, project list and team membership change with the selected workspace.
4. Register a second user and do not add them to the first organization.
5. Call the first organization's API using the second user's JWT. The backend must reject the request with 403.

**Explain in an interview:** a tenant identifier from the URL is not trusted by itself. Each organization-scoped API resolves the organization and verifies a membership row before querying tenant-owned records.

## 3. Invitations and roles demo

1. Open Team members as an owner/admin.
2. Invite a new email address and select a role.
3. In local development, inspect the backend console for the invitation email; copy the invitation link from the UI.
4. Sign in as the invited email and open the link.
5. Confirm that membership is created with the invited role and the invitation changes to Accepted.
6. Try accepting the link with a different email; the API should reject it.
7. Revoke a pending invitation and try to accept it; the API should reject it.
8. Sign in as a regular member and confirm invitation tokens are not returned to that account.

## 4. Departments, projects and task delivery demo

1. As owner/admin, create a department such as Engineering.
2. Create a project, associate it with a department and set a due date.
3. As owner/admin/manager, create tasks inside the project.
4. Set priority, due date and an assignee who is already a member of the same organization.
5. Sign in as the assignee. Open Notifications and confirm the assignment notification appears.
6. Mark the notification as read.
7. Move the task through To do → In progress → Done.
8. Confirm project completion counts and analytics update.
9. Attempt to assign a user from another organization; the API should reject the request.

## 5. Analytics and CSV demo

1. Create tasks with different statuses and due dates.
2. Open Analytics and confirm task/project status counts and overdue tasks.
3. Export the CSV report.
4. Confirm it contains task title, project, assignee, status, priority and due date.

## 6. Billing demo

- Without Stripe configured, local development plan selection updates a development-only subscription record and does not charge a card.
- With Stripe configured, the backend creates Checkout sessions using server-side Price IDs.
- Webhooks must be sent to the configured endpoint with a valid Stripe signature. Duplicate Stripe event IDs are acknowledged without applying the event twice.
- Do not use live keys until test-mode checkout, subscription update, cancellation and webhook retry cases have been tested.

## 7. Suggested interview walkthrough (5–7 minutes)

1. **Problem (30 seconds):** explain why teams need a shared workspace with separate tenant data and permissions.
2. **Architecture (60 seconds):** React calls versioned DRF endpoints; Django authenticates JWTs, resolves membership, validates organization ownership and persists data in relational tables.
3. **Multi-tenancy (60 seconds):** show organization switching and the backend membership guard; explain why frontend hiding is not security.
4. **RBAC (60 seconds):** compare owner/admin/manager/member actions and demonstrate a forbidden operation.
5. **Workflow (90 seconds):** invite a user, create a project, assign a task, receive a notification and update task status.
6. **Analytics/billing (60 seconds):** show live database-derived metrics, CSV export and the Stripe webhook boundary.
7. **Trade-offs (60 seconds):** explain localStorage JWT storage, missing MFA/password reset/email verification, quota enforcement and operational observability as known next steps.

## 8. Important manual acceptance checks

- Register with mismatched passwords: rejected.
- Login with incorrect password: rejected.
- Unauthenticated organization API call: 401.
- Non-member access to organization: 403.
- Member cannot create a project: 403.
- Cross-organization project/assignee assignment: rejected.
- Invitation email mismatch, revoked invitation or expired invitation: rejected.
- Non-admin invitation listing: token omitted.
- CSV export requires a valid JWT and organization membership.
- Production cannot manually grant paid plans when Stripe is not configured.
