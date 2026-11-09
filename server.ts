import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// In-Memory Data Store replicating Django models
interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  password_hash: string;
  created_at: string;
}

interface Organization {
  id: number;
  name: string;
  slug: string;
  description: string;
  owner_id: number;
  plan: 'free' | 'pro' | 'enterprise';
  created_at: string;
  updated_at: string;
}

interface Membership {
  id: number;
  organization_id: number;
  user_id: number;
  role: 'owner' | 'admin' | 'manager' | 'member';
  joined_at: string;
}

interface Department {
  id: number;
  organization_id: number;
  name: string;
  description: string;
  created_at: string;
}

interface Project {
  id: number;
  organization_id: number;
  department_id: number | null;
  name: string;
  description: string;
  status: 'planning' | 'active' | 'on_hold' | 'completed';
  owner_id: number;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

interface Task {
  id: number;
  organization_id: number;
  project_id: number;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'blocked' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee_id: number | null;
  created_by_id: number;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Invitation {
  id: number;
  organization_id: number;
  email: string;
  role: 'admin' | 'manager' | 'member';
  token: string;
  invited_by_id: number;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expires_at: string;
  created_at: string;
}

interface ActivityEvent {
  id: number;
  organization_id: number;
  actor_id: number | null;
  action: string;
  description: string;
  metadata: Record<string, any>;
  created_at: string;
}

interface Notification {
  id: number;
  organization_id: number;
  recipient_id: number;
  actor_id: number | null;
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

interface Subscription {
  organization_id: number;
  plan: 'free' | 'pro' | 'enterprise';
  status: 'active' | 'trialing' | 'past_due' | 'canceled';
  provider: string;
  provider_customer_id: string;
  provider_subscription_id: string;
  current_period_end: string | null;
}

// Initial Seed Data
const users: User[] = [
  {
    id: 1,
    email: 'alex@saasflow.dev',
    first_name: 'Alex',
    last_name: 'Morgan',
    password_hash: 'password123',
    created_at: new Date('2026-01-10T08:00:00Z').toISOString(),
  },
  {
    id: 2,
    email: 'sarah@saasflow.dev',
    first_name: 'Sarah',
    last_name: 'Chen',
    password_hash: 'password123',
    created_at: new Date('2026-01-12T09:30:00Z').toISOString(),
  },
  {
    id: 3,
    email: 'david@saasflow.dev',
    first_name: 'David',
    last_name: 'Kim',
    password_hash: 'password123',
    created_at: new Date('2026-01-15T11:00:00Z').toISOString(),
  },
];

const organizations: Organization[] = [
  {
    id: 1,
    name: 'Acme Cloud Solutions',
    slug: 'acme-cloud-solutions',
    description: 'Enterprise multi-cloud and migration consulting workspace.',
    owner_id: 1,
    plan: 'pro',
    created_at: new Date('2026-01-10T08:30:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    name: 'Starlight Studio',
    slug: 'starlight-studio',
    description: 'Digital agency for product design and mobile development.',
    owner_id: 2,
    plan: 'free',
    created_at: new Date('2026-01-20T10:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const memberships: Membership[] = [
  { id: 1, organization_id: 1, user_id: 1, role: 'owner', joined_at: new Date('2026-01-10T08:30:00Z').toISOString() },
  { id: 2, organization_id: 1, user_id: 2, role: 'manager', joined_at: new Date('2026-01-12T10:00:00Z').toISOString() },
  { id: 3, organization_id: 1, user_id: 3, role: 'member', joined_at: new Date('2026-01-15T12:00:00Z').toISOString() },
  { id: 4, organization_id: 2, user_id: 2, role: 'owner', joined_at: new Date('2026-01-20T10:00:00Z').toISOString() },
  { id: 5, organization_id: 2, user_id: 1, role: 'admin', joined_at: new Date('2026-01-21T09:00:00Z').toISOString() },
];

const departments: Department[] = [
  { id: 1, organization_id: 1, name: 'Engineering', description: 'Platform and infrastructure engineering', created_at: new Date('2026-01-10T09:00:00Z').toISOString() },
  { id: 2, organization_id: 1, name: 'Product Design', description: 'User research and UI/UX design', created_at: new Date('2026-01-10T09:05:00Z').toISOString() },
  { id: 3, organization_id: 1, name: 'Security & Compliance', description: 'SOC2 and cloud architecture audits', created_at: new Date('2026-01-11T14:00:00Z').toISOString() },
];

const projects: Project[] = [
  {
    id: 1,
    organization_id: 1,
    department_id: 1,
    name: 'Q4 Cloud Migration',
    description: 'Migrating legacy monolith workloads to microservices and managed Kubernetes.',
    status: 'active',
    owner_id: 1,
    due_date: '2026-12-15',
    created_at: new Date('2026-01-11T10:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    organization_id: 1,
    department_id: 2,
    name: 'Design System 2.0',
    description: 'Component tokenization, accessible contrast audits, and documentation.',
    status: 'active',
    owner_id: 2,
    due_date: '2026-11-30',
    created_at: new Date('2026-01-12T11:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    organization_id: 1,
    department_id: 3,
    name: 'SOC2 Type II Audit Preparation',
    description: 'Evidence collection, policy definitions, and automated vulnerability scanning.',
    status: 'planning',
    owner_id: 1,
    due_date: '2027-01-30',
    created_at: new Date('2026-01-15T09:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const tasks: Task[] = [
  {
    id: 1,
    organization_id: 1,
    project_id: 1,
    title: 'Provision Cloud PostgreSQL cluster and read replica',
    description: 'Set up automated backups, multi-AZ failover and connection pooling.',
    status: 'done',
    priority: 'high',
    assignee_id: 1,
    created_by_id: 1,
    due_date: '2026-10-15',
    completed_at: new Date('2026-10-14T16:00:00Z').toISOString(),
    created_at: new Date('2026-01-11T10:30:00Z').toISOString(),
    updated_at: new Date('2026-10-14T16:00:00Z').toISOString(),
  },
  {
    id: 2,
    organization_id: 1,
    project_id: 1,
    title: 'Configure automated CI/CD pipeline with GitHub Actions',
    description: 'Enforce lint checks, TypeScript verification, unit tests and container builds.',
    status: 'in_progress',
    priority: 'urgent',
    assignee_id: 3,
    created_by_id: 1,
    due_date: '2026-11-20',
    completed_at: null,
    created_at: new Date('2026-01-12T14:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    organization_id: 1,
    project_id: 2,
    title: 'Audit WCAG 2.1 AA accessibility contrast and focus rings',
    description: 'Verify color tokens across light and dark themes on all form elements.',
    status: 'in_progress',
    priority: 'medium',
    assignee_id: 2,
    created_by_id: 2,
    due_date: '2026-11-25',
    completed_at: null,
    created_at: new Date('2026-01-13T09:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 4,
    organization_id: 1,
    project_id: 3,
    title: 'Draft Access Control Policy and RBAC matrix',
    description: 'Document least-privilege principles and separation of duties for audit signoff.',
    status: 'todo',
    priority: 'high',
    assignee_id: 1,
    created_by_id: 1,
    due_date: '2026-12-05',
    completed_at: null,
    created_at: new Date('2026-01-16T11:00:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 5,
    organization_id: 1,
    project_id: 1,
    title: 'Resolve SSL termination timeout on ingress gateway',
    description: 'Investigate intermittent 504 timeouts on heavy report generation endpoints.',
    status: 'blocked',
    priority: 'urgent',
    assignee_id: 3,
    created_by_id: 2,
    due_date: '2026-11-12',
    completed_at: null,
    created_at: new Date('2026-01-18T15:30:00Z').toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const invitations: Invitation[] = [
  {
    id: 1,
    organization_id: 1,
    email: 'elena@enterprise-partner.io',
    role: 'manager',
    token: 'd8924b17-742a-43f2-892f-c93d8b2d1890',
    invited_by_id: 1,
    status: 'pending',
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    created_at: new Date('2026-01-18T10:00:00Z').toISOString(),
  },
];

const activities: ActivityEvent[] = [
  {
    id: 1,
    organization_id: 1,
    actor_id: 1,
    action: 'task.completed',
    description: 'Alex Morgan marked task "Provision Cloud PostgreSQL cluster" as done.',
    metadata: { task_id: 1 },
    created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 2,
    organization_id: 1,
    actor_id: 2,
    action: 'task.assigned',
    description: 'Sarah Chen assigned task "Configure automated CI/CD pipeline" to David Kim.',
    metadata: { task_id: 2, assignee_id: 3 },
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
  {
    id: 3,
    organization_id: 1,
    actor_id: 1,
    action: 'invitation.created',
    description: 'Alex Morgan invited elena@enterprise-partner.io as manager.',
    metadata: { email: 'elena@enterprise-partner.io', role: 'manager' },
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
];

const notifications: Notification[] = [
  {
    id: 1,
    organization_id: 1,
    recipient_id: 1,
    actor_id: 2,
    title: 'Task Assigned',
    message: 'Sarah Chen assigned task "Draft Access Control Policy and RBAC matrix" to you.',
    link: '/projects',
    is_read: false,
    created_at: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: 2,
    organization_id: 1,
    recipient_id: 3,
    actor_id: 1,
    title: 'Task Assigned',
    message: 'Alex Morgan assigned task "Configure automated CI/CD pipeline with GitHub Actions" to you.',
    link: '/projects',
    is_read: false,
    created_at: new Date(Date.now() - 7200000).toISOString(),
  },
];

const subscriptions: Record<number, Subscription> = {
  1: {
    organization_id: 1,
    plan: 'pro',
    status: 'active',
    provider: 'stripe_simulated',
    provider_customer_id: 'cus_demo_acme123',
    provider_subscription_id: 'sub_demo_acme123',
    current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
  },
  2: {
    organization_id: 2,
    plan: 'free',
    status: 'active',
    provider: 'manual',
    provider_customer_id: '',
    provider_subscription_id: '',
    current_period_end: null,
  },
};

// Helper auth middleware
function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ detail: 'Authentication credentials were not provided.' });
  }
  const token = authHeader.split(' ')[1];
  // Simple token decoding for development / demonstration
  // In production, verify standard JWT signature
  let userId = 1;
  if (token.startsWith('usr_')) {
    userId = Number(token.replace('usr_', '')) || 1;
  }
  const user = users.find((u) => u.id === userId);
  if (!user) {
    return res.status(401).json({ detail: 'User not found or token expired.' });
  }
  (req as any).user = user;
  next();
}

function resolveOrgMembership(req: Request, res: Response, orgId: number) {
  const user: User = (req as any).user;
  const org = organizations.find((o) => o.id === orgId);
  if (!org) {
    res.status(404).json({ detail: 'Organization not found.' });
    return null;
  }
  const membership = memberships.find((m) => m.organization_id === orgId && m.user_id === user.id);
  if (!membership) {
    res.status(403).json({ detail: 'You do not have permission to access this organization.' });
    return null;
  }
  return { org, membership, user };
}

// ==========================================
// API ROUTES — Django REST Framework Mirror
// ==========================================

// Core health and readiness
app.get('/api/v1/health/', (_req, res) => {
  res.json({ status: 'ok', service: 'saasflow-api', version: '1.0.0' });
});

app.get('/api/v1/ready/', (_req, res) => {
  res.json({ status: 'ready', database: 'connected' });
});

// Authentication routes
app.post('/api/v1/auth/register/', (req, res) => {
  const { email, password, password_confirm, first_name = '', last_name = '' } = req.body;
  if (!email || !password) {
    return res.status(400).json({ detail: 'Email and password are required.' });
  }
  if (password !== password_confirm) {
    return res.status(400).json({ detail: 'Passwords do not match.' });
  }
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(400).json({ detail: 'A user with that email already exists.' });
  }

  const newUser: User = {
    id: users.length + 1,
    email: email.trim().toLowerCase(),
    first_name: first_name.trim(),
    last_name: last_name.trim(),
    password_hash: password,
    created_at: new Date().toISOString(),
  };
  users.push(newUser);

  // Auto-create initial personal organization for the user
  const newOrg: Organization = {
    id: organizations.length + 1,
    name: `${newUser.first_name || 'My'} Workspace`,
    slug: `workspace-${Date.now().toString(36)}`,
    description: 'Personal SaaS workspace',
    owner_id: newUser.id,
    plan: 'free',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  organizations.push(newOrg);

  memberships.push({
    id: memberships.length + 1,
    organization_id: newOrg.id,
    user_id: newUser.id,
    role: 'owner',
    joined_at: new Date().toISOString(),
  });

  subscriptions[newOrg.id] = {
    organization_id: newOrg.id,
    plan: 'free',
    status: 'active',
    provider: 'manual',
    provider_customer_id: '',
    provider_subscription_id: '',
    current_period_end: null,
  };

  const token = `usr_${newUser.id}`;
  return res.status(201).json({
    access: token,
    refresh: `ref_${token}`,
    user: {
      id: newUser.id,
      email: newUser.email,
      first_name: newUser.first_name,
      last_name: newUser.last_name,
    },
  });
});

app.post('/api/v1/auth/login/', (req, res) => {
  const { email, password } = req.body;
  const user = users.find((u) => u.email.toLowerCase() === (email || '').toLowerCase().trim());
  if (!user || user.password_hash !== password) {
    return res.status(400).json({ detail: 'No active account found with the given credentials.' });
  }

  const token = `usr_${user.id}`;
  return res.json({
    access: token,
    refresh: `ref_${token}`,
    user: {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
    },
  });
});

app.post('/api/v1/auth/logout/', (_req, res) => {
  return res.json({ detail: 'Successfully logged out.' });
});

app.post('/api/token/refresh/', (req, res) => {
  const { refresh } = req.body;
  if (!refresh) return res.status(400).json({ detail: 'Refresh token required.' });
  const userId = refresh.replace('ref_usr_', '');
  return res.json({ access: `usr_${userId}` });
});

// Profile endpoints
app.get('/api/v1/profile/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  res.json({
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
  });
});

app.put('/api/v1/profile/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  const { first_name, last_name } = req.body;
  if (first_name !== undefined) user.first_name = first_name;
  if (last_name !== undefined) user.last_name = last_name;
  res.json({
    id: user.id,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
  });
});

app.post('/api/v1/profile/password/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  const { old_password, new_password } = req.body;
  if (user.password_hash !== old_password) {
    return res.status(400).json({ detail: 'Current password is not correct.' });
  }
  if (!new_password || new_password.length < 8) {
    return res.status(400).json({ detail: 'New password must be at least 8 characters long.' });
  }
  user.password_hash = new_password;
  res.json({ detail: 'Password updated successfully.' });
});

// Organization list and create
app.get('/api/v1/organizations/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  const userMemberships = memberships.filter((m) => m.user_id === user.id);
  const orgList = userMemberships.map((m) => {
    const org = organizations.find((o) => o.id === m.organization_id)!;
    const memberCount = memberships.filter((x) => x.organization_id === org.id).length;
    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      description: org.description,
      plan: org.plan,
      role: m.role,
      member_count: memberCount,
      created_at: org.created_at,
    };
  });
  res.json(orgList);
});

app.post('/api/v1/organizations/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  const { name, description = '' } = req.body;
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ detail: 'Organization name must be at least 2 characters.' });
  }

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `org-${Date.now()}`;
  const newOrg: Organization = {
    id: organizations.length + 1,
    name: name.trim(),
    slug: `${slug}-${Math.floor(Math.random() * 900 + 100)}`,
    description: description.trim(),
    owner_id: user.id,
    plan: 'free',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  organizations.push(newOrg);

  const newMembership: Membership = {
    id: memberships.length + 1,
    organization_id: newOrg.id,
    user_id: user.id,
    role: 'owner',
    joined_at: new Date().toISOString(),
  };
  memberships.push(newMembership);

  subscriptions[newOrg.id] = {
    organization_id: newOrg.id,
    plan: 'free',
    status: 'active',
    provider: 'manual',
    provider_customer_id: '',
    provider_subscription_id: '',
    current_period_end: null,
  };

  activities.unshift({
    id: activities.length + 1,
    organization_id: newOrg.id,
    actor_id: user.id,
    action: 'organization.created',
    description: `${user.first_name || user.email} created organization "${newOrg.name}".`,
    metadata: {},
    created_at: new Date().toISOString(),
  });

  res.status(201).json({
    id: newOrg.id,
    name: newOrg.name,
    slug: newOrg.slug,
    description: newOrg.description,
    plan: newOrg.plan,
    role: 'owner',
    member_count: 1,
    created_at: newOrg.created_at,
  });
});

// Organization detail
app.get('/api/v1/organizations/:id/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership } = context;
  res.json({
    id: org.id,
    name: org.name,
    slug: org.slug,
    description: org.description,
    plan: org.plan,
    role: membership.role,
    created_at: org.created_at,
  });
});

app.put('/api/v1/organizations/:id/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Only workspace owners and admins can update details.' });
  }
  const { name, description } = req.body;
  if (name) org.name = name.trim();
  if (description !== undefined) org.description = description.trim();
  org.updated_at = new Date().toISOString();

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'organization.updated',
    description: `${user.first_name || user.email} updated workspace details.`,
    metadata: {},
    created_at: new Date().toISOString(),
  });

  res.json({
    id: org.id,
    name: org.name,
    slug: org.slug,
    description: org.description,
    plan: org.plan,
    role: membership.role,
  });
});

