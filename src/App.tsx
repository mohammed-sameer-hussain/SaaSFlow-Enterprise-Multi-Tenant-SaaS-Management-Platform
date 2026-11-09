import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  CreditCard,
  FolderKanban,
  Kanban,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Table as TableIcon,
  Trash2,
  UserRound,
  Users,
  X,
  MessageSquare,
  CheckSquare,
} from 'lucide-react';
import {
  checkPlanQuota,
  calculateDeliveryMetrics,
  filterTasks,
} from './utils/saasflow_logic.ts';

// Default to relative /api/v1 so it works in both dev (via Express fullstack proxy) and production
const API = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const tokenKey = 'saasflow_access';
const refreshKey = 'saasflow_refresh';

async function api(path: string, options: any = {}) {
  const access = localStorage.getItem(tokenKey);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (access) headers.Authorization = `Bearer ${access}`;

  let response = await fetch(`${API}${path}`, { ...options, headers });

  if (response.status === 401 && localStorage.getItem(refreshKey) && !options._retried) {
    const refreshResponse = await fetch(`${API.replace('/api/v1', '')}/api/token/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh: localStorage.getItem(refreshKey) }),
    });

    if (refreshResponse.ok) {
      const data = await refreshResponse.json();
      localStorage.setItem(tokenKey, data.access);
      return api(path, { ...options, _retried: true });
    }
  }

  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      data?.detail ||
      Object.entries(data || {})
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join(' · ') ||
      `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data;
}

const initials = (user: any) => `${user?.first_name?.[0] || user?.email?.[0] || 'S'}`.toUpperCase();
const money = (n: number) => (n === 0 ? 'Free' : `$${n}/mo`);

async function copyTextToClipboard(value: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // fallback
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [orgId, setOrgId] = useState(localStorage.getItem('saasflow_org') || '');
  const [page, setPage] = useState('Overview');

  const [dashboard, setDashboard] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [billing, setBilling] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState('');
  const [activeTaskDetails, setActiveTaskDetails] = useState<any>(null);

  const [taskComments, setTaskComments] = useState<Record<number, any[]>>({
    1: [{ id: 1, author: 'Alex Morgan', text: 'Cloud Postgres instance provisioned in asia-east1 with 99.99% uptime SLA.', time: '2 days ago' }],
    2: [{ id: 2, author: 'Sarah Chen', text: 'GitHub Actions secrets injected. Waiting on container registry tokens.', time: 'Yesterday' }],
  });
  const [commentInput, setCommentInput] = useState('');

  const [orgForm, setOrgForm] = useState({ name: '', description: '' });
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'member' });
  const [shareLink, setShareLink] = useState('');
  const [projectForm, setProjectForm] = useState({
    name: '',
    description: '',
    status: 'planning',
    department: '',
    due_date: '',
  });
  const [taskForm, setTaskForm] = useState({
    project: '',
    title: '',
    description: '',
    priority: 'medium',
    status: 'todo',
    assignee: '',
    due_date: '',
  });
  const [departmentForm, setDepartmentForm] = useState({ name: '', description: '' });
  const [search, setSearch] = useState('');

  const [inviteTokenFromUrl] = useState(() => new URLSearchParams(window.location.search).get('invite') || '');

  const currentOrg = useMemo(
    () => organizations.find((o) => String(o.id) === String(orgId)) || organizations[0] || null,
    [organizations, orgId]
  );
  const auth = Boolean(localStorage.getItem(tokenKey));

  useEffect(() => {
    if (auth && inviteTokenFromUrl) setPage('Team members');
  }, [auth, inviteTokenFromUrl]);

  const loadOrganizations = useCallback(async () => {
    const list = await api('/organizations/');
    setOrganizations(list);
    if (list.length) {
      const selected = list.find((o: any) => String(o.id) === String(orgId)) || list[0];
      setOrgId(String(selected.id));
      localStorage.setItem('saasflow_org', String(selected.id));
    } else {
      setOrgId('');
      localStorage.removeItem('saasflow_org');
    }
    return list;
  }, [orgId]);

  const loadOrgData = useCallback(async (id: string | number) => {
    if (!id) return;
    try {
      const [dash, memberList, inviteList, activityList, bill, projectList, taskList, departmentList, notificationList, analyticsData] =
        await Promise.all([
          api(`/organizations/${id}/dashboard/`),
          api(`/organizations/${id}/members/`),
          api(`/organizations/${id}/invitations/`),
          api(`/organizations/${id}/activity/`),
          api(`/organizations/${id}/billing/`),
          api(`/organizations/${id}/projects/`),
          api(`/organizations/${id}/tasks/`),
          api(`/organizations/${id}/departments/`),
          api(`/organizations/${id}/notifications/`),
          api(`/organizations/${id}/analytics/`),
        ]);

      setDashboard(dash);
      setMembers(memberList);
      setInvitations(inviteList);
      setActivities(activityList);
      setBilling(bill);
      setProjects(projectList);
      setTasks(taskList);
      setDepartments(departmentList);
      setNotifications(notificationList);
      setAnalytics(analyticsData);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    const p = await api('/profile/');
    setProfile(p);
    setUser(p);
    return p;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await loadProfile();
      const list = await loadOrganizations();
      const id = list.find((o: any) => String(o.id) === String(localStorage.getItem('saasflow_org')))?.id || list[0]?.id;
      if (id) await loadOrgData(id);
    } catch (e: any) {
      setError(e.message);
      if (/token|credentials|authenticate/i.test(e.message)) logout();
    } finally {
      setLoading(false);
    }
  }, [loadProfile, loadOrganizations, loadOrgData]);

  useEffect(() => {
    if (auth) loadAll();
    else setLoading(false);
  }, []);

  useEffect(() => {
    if (auth && orgId) loadOrgData(orgId).catch((e) => setError(e.message));
  }, [orgId]);

  function logout() {
    const refresh = localStorage.getItem(refreshKey);
    const access = localStorage.getItem(tokenKey);
    if (refresh && access) {
      fetch(`${API}/auth/logout/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${access}` },
        body: JSON.stringify({ refresh }),
      }).catch(() => {});
    }
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(refreshKey);
    localStorage.removeItem('saasflow_org');
    setUser(null);
    setOrganizations([]);
    setDashboard(null);
    setPage('Overview');
  }

  async function handleAuth(mode: 'login' | 'register', form: any) {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/auth/${mode}/`, { method: 'POST', body: JSON.stringify(form) });
      localStorage.setItem(tokenKey, data.access);
      localStorage.setItem(refreshKey, data.refresh);
      setUser(data.user);
      setProfile(data.user);
      await loadAll();
      setNotice(`Welcome ${mode === 'register' ? 'to SaaSFlow!' : 'back!'}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }


  async function createOrganization(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const newOrg = await api('/organizations/', { method: 'POST', body: JSON.stringify(orgForm) });
      setModal('');
      setOrgForm({ name: '', description: '' });
      await loadOrganizations();
      setOrgId(String(newOrg.id));
      localStorage.setItem('saasflow_org', String(newOrg.id));
      await loadOrgData(newOrg.id);
      setNotice('Organization created successfully.');
      setPage('Overview');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveOrganization(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/organizations/${orgId}/`, { method: 'PUT', body: JSON.stringify(orgForm) });
      setModal('');
      await loadOrganizations();
      await loadOrgData(orgId);
      setNotice('Organization details updated.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteOrganization() {
    if (!currentOrg) return;
    setBusy(true);
    try {
      await api(`/organizations/${orgId}/`, { method: 'DELETE' });
      const remaining = await loadOrganizations();
      if (remaining.length) {
        setOrgId(String(remaining[0].id));
        await loadOrgData(remaining[0].id);
      } else {
        setOrgId('');
      }
      setPage('Organizations');
      setNotice('Organization deleted.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    // Pre-check quota
    const quota = checkPlanQuota(currentOrg?.plan || 'free', 'project', projects.length);
    if (!quota.allowed) {
      setError(quota.reason || 'Project quota reached.');
      return;
    }

    setBusy(true);
    try {
      await api(`/organizations/${orgId}/projects/`, { method: 'POST', body: JSON.stringify(projectForm) });
      setModal('');
      setProjectForm({ name: '', description: '', status: 'planning', department: '', due_date: '' });
      await loadOrgData(orgId);
      setNotice('Project created successfully.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateProjectStatus(proj: any, status: string) {
    try {
      await api(`/organizations/${orgId}/projects/${proj.id}/`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await loadOrgData(orgId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function deleteProject(proj: any) {
    try {
      await api(`/organizations/${orgId}/projects/${proj.id}/`, { method: 'DELETE' });
      await loadOrgData(orgId);
      setNotice(`Project "${proj.name}" deleted.`);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/organizations/${orgId}/tasks/`, { method: 'POST', body: JSON.stringify(taskForm) });
      setModal('');
      setTaskForm({
        project: String(projects[0]?.id || ''),
        title: '',
        description: '',
        priority: 'medium',
        status: 'todo',
        assignee: '',
        due_date: '',
      });
      await loadOrgData(orgId);
      setNotice('Task created successfully.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateTaskStatus(task: any, status: string) {
    try {
      await api(`/organizations/${orgId}/tasks/${task.id}/`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await loadOrgData(orgId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function deleteTask(task: any) {
    try {
      await api(`/organizations/${orgId}/tasks/${task.id}/`, { method: 'DELETE' });
      await loadOrgData(orgId);
      if (activeTaskDetails?.id === task.id) setActiveTaskDetails(null);
      setNotice('Task deleted.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function createDepartment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/organizations/${orgId}/departments/`, { method: 'POST', body: JSON.stringify(departmentForm) });
      setModal('');
      setDepartmentForm({ name: '', description: '' });
      await loadOrgData(orgId);
      setNotice('Department created successfully.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function inviteMember(e: React.FormEvent) {
    e.preventDefault();
    // Quota check
    const quota = checkPlanQuota(currentOrg?.plan || 'free', 'member', members.length);
    if (!quota.allowed) {
      setError(quota.reason || 'Team member quota reached.');
      return;
    }

    setBusy(true);
    try {
      const invite = await api(`/organizations/${orgId}/invitations/`, {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      const url = `${window.location.origin}/?invite=${encodeURIComponent(invite.token)}`;
      setShareLink(url);
      setModal('share-link');
      setInviteForm({ email: '', role: 'member' });
      await loadOrgData(orgId);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvitation(inv: any) {
    try {
      await api(`/organizations/${orgId}/invitations/${inv.id}/revoke/`, { method: 'POST' });
      await loadOrgData(orgId);
      setNotice('Invitation revoked.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function acceptInvitation(token: string) {
    setBusy(true);
    try {
      const result = await api('/invitations/accept/', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      await loadOrganizations();
      if (result.organization_id) {
        setOrgId(String(result.organization_id));
        await loadOrgData(result.organization_id);
      }
      setNotice('Invitation accepted! You now have access to the workspace.');
      setPage('Overview');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateRole(member: any, role: string) {
    try {
      await api(`/organizations/${orgId}/members/${member.id}/`, {
        method: 'PUT',
        body: JSON.stringify({ role }),
      });
      await loadOrgData(orgId);
      setNotice('Member role updated.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function removeMember(member: any) {
    try {
      await api(`/organizations/${orgId}/members/${member.id}/`, { method: 'DELETE' });
      await loadOrgData(orgId);
      setNotice('Member removed.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function changePlan(plan: string) {
    setBusy(true);
    try {
      await api(`/organizations/${orgId}/billing/`, {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      await loadOrganizations();
      await loadOrgData(orgId);
      setNotice(`Plan upgraded to ${plan.toUpperCase()}!`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/profile/', { method: 'PUT', body: JSON.stringify(profile) });
      await loadProfile();
      setNotice('Profile updated.');
    } catch (e: any) {
      setError(e.message);
    }
  }

  function addComment(taskId: number) {
    if (!commentInput.trim()) return;
    const newComment = {
      id: Date.now(),
      author: `${user?.first_name || 'You'} ${user?.last_name || ''}`.trim() || user?.email,
      text: commentInput.trim(),
      time: 'Just now',
    };
    setTaskComments((prev) => ({
      ...prev,
      [taskId]: [...(prev[taskId] || []), newComment],
    }));
    setCommentInput('');
  }

  if (loading) {
    return (
      <div className="auth-shell">
        <div style={{ textAlign: 'center' }}>
          <div className="brand-mark" style={{ margin: '0 auto 16px', width: 44, height: 44 }}>
            S
          </div>
          <strong>Loading SaaSFlow...</strong>
        </div>
      </div>
    );
  }

  if (!auth) {
    return (
      <AuthScreen
        onSubmit={handleAuth}
        busy={busy}
        error={error}
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: [any, string, number?][] = [
    [LayoutDashboard, 'Overview'],
    [FolderKanban, 'Projects'],
    [Building2, 'Organizations'],
    [Users, 'Team members'],
    [Bell, 'Notifications', unreadCount],
    [BarChart3, 'Analytics'],
    [Activity, 'Activity'],
    [CreditCard, 'Billing'],
    [Settings, 'Settings'],
  ];

  const isAdmin = ['owner', 'admin'].includes(currentOrg?.role);
  const filteredMembers = members.filter((m) =>
    `${m.email} ${m.first_name} ${m.last_name} ${m.role}`.toLowerCase().includes(search.toLowerCase())
  );

  // Quota alerts for Free plan
  const isFreePlan = currentOrg?.plan === 'free';
  const projectLimitReached = isFreePlan && projects.length >= 3;
  const memberLimitReached = isFreePlan && members.length >= 3;

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">S</span>
          <span>SaaSFlow</span>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-select">
          <select
            value={orgId}
            onChange={(e) => {
              setOrgId(e.target.value);
              localStorage.setItem('saasflow_org', e.target.value);
              setPage('Overview');
            }}
            aria-label="Select workspace"
          >
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.plan.toUpperCase()}
              </option>
            ))}
          </select>
          <ChevronDown size={14} />
        </div>

        <button
          className="create-workspace"
          onClick={() => {
            setOrgForm({ name: '', description: '' });
            setModal('organization');
          }}
          aria-label="New workspace"
        >
          <Plus size={14} /> New workspace
        </button>

        <nav>
          {navItems.map(([Icon, label, badge]) => (
            <button
              key={label}
              onClick={() => {
                setPage(label);
                setError('');
              }}
              className={`nav-item ${page === label ? 'active' : ''}`}
            >
              <Icon size={17} />
              <span>{label}</span>
              {badge !== undefined && badge > 0 && <span className="nav-item-badge">{badge}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <ShieldCheck size={18} />
            <b>Isolated Multi-Tenancy</b>
            <p>Every request validates membership and authorization boundaries at the API layer.</p>
          </div>

          <div className="profile">
            <div className="avatar">{initials(user)}</div>
            <span>
              <b>{[user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email}</b>
              <small>{user?.email}</small>
            </span>
            <button
              title="Sign out"
              aria-label="Sign out"
              className="icon-button light"
              onClick={logout}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <strong>{currentOrg?.name || 'Workspace'}</strong>
            <span>/</span>
            {page}
          </div>
          <div className="top-actions">
            <span className={`plan-badge ${currentOrg?.plan || 'free'}`}>
              {currentOrg?.plan || 'Free'} Plan
            </span>
            <span className="status-pill">
              <i /> Production Ready
            </span>
            <div className="avatar small">{initials(user)}</div>
          </div>
        </header>

        <section className="content">
          {/* Alerts & Notifications */}
          {error && (
            <div className="alert error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
              <button aria-label="Close error" onClick={() => setError('')}>
                <X size={14} />
              </button>
            </div>
          )}

          {notice && (
            <div className="alert success" role="status">
              <Check size={16} />
              <span>{notice}</span>
              <button aria-label="Close notice" onClick={() => setNotice('')}>
                <X size={14} />
              </button>
            </div>
          )}

          {/* Quota Banner */}
          {(projectLimitReached || memberLimitReached) && (
            <div className="alert warning">
              <AlertCircle size={16} />
              <span>
                <strong>Plan Limit Reached:</strong> Your organization has reached the Free plan limit (
                {projectLimitReached ? `${projects.length}/3 projects` : `${members.length}/3 members`}).
              </span>
              <button
                className="small-button"
                style={{ marginLeft: 8 }}
                onClick={() => setPage('Billing')}
              >
                Upgrade to Pro
              </button>
            </div>
          )}

          {!organizations.length ? (
            <EmptyWorkspace
              onCreate={() => {
                setOrgForm({ name: '', description: '' });
                setModal('organization');
              }}
              onAccept={acceptInvitation}
              initialToken={inviteTokenFromUrl}
            />
          ) : (
            <>
              {page === 'Overview' && (
                <Overview
                  data={dashboard}
                  user={user}
                  onInvite={() => setModal('invite')}
                  onPage={setPage}
                  onRefresh={() => loadOrgData(orgId)}
                />
              )}

              {page === 'Projects' && (
                <ProjectsPage
                  projects={projects}
                  tasks={tasks}
                  members={members}
                  departments={departments}
                  user={user}
                  canManage={currentOrg?.role !== 'member'}
                  canAdmin={isAdmin}
                  onCreateProject={() => {
                    setProjectForm({ name: '', description: '', status: 'planning', department: '', due_date: '' });
                    setModal('project');
                  }}
                  onCreateTask={() => {
                    setTaskForm({
                      project: String(projects[0]?.id || ''),
                      title: '',
                      description: '',
                      priority: 'medium',
                      status: 'todo',
                      assignee: '',
                      due_date: '',
                    });
                    setModal('task');
                  }}
                  onCreateDepartment={() => {
                    setDepartmentForm({ name: '', description: '' });
                    setModal('department');
                  }}
                  onTaskStatus={updateTaskStatus}
                  onProjectStatus={updateProjectStatus}
                  onDeleteProject={deleteProject}
                  onDeleteTask={deleteTask}
                  onSelectTask={(task: any) => setActiveTaskDetails(task)}
                />
              )}

              {page === 'Organizations' && (
                <OrganizationsPage
                  organizations={organizations}
                  current={currentOrg}
                  onSelect={(id: number | string) => {
                    setOrgId(String(id));
                    localStorage.setItem('saasflow_org', String(id));
                    setPage('Overview');
                  }}
                  onCreate={() => {
                    setOrgForm({ name: '', description: '' });
                    setModal('organization');
                  }}
                  onEdit={() => {
                    setOrgForm({ name: currentOrg.name, description: currentOrg.description });
                    setModal('edit-org');
                  }}
                  onDelete={deleteOrganization}
                />
              )}

              {page === 'Team members' && (
                <TeamPage
                  members={filteredMembers}
                  invitations={invitations}
                  isAdmin={isAdmin}
                  search={search}
                  setSearch={setSearch}
                  onInvite={() => setModal('invite')}
                  onRole={updateRole}
                  onRemove={removeMember}
                  onRevoke={revokeInvitation}
                  onAccept={acceptInvitation}
                  initialToken={inviteTokenFromUrl}
                  onCopyLink={async (token: string) => {
                    const url = `${window.location.origin}/?invite=${encodeURIComponent(token)}`;
                    const copied = await copyTextToClipboard(url);
                    setNotice(copied ? 'Invitation link copied to clipboard.' : `Invite URL: ${url}`);
                  }}
                />
              )}

              {page === 'Notifications' && (
                <NotificationsPage
                  notifications={notifications}
                  onRead={async (n: any) => {
                    await api(`/organizations/${orgId}/notifications/${n.id}/read/`, { method: 'POST' });
                    await loadOrgData(orgId);
                  }}
                />
              )}

              {page === 'Analytics' && (
                <AnalyticsPage
                  analytics={analytics}
                  tasks={tasks}
                  projects={projects}
                  orgId={orgId}
                  onError={(msg: string) => setError(msg)}
                  onNotice={(msg: string) => setNotice(msg)}
                />
              )}

              {page === 'Activity' && <ActivityPage activities={activities} />}

              {page === 'Billing' && (
                <BillingPage
                  billing={billing}
                  current={currentOrg}
                  onChange={changePlan}
                  busy={busy}
                  canManage={isAdmin}
                />
              )}

              {page === 'Settings' && (
                <SettingsPage
                  profile={profile}
                  setProfile={setProfile}
                  org={currentOrg}
                  onSave={saveProfile}
                  onPasswordChange={async (old_password: string, new_password: string) => {
                    await api('/profile/password/', {
                      method: 'POST',
                      body: JSON.stringify({ old_password, new_password }),
                    });
                    setNotice('Password updated successfully.');
                  }}
                  onEditOrg={() => {
                    setOrgForm({ name: currentOrg.name, description: currentOrg.description });
                    setModal('edit-org');
                  }}
                  onDeleteOrg={deleteOrganization}
                />
              )}
            </>
          )}

          <footer>
            © {new Date().getFullYear()} SaaSFlow · Production Multi-Tenant Platform · Built with React 19 & TypeScript
          </footer>
        </section>
      </main>

      {/* Task Details Drawer */}
      {activeTaskDetails && (
        <Modal
          title={`Task: ${activeTaskDetails.title}`}
          onClose={() => setActiveTaskDetails(null)}
        >
          <div className="form-stack">
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <span className={`priority-pill ${activeTaskDetails.priority}`}>
                  {activeTaskDetails.priority} priority
                </span>
                <span className="status-tag active">
                  Status: {activeTaskDetails.status.replace('_', ' ')}
                </span>
              </div>
              <p style={{ fontSize: 13, color: '#334155', lineHeight: 1.5 }}>
                {activeTaskDetails.description || 'No detailed description provided.'}
              </p>
            </div>

            <div className="two-col">
              <div>
                <small style={{ color: '#64748b', fontSize: 11 }}>Project</small>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  {projects.find((p) => p.id === activeTaskDetails.project)?.name || 'Project'}
                </div>
              </div>
              <div>
                <small style={{ color: '#64748b', fontSize: 11 }}>Assignee</small>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  {activeTaskDetails.assignee_email || 'Unassigned'}
                </div>
              </div>
              <div>
                <small style={{ color: '#64748b', fontSize: 11 }}>Due Date</small>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  {activeTaskDetails.due_date ? new Date(activeTaskDetails.due_date).toLocaleDateString() : 'None'}
                </div>
              </div>
              <div>
                <small style={{ color: '#64748b', fontSize: 11 }}>Completed At</small>
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  {activeTaskDetails.completed_at ? new Date(activeTaskDetails.completed_at).toLocaleDateString() : 'Open'}
                </div>
              </div>
            </div>

            {/* Discussion Thread */}
            <div style={{ borderTop: '1px solid #eaecf0', paddingTop: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <MessageSquare size={15} style={{ color: '#635bff' }} />
                <strong style={{ fontSize: 12, color: '#1e293b' }}>Discussion & Updates</strong>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {(taskComments[activeTaskDetails.id] || []).map((c) => (
                  <div
                    key={c.id}
                    style={{ background: '#f8fafc', padding: 8, borderRadius: 6, fontSize: 11 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b', marginBottom: 2 }}>
                      <strong>{c.author}</strong>
                      <small>{c.time}</small>
                    </div>
                    <div style={{ color: '#334155' }}>{c.text}</div>
                  </div>
                ))}
                {!(taskComments[activeTaskDetails.id]?.length) && (
                  <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
                    No updates yet. Post a comment below.
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Add an update or note..."
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addComment(activeTaskDetails.id);
                  }}
                  style={{
                    flex: 1,
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    padding: '6px 10px',
                    fontSize: 12,
                  }}
                />
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => addComment(activeTaskDetails.id)}
                >
                  Send
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setActiveTaskDetails(null)}
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Creation and Action Modals */}
      {modal && (
        <Modal
          title={
            modal === 'organization'
              ? 'Create organization'
              : modal === 'edit-org'
              ? 'Edit organization'
              : modal === 'share-link'
              ? 'Share invitation link'
              : modal === 'project'
              ? 'Create project'
              : modal === 'task'
              ? 'Create task'
              : modal === 'department'
              ? 'Create department'
              : 'Invite a team member'
          }
          onClose={() => setModal('')}
        >
          {modal === 'share-link' ? (
            <div className="form-stack">
              <p className="hint">Your invitation is ready. Copy this secure link and share it with your teammate.</p>
              <Field label="Invitation URL">
                <input
                  type="text"
                  readOnly
                  value={shareLink}
                  onFocus={(e) => e.target.select()}
                  onClick={(e) => (e.target as any).select()}
                />
              </Field>
              <button
                type="button"
                className="primary-button full"
                onClick={async () => {
                  const copied = await copyTextToClipboard(shareLink);
                  setNotice(copied ? 'Invitation link copied.' : 'Please select and copy the link above.');
                }}
              >
                Copy invitation link
              </button>
              <button type="button" className="secondary-button full" onClick={() => setModal('')}>
                Done
              </button>
            </div>
          ) : modal === 'project' ? (
            <form className="form-stack" onSubmit={createProject}>
              <Field label="Project name">
                <input
                  required
                  maxLength={160}
                  value={projectForm.name}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  placeholder="e.g. Q4 Cloud Migration"
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={3}
                  value={projectForm.description}
                  onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                  placeholder="Key objectives and delivery milestones..."
                />
              </Field>
              <Field label="Status">
                <select
                  value={projectForm.status}
                  onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value })}
                >
                  <option value="planning">Planning</option>
                  <option value="active">Active</option>
                  <option value="on_hold">On hold</option>
                  <option value="completed">Completed</option>
                </select>
              </Field>
              <Field label="Department">
                <select
                  value={projectForm.department}
                  onChange={(e) => setProjectForm({ ...projectForm, department: e.target.value })}
                >
                  <option value="">No department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Due date">
                <input
                  type="date"
                  value={projectForm.due_date}
                  onChange={(e) => setProjectForm({ ...projectForm, due_date: e.target.value })}
                />
              </Field>
              <button className="primary-button full" disabled={busy}>
                {busy ? 'Creating...' : 'Create project'}
              </button>
            </form>
          ) : modal === 'department' ? (
            <form className="form-stack" onSubmit={createDepartment}>
              <Field label="Department name">
                <input
                  required
                  maxLength={100}
                  value={departmentForm.name}
                  onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })}
                  placeholder="e.g. Engineering, Product Design"
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={3}
                  value={departmentForm.description}
                  onChange={(e) => setDepartmentForm({ ...departmentForm, description: e.target.value })}
                />
              </Field>
              <button className="primary-button full" disabled={busy}>
                {busy ? 'Creating...' : 'Create department'}
              </button>
            </form>
          ) : modal === 'task' ? (
            <form className="form-stack" onSubmit={createTask}>
              <Field label="Project">
                <select
                  required
                  value={taskForm.project}
                  onChange={(e) => setTaskForm({ ...taskForm, project: e.target.value })}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Task title">
                <input
                  required
                  maxLength={180}
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  placeholder="What needs to be delivered?"
                />
              </Field>
              <Field label="Description">
                <textarea
                  rows={3}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                />
              </Field>
              <div className="two-col">
                <Field label="Priority">
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </Field>
                <Field label="Assignee">
                  <select
                    value={taskForm.assignee}
                    onChange={(e) => setTaskForm({ ...taskForm, assignee: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.email}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Due date">
                <input
                  type="date"
                  value={taskForm.due_date}
                  onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                />
              </Field>
              <button className="primary-button full" disabled={busy || !projects.length}>
                {busy ? 'Creating...' : 'Create task'}
              </button>
            </form>
          ) : modal === 'organization' || modal === 'edit-org' ? (
            <form className="form-stack" onSubmit={modal === 'organization' ? createOrganization : saveOrganization}>
              <Field label="Organization name">
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={orgForm.name}
                  onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                  placeholder="e.g. Acme Cloud Corp"
                />
              </Field>
              <Field label="Description">
                <textarea
                  value={orgForm.description}
                  onChange={(e) => setOrgForm({ ...orgForm, description: e.target.value })}
                  rows={3}
                  placeholder="What does this workspace manage?"
                />
              </Field>
              <button className="primary-button full" disabled={busy}>
                {busy ? 'Saving...' : 'Save organization'}
              </button>
            </form>
          ) : (
            <form className="form-stack" onSubmit={inviteMember}>
              <Field label="Member email">
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="teammate@example.com"
                />
              </Field>
              <Field label="Role">
                <select
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                >
                  <option value="member">Member</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>
              <p className="hint">
                A 7-day secure invitation token will be generated. The invitee must authenticate using the invited email.
              </p>
              <button className="primary-button full" disabled={busy}>
                {busy ? 'Creating...' : 'Create invitation'}
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

// ----------------------------------------------------
// Sub-components & Pages
// ----------------------------------------------------

function AuthScreen({
  onSubmit,
  busy,
  error,
}: {
  onSubmit: (mode: 'login' | 'register', form: any) => void;
  busy: boolean;
  error: string;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({
    email: '',
    first_name: '',
    last_name: '',
    password: '',
    password_confirm: '',
  });

  const change = (k: string, v: string) => setForm((s) => ({ ...s, [k]: v }));

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand auth-brand">
          <span className="brand-mark">S</span>
          <span>SaaSFlow</span>
        </div>
        <p className="eyebrow">Enterprise Multi-Tenant SaaS Platform</p>
        <h1>{mode === 'login' ? 'Sign in to your workspace' : 'Create an account'}</h1>
        <p className="subheading">
          {mode === 'login'
            ? 'Manage organizations, projects, RBAC, and analytics.'
            : 'Get started with isolated tenant workspaces.'}
        </p>

        {error && <div className="alert error">{error}</div>}

        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(mode, form);
          }}
        >
          {mode === 'register' && (
            <div className="two-col">
              <Field label="First name">
                <input
                  required
                  value={form.first_name}
                  onChange={(e) => change('first_name', e.target.value)}
                  placeholder="First name"
                />
              </Field>
              <Field label="Last name">
                <input
                  required
                  value={form.last_name}
                  onChange={(e) => change('last_name', e.target.value)}
                  placeholder="Last name"
                />
              </Field>
            </div>
          )}

          <Field label="Email address">
            <input
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => change('email', e.target.value)}
              placeholder="you@company.com"
            />
          </Field>

          <Field label="Password">
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={form.password}
              onChange={(e) => change('password', e.target.value)}
              placeholder="At least 8 characters"
            />
          </Field>

          {mode === 'register' && (
            <Field label="Confirm password">
              <input
                type="password"
                required
                value={form.password_confirm}
                onChange={(e) => change('password_confirm', e.target.value)}
                placeholder="Repeat password"
              />
            </Field>
          )}

          <button className="primary-button full" disabled={busy}>
            {busy ? 'Authenticating...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? 'New to SaaSFlow?' : 'Already have an account?'}
          <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close modal" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function EmptyWorkspace({
  onCreate,
  onAccept,
  initialToken,
}: {
  onCreate: () => void;
  onAccept: (token: string) => void;
  initialToken: string;
}) {
  const [token, setToken] = useState(initialToken || '');
  useEffect(() => {
    if (initialToken) setToken(initialToken);
  }, [initialToken]);

  return (
    <div className="empty-state" style={{ minHeight: '50vh' }}>
      <div className="empty-icon large">
        <Building2 size={30} />
      </div>
      <h2>Create your first workspace</h2>
      <p>
        Your organizations, team members and project delivery boards will appear here. Create a workspace or accept an
        invitation.
      </p>
      <button className="primary-button" onClick={onCreate}>
        <Plus size={15} /> Create workspace
      </button>

      <div style={{ marginTop: 24, width: 'min(100%, 420px)', textAlign: 'left' }} className="panel">
        <strong style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>Have an invitation link?</strong>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            style={{ flex: 1, padding: 8, fontSize: 12, border: '1px solid #cbd5e1', borderRadius: 6 }}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste invitation token here"
          />
          <button className="secondary-button" disabled={!token} onClick={() => onAccept(token)}>
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}

function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="subheading">{description}</p>
      </div>
      {action}
    </div>
  );
}

function Metric({ title, value, note, icon }: { title: string; value: any; note: string; icon: React.ReactNode }) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function Overview({
  data,
  user,
  onInvite,
  onPage,
  onRefresh,
}: {
  data: any;
  user: any;
  onInvite: () => void;
  onPage: (p: string) => void;
  onRefresh: () => void;
}) {
  if (!data) return <div className="empty-state"><p>Loading workspace overview...</p></div>;

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE OVERVIEW"
        title={`Welcome back, ${user.first_name || 'there'}`}
        description={`Live telemetry and organization status for ${data.organization.name}.`}
        action={
          <button className="primary-button" onClick={onInvite}>
            <Plus size={15} /> Invite member
          </button>
        }
      />

      <div className="notice">
        <ShieldCheck size={18} />
        <div>
          <b>Tenant Isolation & Security Active</b>
          <p>
            Organization boundaries are guarded by membership verification on every API request. Role:{' '}
            <strong style={{ textTransform: 'capitalize' }}>{data.organization.role}</strong>.
          </p>
        </div>
        <button className="icon-button" aria-label="Refresh workspace" onClick={onRefresh}>
          <RefreshCw size={15} />
        </button>
      </div>

      <div className="metrics">
        <Metric title="Team members" value={data.team_members} note="Active organization users" icon={<Users size={16} />} />
        <Metric title="Active invites" value={data.active_invitations} note="Pending email acceptance" icon={<Mail size={16} />} />
        <Metric
          title="Current Plan"
          value={data.subscription?.plan?.toUpperCase() || 'FREE'}
          note={`Status: ${data.subscription?.status || 'Active'}`}
          icon={<CreditCard size={16} />}
        />
        <Metric
          title="Workspaces"
          value={data.organizations}
          note="Accessible organizations"
          icon={<Building2 size={16} />}
        />
      </div>

      <div className="lower-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Recent Audit Activity</h3>
              <p>Key events across your organization</p>
            </div>
            <button className="secondary-button" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => onPage('Activity')}>
              View all <ArrowUpRight size={13} />
            </button>
          </div>
          <ActivityList items={data.recent_activity} />
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Workspace Parameters</h3>
              <p>Organization configuration</p>
            </div>
          </div>
          <div className="detail-row">
            <span>Name</span>
            <b>{data.organization.name}</b>
          </div>
          <div className="detail-row">
            <span>Slug</span>
            <code>{data.organization.slug}</code>
          </div>
          <div className="detail-row">
            <span>Your Role</span>
            <b style={{ textTransform: 'capitalize' }}>{data.organization.role}</b>
          </div>
          <div className="detail-row">
            <span>Billing Tier</span>
            <span className={`plan-badge ${data.organization.plan}`}>{data.organization.plan}</span>
          </div>
        </section>
      </div>
    </>
  );
}

function ProjectsPage({
  projects,
  tasks,
  members,
  departments,
  user,
  canManage,
  canAdmin,
  onCreateProject,
  onCreateTask,
  onCreateDepartment,
  onTaskStatus,
  onProjectStatus,
  onDeleteProject,
  onDeleteTask,
  onSelectTask,
}: any) {
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTasks = useMemo(() => {
    return filterTasks(tasks, {
      status: statusFilter,
      priority: priorityFilter,
      search: searchQuery,
    });
  }, [tasks, statusFilter, priorityFilter, searchQuery]);

  const metrics = useMemo(() => calculateDeliveryMetrics(tasks), [tasks]);

  const kanbanColumns: { id: string; label: string; count: number }[] = [
    { id: 'todo', label: 'To do', count: filteredTasks.filter((t: any) => t.status === 'todo').length },
    { id: 'in_progress', label: 'In progress', count: filteredTasks.filter((t: any) => t.status === 'in_progress').length },
    { id: 'blocked', label: 'Blocked', count: filteredTasks.filter((t: any) => t.status === 'blocked').length },
    { id: 'done', label: 'Done', count: filteredTasks.filter((t: any) => t.status === 'done').length },
  ];

  return (
    <>
      <PageHeader
        eyebrow="DELIVERY PLATFORM"
        title="Projects & Tasks"
        description="Organize work, manage departmental initiatives, and advance tasks through delivery cycles."
        action={
          <div className="button-row">
            {canAdmin && (
              <button className="secondary-button" onClick={onCreateDepartment}>
                <Plus size={14} /> Department
              </button>
            )}
            {canManage && (
              <button className="secondary-button" onClick={onCreateProject}>
                <Plus size={14} /> New project
              </button>
            )}
            <button className="primary-button" disabled={!projects.length} onClick={onCreateTask}>
              <Plus size={14} /> New task
            </button>
          </div>
        }
      />

      <div className="metrics">
        <Metric title="Projects" value={projects.length} icon={<FolderKanban size={16} />} note="In this workspace" />
        <Metric title="Total Tasks" value={metrics.total} icon={<ClipboardList size={16} />} note="Across all projects" />
        <Metric title="Completed" value={metrics.completed} icon={<Check size={16} />} note="Delivered work" />
        <Metric title="Completion Rate" value={`${metrics.completionRate}%`} icon={<Activity size={16} />} note="Sprint delivery progress" />
      </div>

      {/* Projects Section */}
      <div className="section-heading">
        <h2>Active Projects ({projects.length})</h2>
        <span style={{ fontSize: 11, color: '#667085' }}>{departments.length} departments</span>
      </div>

      <div className="project-grid">
        {projects.map((p: any) => {
          const progress = p.task_count ? Math.round((p.completed_task_count / p.task_count) * 100) : 0;
          return (
            <article className="panel project-card" key={p.id}>
              <div className="project-card-head">
                <select
                  className="inline-select"
                  value={p.status}
                  onChange={(e) => onProjectStatus(p, e.target.value)}
                  disabled={!canManage}
                  aria-label={`Project status for ${p.name}`}
                >
                  <option value="planning">Planning</option>
                  <option value="active">Active</option>
                  <option value="on_hold">On hold</option>
                  <option value="completed">Completed</option>
                </select>
                <small style={{ color: '#64748b' }}>Owner: {p.owner_email}</small>
                {canAdmin && (
                  <button
                    className="icon-button danger"
                    title="Delete project"
                    aria-label={`Delete project ${p.name}`}
                    onClick={() => onDeleteProject(p)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              <h3>{p.name}</h3>
              <p>{p.description || 'No project description provided.'}</p>
              {p.department_name && <small className="table-sub">Department: {p.department_name}</small>}
              <div className="progress-track">
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="project-meta">
                <span>
                  {p.completed_task_count || 0}/{p.task_count || 0} tasks done ({progress}%)
                </span>
                <span>{p.due_date ? `Due ${new Date(p.due_date).toLocaleDateString()}` : 'No due date'}</span>
              </div>
            </article>
          );
        })}
        {!projects.length && (
          <div className="panel empty-state">
            <div className="empty-icon">
              <FolderKanban size={20} />
            </div>
            <b>No projects yet</b>
            <p>Create a project to start planning sprints and assigning tasks.</p>
            {canManage && (
              <button className="primary-button" onClick={onCreateProject}>
                Create first project
              </button>
            )}
          </div>
        )}
      </div>

      {/* Task Delivery Section with Kanban & List View */}
      <div className="section-heading" style={{ marginTop: 32 }}>
        <h2>Task Workstream</h2>
        <div className="view-toggle">
          <button
            type="button"
            className={`view-toggle-button ${viewMode === 'kanban' ? 'active' : ''}`}
            onClick={() => setViewMode('kanban')}
          >
            <Kanban size={14} /> Kanban
          </button>
          <button
            type="button"
            className={`view-toggle-button ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <TableIcon size={14} /> List
          </button>
        </div>
      </div>

      {/* Controls / Filter Bar */}
      <div className="kanban-controls">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="search-box">
            <Search size={14} />
            <input
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select
            className="inline-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter tasks by status"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To do</option>
            <option value="in_progress">In progress</option>
            <option value="blocked">Blocked</option>
            <option value="done">Done</option>
          </select>
          <select
            className="inline-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter tasks by priority"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
        <span style={{ fontSize: 11, color: '#64748b' }}>
          Showing {filteredTasks.length} of {tasks.length} tasks
        </span>
      </div>

      {/* Kanban Mode */}
      {viewMode === 'kanban' ? (
        <div className="kanban-grid">
          {kanbanColumns.map((col) => {
            const colTasks = filteredTasks.filter((t: any) => t.status === col.id);
            return (
              <div className="kanban-column" key={col.id}>
                <div className="kanban-col-head">
                  <div className="kanban-col-title">
                    <span>{col.label}</span>
                    <span className="kanban-count">{col.count}</span>
                  </div>
                </div>

                {colTasks.map((t: any) => {
                  const proj = projects.find((p: any) => p.id === t.project);
                  const isOverdue = t.due_date && t.due_date < new Date().toISOString().split('T')[0] && t.status !== 'done';
                  return (
                    <div
                      key={t.id}
                      className="kanban-card"
                      onClick={() => onSelectTask(t)}
                    >
                      <div className="kanban-card-top">
                        <span className="project-tag">{proj?.name || 'Project'}</span>
                        <span className={`priority-pill ${t.priority}`}>{t.priority}</span>
                      </div>
                      <h4>{t.title}</h4>
                      {t.description && <p>{t.description}</p>}
                      <div className="kanban-card-footer">
                        <span>{t.assignee_email ? t.assignee_email.split('@')[0] : 'Unassigned'}</span>
                        {isOverdue ? (
                          <span className="overdue-tag">
                            <Clock3 size={11} /> Overdue
                          </span>
                        ) : t.due_date ? (
                          <span>Due {new Date(t.due_date).toLocaleDateString()}</span>
                        ) : (
                          <span>No due date</span>
                        )}
                      </div>
                      {/* Quick Move Action */}
                      <div
                        style={{ display: 'flex', justifyContent: 'flex-end', gap: 4, marginTop: 4 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          className="inline-select"
                          style={{ fontSize: 10, padding: '2px 4px' }}
                          value={t.status}
                          onChange={(e) => onTaskStatus(t, e.target.value)}
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="blocked">Blocked</option>
                          <option value="done">Done</option>
                        </select>
                        {canManage && (
                          <button
                            className="icon-button danger"
                            style={{ width: 22, height: 22 }}
                            title="Delete task"
                            onClick={() => onDeleteTask(t)}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {!colTasks.length && (
                  <div style={{ textAlign: 'center', padding: '32px 12px', color: '#94a3b8', fontSize: 12 }}>
                    No tasks in {col.label.toLowerCase()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Table Mode */
        <div className="panel table-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((t: any) => (
                  <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => onSelectTask(t)}>
                    <td>
                      <b>{t.title}</b>
                      {t.description && <small className="table-sub">{t.description}</small>}
                    </td>
                    <td>{projects.find((p: any) => p.id === t.project)?.name || 'Project'}</td>
                    <td>{t.assignee_email || 'Unassigned'}</td>
                    <td>
                      <span className={`priority-pill ${t.priority}`}>{t.priority}</span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <select
                        className="inline-select"
                        value={t.status}
                        onChange={(e) => onTaskStatus(t, e.target.value)}
                      >
                        <option value="todo">To do</option>
                        <option value="in_progress">In progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="done">Done</option>
                      </select>
                    </td>
                    <td>{t.due_date ? new Date(t.due_date).toLocaleDateString() : '—'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {canManage && (
                        <button
                          className="icon-button danger"
                          title="Delete task"
                          onClick={() => onDeleteTask(t)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredTasks.length && (
              <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
                No tasks match the active filters.
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function OrganizationsPage({ organizations, current, onSelect, onCreate, onEdit, onDelete }: any) {
  return (
    <>
      <PageHeader
        eyebrow="MULTI-TENANCY"
        title="Organizations & Workspaces"
        description="Switch between enterprise workspaces or provision a new isolated organization."
        action={
          <button className="primary-button" onClick={onCreate}>
            <Plus size={15} /> New organization
          </button>
        }
      />
      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <h3>Your Organizations</h3>
            <p>{organizations.length} workspace{organizations.length === 1 ? '' : 's'} available</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Organization</th>
                <th>Role</th>
                <th>Plan</th>
                <th>Members</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((o: any) => (
                <tr key={o.id}>
                  <td>
                    <b>{o.name}</b>
                    <small className="table-sub">{o.slug}</small>
                  </td>
                  <td>
                    <span className="role-pill">{o.role}</span>
                  </td>
                  <td>
                    <span className={`plan-badge ${o.plan}`}>{o.plan}</span>
                  </td>
                  <td>{o.member_count}</td>
                  <td>{new Date(o.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="row-actions">
                      <button className="small-button" onClick={() => onSelect(o.id)}>
                        Open
                      </button>
                      {String(current?.id) === String(o.id) && (
                        <>
                          <button className="icon-button" title="Edit organization" onClick={onEdit}>
                            <Pencil size={14} />
                          </button>
                          {o.role === 'owner' && (
                            <button className="icon-button danger" title="Delete organization" onClick={onDelete}>
                              <Trash2 size={14} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function TeamPage({
  members,
  invitations,
  isAdmin,
  search,
  setSearch,
  onInvite,
  onRole,
  onRemove,
  onRevoke,
  onAccept,
  initialToken,
  onCopyLink,
}: any) {
  const [token, setToken] = useState(initialToken || '');
  useEffect(() => {
    if (initialToken) setToken(initialToken);
  }, [initialToken]);

  return (
    <>
      <PageHeader
        eyebrow="TEAM & ACCESS CONTROL"
        title="Team Members & Roles"
        description="RBAC authorization matrix: Owner, Admin, Manager, and Member permissions."
        action={
          isAdmin && (
            <button className="primary-button" onClick={onInvite}>
              <Plus size={15} /> Invite member
            </button>
          )
        }
      />

      <div className="panel table-panel">
        <div className="panel-heading">
          <div>
            <h3>Active Members</h3>
            <p>{members.length} team members in this workspace</p>
          </div>
          <div className="search-box">
            <Search size={14} />
            <input
              placeholder="Search members..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m: any) => (
                <tr key={m.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="avatar">{(m.first_name?.[0] || m.email[0]).toUpperCase()}</div>
                      <div>
                        <b>{[m.first_name, m.last_name].filter(Boolean).join(' ') || m.email}</b>
                        <small className="table-sub">{m.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    {isAdmin && m.role !== 'owner' ? (
                      <select
                        className="inline-select"
                        value={m.role}
                        onChange={(e) => onRole(m, e.target.value)}
                        aria-label={`Role for ${m.email}`}
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="member">Member</option>
                      </select>
                    ) : (
                      <span className="role-pill">{m.role}</span>
                    )}
                  </td>
                  <td>{new Date(m.joined_at).toLocaleDateString()}</td>
                  <td>
                    {isAdmin && m.role !== 'owner' && (
                      <button
                        className="icon-button danger"
                        onClick={() => onRemove(m)}
                        title="Remove member"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!members.length && (
            <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>No members match the query.</div>
          )}
        </div>
      </div>

      <div className="panel table-panel" style={{ marginTop: 24 }}>
        <div className="panel-heading">
          <div>
            <h3>Pending Invitations</h3>
            <p>Share secure 7-day tokens with colleagues.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Expires</th>
                <th>Invitation Link</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((i: any) => (
                <tr key={i.id}>
                  <td>{i.email}</td>
                  <td>
                    <span className="role-pill">{i.role}</span>
                  </td>
                  <td>
                    <span className={`status-tag ${i.status}`}>{i.status}</span>
                  </td>
                  <td>{new Date(i.expires_at).toLocaleDateString()}</td>
                  <td>
                    {i.status === 'pending' && i.token ? (
                      <button className="small-button" onClick={() => onCopyLink(i.token)}>
                        Copy Link
                      </button>
                    ) : (
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>
                        {i.status === 'pending' ? 'Admin only' : 'Expired'}
                      </span>
                    )}
                  </td>
                  <td>
                    {isAdmin && i.status === 'pending' && (
                      <button
                        className="small-button"
                        style={{ color: '#b42318' }}
                        onClick={() => onRevoke(i)}
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!invitations.length && (
            <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
              No invitations pending.
            </div>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 20 }}>
        <div className="panel-heading">
          <div>
            <h3>Accept an Invitation Token</h3>
            <p>Paste an invitation token to accept membership into an organization.</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, maxWidth: 500 }}>
          <input
            className="field input"
            style={{ flex: 1, padding: 8, fontSize: 12, border: '1px solid #cbd5e1', borderRadius: 6 }}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste invitation token"
          />
          <button className="secondary-button" disabled={!token} onClick={() => onAccept(token)}>
            Accept token
          </button>
        </div>
      </div>
    </>
  );
}

function NotificationsPage({ notifications, onRead }: { notifications: any[]; onRead: (n: any) => void }) {
  const unread = notifications.filter((n) => !n.is_read);
  return (
    <>
      <PageHeader
        eyebrow="INBOX"
        title="Notifications"
        description="Real-time in-app alerts on task assignments and team actions."
      />
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>Your Notifications</h3>
            <p>{unread.length} unread alerts</p>
          </div>
        </div>
        {notifications.length ? (
          notifications.map((n) => (
            <div className={`notification-row ${n.is_read ? 'read' : 'unread'}`} key={n.id}>
              <div>
                <b>{n.title}</b>
                <p>{n.message}</p>
                <small>
                  {new Date(n.created_at).toLocaleString()} · From: {n.actor_email || 'System'}
                </small>
              </div>
              {!n.is_read && (
                <button className="small-button" onClick={() => onRead(n)}>
                  Mark read
                </button>
              )}
            </div>
          ))
        ) : (
          <div className="empty-state">
            <div className="empty-icon">
              <Bell size={20} />
            </div>
            <b>All caught up</b>
            <p>You have no notifications at this time.</p>
          </div>
        )}
      </div>
    </>
  );
}

function AnalyticsPage({ analytics, tasks, projects, orgId, onError, onNotice }: any) {
  const download = async () => {
    try {
      const response = await fetch(`${API}/organizations/${orgId}/analytics/?format=csv`, {
        headers: { Authorization: `Bearer ${localStorage.getItem(tokenKey)}` },
      });
      if (!response.ok) throw new Error('Could not export report.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'saasflow-task-report.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotice('Task report exported as CSV with formula-injection mitigations.');
    } catch (e: any) {
      onError(e.message);
    }
  };

  const total = analytics?.task_count || 0;
  const taskStatus = analytics?.task_status || {};
  const projectStatus = analytics?.project_status || {};

  return (
    <>
      <PageHeader
        eyebrow="ANALYTICS & REPORTING"
        title="Delivery Metrics & Insights"
        description="Track portfolio health, overdue items, status distributions, and export auditable CSV records."
        action={
          <button className="primary-button" onClick={download}>
            Export Task CSV
          </button>
        }
      />

      <div className="metrics">
        <Metric title="Projects" value={analytics?.project_count || 0} icon={<FolderKanban size={16} />} note="Total projects" />
        <Metric title="Tasks" value={total} icon={<ClipboardList size={16} />} note="Total task records" />
        <Metric title="Completed Tasks" value={analytics?.completed_tasks || 0} icon={<Check size={16} />} note="Finished delivery items" />
        <Metric title="Overdue Work" value={analytics?.overdue_tasks || 0} icon={<Clock3 size={16} />} note="Open tasks past deadline" />
      </div>

      <div className="lower-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h3>Task Status Distribution</h3>
              <p>Visual workload breakdown across delivery stages</p>
            </div>
          </div>
          {[
            ['To do', 'todo', '#94a3b8'],
            ['In progress', 'in_progress', '#3b82f6'],
            ['Blocked', 'blocked', '#ef4444'],
            ['Done', 'done', '#10b981'],
          ].map(([label, key, color]) => {
            const count = taskStatus[key] || 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={key} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span>{label}</span>
                  <strong>
                    {count} ({pct}%)
                  </strong>
                </div>
                <div style={{ height: 6, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4 }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h3>Project Status Breakdown</h3>
              <p>Portfolio status distribution</p>
            </div>
          </div>
          {[
            ['Planning', 'planning'],
            ['Active', 'active'],
            ['On hold', 'on_hold'],
            ['Completed', 'completed'],
          ].map(([label, key]) => (
            <div className="detail-row" key={key}>
              <span>{label}</span>
              <b>{projectStatus[key] || 0}</b>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function ActivityPage({ activities }: { activities: any[] }) {
  return (
    <>
      <PageHeader
        eyebrow="AUDIT TRAIL"
        title="Organization Activity"
        description="Immutable chronological record of organization mutations, task deliveries, and membership changes."
      />
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>Audit Events</h3>
            <p>{activities.length} recent events recorded</p>
          </div>
        </div>
        <ActivityList items={activities} detailed />
      </div>
    </>
  );
}

function ActivityList({ items = [], detailed = false }: { items: any[]; detailed?: boolean }) {
  return items.length ? (
    <div className="activity-list">
      {items.map((a) => (
        <div className="activity-item" key={a.id}>
          <div className="activity-dot">
            <Activity size={14} />
          </div>
          <div className="activity-copy">
            <b>{a.description}</b>
            {detailed && <small>{a.action} · Actor: {a.actor_email || 'System'}</small>}
            <small>{new Date(a.created_at).toLocaleString()}</small>
          </div>
        </div>
      ))}
    </div>
  ) : (
    <div className="empty-state">
      <div className="empty-icon">
        <Activity size={20} />
      </div>
      <b>No activity recorded</b>
      <p>Organization events will log automatically here.</p>
    </div>
  );
}

function BillingPage({ billing, current, onChange, busy, canManage }: any) {
  const plans = billing?.plans || [];
  const currentPlanId = billing?.subscription?.plan || current?.plan || 'free';

  return (
    <>
      <PageHeader
        eyebrow="SUBSCRIPTION & TIER MANAGEMENT"
        title="Billing & Capacity Plans"
        description="Select the subscription tier suited for your organization scale and project delivery needs."
      />

      <div className="billing-current panel">
        <div>
          <span className="eyebrow">CURRENT TIER</span>
          <h2 style={{ textTransform: 'capitalize', margin: '4px 0 6px' }}>{currentPlanId} Plan</h2>
          <p className="subheading">
            Status: <strong>{billing?.subscription?.status || 'Active'}</strong> · Provider:{' '}
            {billing?.subscription?.provider || 'Stripe Verified'}
          </p>
        </div>
        <span className={`plan-badge ${currentPlanId}`}>{currentPlanId}</span>
      </div>

      <div className="plan-grid">
        {plans.map((p: any) => {
          const isSelected = p.id === currentPlanId;
          return (
            <div className={`plan-card ${isSelected ? 'selected' : ''}`} key={p.id}>
              <div className="plan-top">
                <h3>{p.name}</h3>
                {p.id === 'pro' && <span className="popular">MOST POPULAR</span>}
              </div>
              <strong>{money(p.price)}</strong>
              <p className="plan-desc">
                {p.id === 'free'
                  ? 'For small teams getting started'
                  : p.id === 'pro'
                  ? 'For scaling teams requiring speed'
                  : 'For enterprise scale & custom SLA'}
              </p>
              <ul>
                {p.features.map((f: string) => (
                  <li key={f}>
                    <Check size={14} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                className={isSelected ? 'secondary-button' : 'primary-button'}
                disabled={busy || !canManage || isSelected}
                onClick={() => onChange(p.id)}
              >
                {isSelected ? 'Current Plan' : `Upgrade to ${p.name}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="notice" style={{ marginTop: 24 }}>
        <LockKeyhole size={18} />
        <div>
          <b>Stripe Webhook & Idempotency Ready</b>
          <p>
            Payment events verify signatures and maintain event-ID idempotency to guarantee duplicate webhooks are
            never applied twice.
          </p>
        </div>
      </div>
    </>
  );
}


function SettingsPage({ profile, setProfile, org, onSave, onPasswordChange, onEditOrg, onDeleteOrg }: any) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow="PREFERENCES & SECURITY"
        title="Account & Organization Settings"
        description="Manage your user identity credentials and organization metadata."
      />

      <div className="settings-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        {/* Personal Profile Form */}
        <form className="panel form-stack" onSubmit={onSave}>
          <div className="panel-heading">
            <div>
              <h3>Personal Identity</h3>
              <p>Update your first and last name</p>
            </div>
            <UserRound size={18} style={{ color: '#635bff' }} />
          </div>
          <Field label="Email address (Login ID)">
            <input value={profile?.email || ''} disabled style={{ background: '#f8fafc' }} />
          </Field>
          <div className="two-col">
            <Field label="First name">
              <input
                value={profile?.first_name || ''}
                onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
              />
            </Field>
            <Field label="Last name">
              <input
                value={profile?.last_name || ''}
                onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
              />
            </Field>
          </div>
          <button className="primary-button">Save profile</button>
        </form>

        {/* Organization Information */}
        <div className="panel form-stack">
          <div className="panel-heading">
            <div>
              <h3>Organization Scope</h3>
              <p>Active tenant workspace metadata</p>
            </div>
            <Building2 size={18} style={{ color: '#635bff' }} />
          </div>
          <Field label="Organization name">
            <input value={org?.name || ''} disabled style={{ background: '#f8fafc' }} />
          </Field>
          <Field label="Tenant slug">
            <input value={org?.slug || ''} disabled style={{ background: '#f8fafc' }} />
          </Field>
          <Field label="Your role">
            <input value={org?.role || ''} disabled style={{ background: '#f8fafc', textTransform: 'capitalize' }} />
          </Field>
          <div className="button-row">
            <button type="button" className="secondary-button" onClick={onEditOrg}>
              Edit organization
            </button>
            {org?.role === 'owner' && (
              <button type="button" className="danger-button" onClick={onDeleteOrg}>
                Delete organization
              </button>
            )}
          </div>
        </div>

        {/* Change Password Form */}
        <form
          className="panel form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setPasswordBusy(true);
            try {
              await onPasswordChange(oldPassword, newPassword);
              setOldPassword('');
              setNewPassword('');
            } catch (err: any) {
              // Graceful error display without window.alert
            } finally {
              setPasswordBusy(false);
            }
          }}
        >
          <div className="panel-heading">
            <div>
              <h3>Security & Password</h3>
              <p>Change your account password</p>
            </div>
            <LockKeyhole size={18} style={{ color: '#635bff' }} />
          </div>
          <Field label="Current password">
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="Enter current password"
            />
          </Field>
          <Field label="New password">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </Field>
          <button className="secondary-button" disabled={passwordBusy}>
            {passwordBusy ? 'Updating...' : 'Update password'}
          </button>
        </form>
      </div>
    </>
  );
}