app.delete('/api/v1/organizations/:id/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership } = context;
  if (membership.role !== 'owner') {
    return res.status(403).json({ detail: 'Only the organization owner can delete the organization.' });
  }
  const idx = organizations.findIndex((o) => o.id === org.id);
  if (idx !== -1) organizations.splice(idx, 1);
  res.status(204).send();
});

// Dashboard
app.get('/api/v1/organizations/:id/dashboard/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership } = context;

  const orgMembers = memberships.filter((m) => m.organization_id === org.id);
  const orgInvites = invitations.filter((i) => i.organization_id === org.id && i.status === 'pending');
  const orgSub = subscriptions[org.id] || { plan: org.plan, status: 'active' };
  const userOrgs = memberships.filter((m) => m.user_id === (req as any).user.id).length;
  const recentActs = activities
    .filter((a) => a.organization_id === org.id)
    .slice(0, 5)
    .map((a) => {
      const actor = users.find((u) => u.id === a.actor_id);
      return {
        id: a.id,
        action: a.action,
        description: a.description,
        actor_email: actor ? actor.email : 'System',
        created_at: a.created_at,
      };
    });

  res.json({
    organization: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      role: membership.role,
    },
    team_members: orgMembers.length,
    active_invitations: orgInvites.length,
    subscription: orgSub,
    organizations: userOrgs,
    recent_activity: recentActs,
  });
});

// Members
app.get('/api/v1/organizations/:id/members/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const orgMembers = memberships
    .filter((m) => m.organization_id === org.id)
    .map((m) => {
      const u = users.find((user) => user.id === m.user_id)!;
      return {
        id: m.id,
        user_id: u.id,
        email: u.email,
        first_name: u.first_name,
        last_name: u.last_name,
        role: m.role,
        joined_at: m.joined_at,
      };
    });
  res.json(orgMembers);
});

app.put('/api/v1/organizations/:id/members/:memberId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership: callerMembership, user } = context;
  if (!['owner', 'admin'].includes(callerMembership.role)) {
    return res.status(403).json({ detail: 'Only owners and admins can update member roles.' });
  }

  const targetMembership = memberships.find(
    (m) => m.organization_id === org.id && m.id === Number(req.params.memberId)
  );
  if (!targetMembership) return res.status(404).json({ detail: 'Member not found.' });

  if (targetMembership.role === 'owner') {
    return res.status(400).json({ detail: 'Cannot change the owner role directly.' });
  }

  const { role } = req.body;
  if (!['admin', 'manager', 'member'].includes(role)) {
    return res.status(400).json({ detail: 'Invalid role.' });
  }

  targetMembership.role = role;
  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'member.role_updated',
    description: `${user.first_name || user.email} changed member role to ${role}.`,
    metadata: { member_id: targetMembership.id, role },
    created_at: new Date().toISOString(),
  });

  res.json({ id: targetMembership.id, role: targetMembership.role });
});

app.delete('/api/v1/organizations/:id/members/:memberId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership: callerMembership, user } = context;
  if (!['owner', 'admin'].includes(callerMembership.role)) {
    return res.status(403).json({ detail: 'Only owners and admins can remove members.' });
  }

  const targetIdx = memberships.findIndex(
    (m) => m.organization_id === org.id && m.id === Number(req.params.memberId)
  );
  if (targetIdx === -1) return res.status(404).json({ detail: 'Member not found.' });

  if (memberships[targetIdx].role === 'owner') {
    return res.status(400).json({ detail: 'Cannot remove organization owner.' });
  }

  const removed = memberships.splice(targetIdx, 1)[0];
  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'member.removed',
    description: `${user.first_name || user.email} removed a member from the workspace.`,
    metadata: { user_id: removed.user_id },
    created_at: new Date().toISOString(),
  });

  res.status(204).send();
});

// Invitations
app.get('/api/v1/organizations/:id/invitations/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership } = context;

  const isAdmin = ['owner', 'admin'].includes(membership.role);
  const list = invitations
    .filter((i) => i.organization_id === org.id)
    .map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      status: i.status,
      expires_at: i.expires_at,
      token: isAdmin ? i.token : undefined,
    }));
  res.json(list);
});

app.post('/api/v1/organizations/:id/invitations/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Only workspace owners and admins can invite new members.' });
  }

  const { email, role = 'member' } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ detail: 'Valid email address is required.' });
  }

  // Check quota limit
  const memberCount = memberships.filter((m) => m.organization_id === org.id).length;
  if (org.plan === 'free' && memberCount >= 3) {
    return res.status(400).json({
      detail: 'Free plan limit reached (max 3 members). Upgrade to Pro for more team capacity.',
    });
  }

  const token = crypto.randomUUID();
  const newInvite: Invitation = {
    id: invitations.length + 1,
    organization_id: org.id,
    email: email.trim().toLowerCase(),
    role: role,
    token,
    invited_by_id: user.id,
    status: 'pending',
    expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    created_at: new Date().toISOString(),
  };
  invitations.unshift(newInvite);

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'invitation.created',
    description: `${user.first_name || user.email} invited ${email} as ${role}.`,
    metadata: { email, role },
    created_at: new Date().toISOString(),
  });

  res.status(201).json({
    id: newInvite.id,
    email: newInvite.email,
    role: newInvite.role,
    status: newInvite.status,
    expires_at: newInvite.expires_at,
    token: newInvite.token,
  });
});

app.post('/api/v1/organizations/:id/invitations/:invId/revoke/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Permission denied.' });
  }

  const invite = invitations.find((i) => i.organization_id === org.id && i.id === Number(req.params.invId));
  if (!invite) return res.status(404).json({ detail: 'Invitation not found.' });

  invite.status = 'revoked';
  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'invitation.revoked',
    description: `${user.first_name || user.email} revoked invitation for ${invite.email}.`,
    metadata: { email: invite.email },
    created_at: new Date().toISOString(),
  });

  res.json({ detail: 'Invitation revoked successfully.' });
});

// Accept invitation
app.post('/api/v1/invitations/accept/', authenticate, (req, res) => {
  const user: User = (req as any).user;
  const { token } = req.body;
  if (!token) return res.status(400).json({ detail: 'Invitation token is required.' });

  const invite = invitations.find((i) => i.token === token.trim());
  if (!invite) return res.status(404).json({ detail: 'Invalid invitation token.' });
  if (invite.status !== 'pending') return res.status(400).json({ detail: `Invitation is already ${invite.status}.` });

  // Verify email matches
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    return res.status(403).json({
      detail: `This invitation was issued to ${invite.email}. Please sign in with that email to accept it.`,
    });
  }

  invite.status = 'accepted';

  // Check if membership already exists
  const exists = memberships.find((m) => m.organization_id === invite.organization_id && m.user_id === user.id);
  if (!exists) {
    memberships.push({
      id: memberships.length + 1,
      organization_id: invite.organization_id,
      user_id: user.id,
      role: invite.role,
      joined_at: new Date().toISOString(),
    });
  }

  activities.unshift({
    id: activities.length + 1,
    organization_id: invite.organization_id,
    actor_id: user.id,
    action: 'invitation.accepted',
    description: `${user.first_name || user.email} accepted invitation and joined as ${invite.role}.`,
    metadata: { email: user.email },
    created_at: new Date().toISOString(),
  });

  res.json({ detail: 'Invitation accepted successfully.', organization_id: invite.organization_id });
});

// Activity list
app.get('/api/v1/organizations/:id/activity/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const orgActivities = activities
    .filter((a) => a.organization_id === org.id)
    .map((a) => {
      const actor = users.find((u) => u.id === a.actor_id);
      return {
        id: a.id,
        action: a.action,
        description: a.description,
        actor_email: actor ? actor.email : 'System',
        created_at: a.created_at,
      };
    });
  res.json(orgActivities);
});

// Departments
app.get('/api/v1/organizations/:id/departments/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const deptList = departments.filter((d) => d.organization_id === org.id);
  res.json(deptList);
});

app.post('/api/v1/organizations/:id/departments/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Only owners and admins can create departments.' });
  }

  const { name, description = '' } = req.body;
  if (!name || name.trim().length === 0) {
    return res.status(400).json({ detail: 'Department name is required.' });
  }

  const newDept: Department = {
    id: departments.length + 1,
    organization_id: org.id,
    name: name.trim(),
    description: description.trim(),
    created_at: new Date().toISOString(),
  };
  departments.push(newDept);
  res.status(201).json(newDept);
});

// Projects
app.get('/api/v1/organizations/:id/projects/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const orgProjects = projects
    .filter((p) => p.organization_id === org.id)
    .map((p) => {
      const owner = users.find((u) => u.id === p.owner_id);
      const dept = departments.find((d) => d.id === p.department_id);
      const projTasks = tasks.filter((t) => t.project_id === p.id);
      const completedTasks = projTasks.filter((t) => t.status === 'done').length;
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        department: p.department_id,
        department_name: dept ? dept.name : null,
        owner_id: p.owner_id,
        owner_email: owner ? owner.email : 'Unknown',
        due_date: p.due_date,
        task_count: projTasks.length,
        completed_task_count: completedTasks,
        created_at: p.created_at,
        updated_at: p.updated_at,
      };
    });
  res.json(orgProjects);
});

app.post('/api/v1/organizations/:id/projects/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (membership.role === 'member') {
    return res.status(403).json({ detail: 'Members cannot create projects. Requires manager, admin or owner.' });
  }

  // Quota check
  const currentProjects = projects.filter((p) => p.organization_id === org.id).length;
  if (org.plan === 'free' && currentProjects >= 3) {
    return res.status(400).json({
      detail: 'Free plan limit reached (max 3 projects). Upgrade to Pro to manage more projects.',
    });
  }

  const { name, description = '', status = 'planning', department, due_date } = req.body;
  if (!name || name.trim().length === 0) {
    return res.status(400).json({ detail: 'Project name is required.' });
  }

  const newProject: Project = {
    id: projects.length + 1,
    organization_id: org.id,
    department_id: department ? Number(department) : null,
    name: name.trim(),
    description: description.trim(),
    status,
    owner_id: user.id,
    due_date: due_date || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  projects.unshift(newProject);

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'project.created',
    description: `${user.first_name || user.email} created project "${newProject.name}".`,
    metadata: { project_id: newProject.id },
    created_at: new Date().toISOString(),
  });

  const dept = departments.find((d) => d.id === newProject.department_id);
  res.status(201).json({
    id: newProject.id,
    name: newProject.name,
    description: newProject.description,
    status: newProject.status,
    department: newProject.department_id,
    department_name: dept ? dept.name : null,
    owner_id: user.id,
    owner_email: user.email,
    due_date: newProject.due_date,
    task_count: 0,
    completed_task_count: 0,
  });
});

app.put('/api/v1/organizations/:id/projects/:projId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (membership.role === 'member') {
    return res.status(403).json({ detail: 'Permission denied.' });
  }

  const project = projects.find((p) => p.organization_id === org.id && p.id === Number(req.params.projId));
  if (!project) return res.status(404).json({ detail: 'Project not found.' });

  const { name, description, status, department, due_date } = req.body;
  if (name !== undefined) project.name = name.trim();
  if (description !== undefined) project.description = description.trim();
  if (status !== undefined) project.status = status;
  if (department !== undefined) project.department_id = department ? Number(department) : null;
  if (due_date !== undefined) project.due_date = due_date || null;
  project.updated_at = new Date().toISOString();

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'project.updated',
    description: `${user.first_name || user.email} updated project "${project.name}".`,
    metadata: { project_id: project.id },
    created_at: new Date().toISOString(),
  });

  const dept = departments.find((d) => d.id === project.department_id);
  res.json({
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    department: project.department_id,
    department_name: dept ? dept.name : null,
  });
});

app.delete('/api/v1/organizations/:id/projects/:projId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Only workspace owners and admins can delete projects.' });
  }

  const idx = projects.findIndex((p) => p.organization_id === org.id && p.id === Number(req.params.projId));
  if (idx === -1) return res.status(404).json({ detail: 'Project not found.' });

  const deletedProj = projects.splice(idx, 1)[0];
  // Cascade delete tasks
  for (let i = tasks.length - 1; i >= 0; i--) {
    if (tasks[i].project_id === deletedProj.id) {
      tasks.splice(i, 1);
    }
  }

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'project.deleted',
    description: `${user.first_name || user.email} deleted project "${deletedProj.name}".`,
    metadata: {},
    created_at: new Date().toISOString(),
  });

  res.status(204).send();
});

// Tasks
app.get('/api/v1/organizations/:id/tasks/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const orgTasks = tasks
    .filter((t) => t.organization_id === org.id)
    .map((t) => {
      const assignee = users.find((u) => u.id === t.assignee_id);
      const creator = users.find((u) => u.id === t.created_by_id);
      return {
        id: t.id,
        project: t.project_id,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        assignee: t.assignee_id,
        assignee_email: assignee ? assignee.email : null,
        created_by_email: creator ? creator.email : 'Unknown',
        due_date: t.due_date,
        completed_at: t.completed_at,
        created_at: t.created_at,
      };
    });
  res.json(orgTasks);
});

app.post('/api/v1/organizations/:id/tasks/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, user } = context;

  const { project, title, description = '', priority = 'medium', status = 'todo', assignee, due_date } = req.body;
  if (!title || !project) {
    return res.status(400).json({ detail: 'Title and project are required.' });
  }

  // Validate project belongs to this org
  const proj = projects.find((p) => p.organization_id === org.id && p.id === Number(project));
  if (!proj) return res.status(400).json({ detail: 'Specified project does not belong to this organization.' });

  // Validate assignee belongs to this org
  let assigneeId: number | null = null;
  if (assignee) {
    assigneeId = Number(assignee);
    const isMember = memberships.some((m) => m.organization_id === org.id && m.user_id === assigneeId);
    if (!isMember) {
      return res.status(400).json({ detail: 'Assignee must be an active member of this organization.' });
    }
  }

  const newTask: Task = {
    id: tasks.length + 1,
    organization_id: org.id,
    project_id: proj.id,
    title: title.trim(),
    description: description.trim(),
    status,
    priority,
    assignee_id: assigneeId,
    created_by_id: user.id,
    due_date: due_date || null,
    completed_at: status === 'done' ? new Date().toISOString() : null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  tasks.unshift(newTask);

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'task.created',
    description: `${user.first_name || user.email} created task "${newTask.title}".`,
    metadata: { task_id: newTask.id },
    created_at: new Date().toISOString(),
  });

  // Create notification if assigned to someone else
  if (assigneeId && assigneeId !== user.id) {
    notifications.unshift({
      id: notifications.length + 1,
      organization_id: org.id,
      recipient_id: assigneeId,
      actor_id: user.id,
      title: 'Task Assigned',
      message: `${user.first_name || user.email} assigned task "${newTask.title}" to you.`,
      link: '/projects',
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  const assigneeUser = users.find((u) => u.id === newTask.assignee_id);
  res.status(201).json({
    id: newTask.id,
    project: newTask.project_id,
    title: newTask.title,
    description: newTask.description,
    status: newTask.status,
    priority: newTask.priority,
    assignee: newTask.assignee_id,
    assignee_email: assigneeUser ? assigneeUser.email : null,
    created_by_email: user.email,
    due_date: newTask.due_date,
    completed_at: newTask.completed_at,
  });
});

app.put('/api/v1/organizations/:id/tasks/:taskId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, user } = context;

  const task = tasks.find((t) => t.organization_id === org.id && t.id === Number(req.params.taskId));
  if (!task) return res.status(404).json({ detail: 'Task not found.' });

  const { title, description, status, priority, assignee, due_date } = req.body;
  if (title !== undefined) task.title = title.trim();
  if (description !== undefined) task.description = description.trim();
  if (priority !== undefined) task.priority = priority;
  if (due_date !== undefined) task.due_date = due_date || null;

  if (assignee !== undefined) {
    const newAssigneeId = assignee ? Number(assignee) : null;
    if (newAssigneeId && newAssigneeId !== task.assignee_id) {
      const isMember = memberships.some((m) => m.organization_id === org.id && m.user_id === newAssigneeId);
      if (!isMember) {
        return res.status(400).json({ detail: 'Assignee must be a member of this organization.' });
      }
      task.assignee_id = newAssigneeId;
      if (newAssigneeId !== user.id) {
        notifications.unshift({
          id: notifications.length + 1,
          organization_id: org.id,
          recipient_id: newAssigneeId,
          actor_id: user.id,
          title: 'Task Assigned',
          message: `${user.first_name || user.email} assigned task "${task.title}" to you.`,
          link: '/projects',
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }
    }
  }

  if (status !== undefined && status !== task.status) {
    task.status = status;
    if (status === 'done') {
      task.completed_at = new Date().toISOString();
      activities.unshift({
        id: activities.length + 1,
        organization_id: org.id,
        actor_id: user.id,
        action: 'task.completed',
        description: `${user.first_name || user.email} completed task "${task.title}".`,
        metadata: { task_id: task.id },
        created_at: new Date().toISOString(),
      });
    } else {
      task.completed_at = null;
    }
  }
  task.updated_at = new Date().toISOString();

  const assigneeUser = users.find((u) => u.id === task.assignee_id);
  res.json({
    id: task.id,
    project: task.project_id,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assignee: task.assignee_id,
    assignee_email: assigneeUser ? assigneeUser.email : null,
    due_date: task.due_date,
    completed_at: task.completed_at,
  });
});

app.delete('/api/v1/organizations/:id/tasks/:taskId/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const idx = tasks.findIndex((t) => t.organization_id === org.id && t.id === Number(req.params.taskId));
  if (idx === -1) return res.status(404).json({ detail: 'Task not found.' });

  tasks.splice(idx, 1);
  res.status(204).send();
});

// Notifications
app.get('/api/v1/organizations/:id/notifications/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, user } = context;

  const userNotifs = notifications
    .filter((n) => n.organization_id === org.id && n.recipient_id === user.id)
    .map((n) => {
      const actor = users.find((u) => u.id === n.actor_id);
      return {
        id: n.id,
        title: n.title,
        message: n.message,
        link: n.link,
        is_read: n.is_read,
        created_at: n.created_at,
        actor_email: actor ? actor.email : 'System',
      };
    });
  res.json(userNotifs);
});

app.post('/api/v1/organizations/:id/notifications/:notifId/read/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { user } = context;

  const notif = notifications.find((n) => n.id === Number(req.params.notifId) && n.recipient_id === user.id);
  if (!notif) return res.status(404).json({ detail: 'Notification not found.' });

  notif.is_read = true;
  res.json({ id: notif.id, is_read: true });
});

// Analytics & CSV Export
app.get('/api/v1/organizations/:id/analytics/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const orgTasks = tasks.filter((t) => t.organization_id === org.id);
  const orgProjects = projects.filter((p) => p.organization_id === org.id);
  const todayStr = new Date().toISOString().split('T')[0];

  const taskStatus = {
    todo: orgTasks.filter((t) => t.status === 'todo').length,
    in_progress: orgTasks.filter((t) => t.status === 'in_progress').length,
    blocked: orgTasks.filter((t) => t.status === 'blocked').length,
    done: orgTasks.filter((t) => t.status === 'done').length,
  };

  const projectStatus = {
    planning: orgProjects.filter((p) => p.status === 'planning').length,
    active: orgProjects.filter((p) => p.status === 'active').length,
    on_hold: orgProjects.filter((p) => p.status === 'on_hold').length,
    completed: orgProjects.filter((p) => p.status === 'completed').length,
  };

  const overdue = orgTasks.filter((t) => t.due_date && t.due_date < todayStr && t.status !== 'done').length;

  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="saasflow-task-report.csv"');

    const sanitizeCell = (v: any) => {
      const s = String(v ?? '');
      return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    };

    let csvContent = 'Task,Project,Assignee,Status,Priority,Due date\n';
    for (const t of orgTasks) {
      const p = orgProjects.find((x) => x.id === t.project_id);
      const a = users.find((x) => x.id === t.assignee_id);
      const row = [
        `"${sanitizeCell(t.title).replace(/"/g, '""')}"`,
        `"${sanitizeCell(p ? p.name : '').replace(/"/g, '""')}"`,
        `"${sanitizeCell(a ? a.email : '').replace(/"/g, '""')}"`,
        `"${sanitizeCell(t.status)}"`,
        `"${sanitizeCell(t.priority)}"`,
        `"${sanitizeCell(t.due_date || '')}"`,
      ].join(',');
      csvContent += row + '\n';
    }
    return res.send(csvContent);
  }

  res.json({
    project_count: orgProjects.length,
    task_count: orgTasks.length,
    completed_tasks: taskStatus.done,
    overdue_tasks: overdue,
    team_members: memberships.filter((m) => m.organization_id === org.id).length,
    task_status: taskStatus,
    project_status: projectStatus,
  });
});

// Billing
app.get('/api/v1/organizations/:id/billing/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org } = context;

  const currentSub = subscriptions[org.id] || {
    plan: org.plan,
    status: 'active',
    provider: 'manual',
  };

  res.json({
    subscription: currentSub,
    payment_configured: true,
    plans: [
      {
        id: 'free',
        name: 'Free',
        price: 0,
        interval: 'month',
        features: ['1 workspace', 'Up to 3 members', 'Up to 3 active projects', 'Core delivery tracking'],
      },
      {
        id: 'pro',
        name: 'Pro',
        price: 19,
        interval: 'month',
        features: ['Unlimited workspaces', 'Up to 25 members', 'Up to 25 active projects', 'Advanced analytics & CSV', 'Priority support'],
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        price: 99,
        interval: 'month',
        features: ['Unlimited workspaces', 'Unlimited members', 'Unlimited projects', 'Dedicated account manager', 'SOC2 / custom SLA'],
      },
    ],
  });
});

app.post('/api/v1/organizations/:id/billing/', authenticate, (req, res) => {
  const context = resolveOrgMembership(req, res, Number(req.params.id));
  if (!context) return;
  const { org, membership, user } = context;
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ detail: 'Only owners and admins can modify subscriptions.' });
  }

  const { plan } = req.body;
  if (!['free', 'pro', 'enterprise'].includes(plan)) {
    return res.status(400).json({ detail: 'Invalid plan selection.' });
  }

  org.plan = plan;
  subscriptions[org.id] = {
    organization_id: org.id,
    plan,
    status: 'active',
    provider: 'stripe_simulated',
    provider_customer_id: `cus_sim_${org.id}`,
    provider_subscription_id: `sub_sim_${org.id}_${Date.now()}`,
    current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
  };

  activities.unshift({
    id: activities.length + 1,
    organization_id: org.id,
    actor_id: user.id,
    action: 'subscription.updated',
    description: `${user.first_name || user.email} updated workspace subscription to ${plan.toUpperCase()}.`,
    metadata: { plan },
    created_at: new Date().toISOString(),
  });

  res.json({
    detail: `Subscription updated to ${plan}.`,
    subscription: subscriptions[org.id],
  });
});

// Stripe Webhook Simulation / Handler
const processedWebhooks = new Set<string>();
app.post('/api/webhooks/stripe/', (req, res) => {
  const eventId = req.headers['stripe-event-id'] || req.body.id || `evt_${Date.now()}`;
  if (processedWebhooks.has(String(eventId))) {
    return res.json({ received: true, deduplicated: true });
  }
  processedWebhooks.add(String(eventId));
  res.json({ received: true, status: 'processed' });
});

// Swagger and OpenAPI spec
app.get('/api/schema/', (_req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'SaaSFlow API',
      version: '1.0.0',
      description: 'Production Multi-Tenant SaaS Workspace & Delivery Platform API',
    },
    paths: {
      '/api/v1/auth/login/': { post: { summary: 'User login and JWT issue' } },
      '/api/v1/auth/register/': { post: { summary: 'Register account' } },
      '/api/v1/organizations/': { get: { summary: 'List organizations' }, post: { summary: 'Create organization' } },
      '/api/v1/organizations/{id}/projects/': { get: { summary: 'List projects' }, post: { summary: 'Create project' } },
      '/api/v1/organizations/{id}/tasks/': { get: { summary: 'List tasks' }, post: { summary: 'Create task' } },
      '/api/v1/organizations/{id}/analytics/': { get: { summary: 'Get KPI metrics or CSV export' } },
    },
  });
});

// Start dev or production server
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
        },
        hmr: isHmrDisabled ? false : { server: httpServer },
        watch: isHmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SaaSFlow Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
