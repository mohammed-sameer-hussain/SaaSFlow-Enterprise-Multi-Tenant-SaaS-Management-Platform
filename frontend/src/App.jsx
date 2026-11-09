import { useCallback, useEffect, useMemo, useState } from "react";

import {

  Activity, Building2, CreditCard, LayoutDashboard, Settings, Users, ShieldCheck, FolderKanban, ClipboardList, Bell, BarChart3,

  ArrowUpRight, LogOut, Plus, Search, RefreshCw, Trash2, Pencil, X, Check,

  Mail, ChevronDown, CircleHelp, LockKeyhole, UserRound, Clock3, AlertCircle

} from "lucide-react";



const API = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

const tokenKey = "saasflow_access";

const refreshKey = "saasflow_refresh";



async function api(path, options = {}) {

  const access = localStorage.getItem(tokenKey);

  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };

  if (access) headers.Authorization = `Bearer ${access}`;

  let response = await fetch(`${API}${path}`, { ...options, headers });

  if (response.status === 401 && localStorage.getItem(refreshKey) && !options._retried) {

    const refreshResponse = await fetch(`${API.replace("/api/v1", "")}/api/token/refresh/`, {

      method: "POST", headers: { "Content-Type": "application/json" },

      body: JSON.stringify({ refresh: localStorage.getItem(refreshKey) })

    });

    if (refreshResponse.ok) {

      const data = await refreshResponse.json();

      localStorage.setItem(tokenKey, data.access);

      return api(path, { ...options, _retried: true });

    }

  }

  const data = response.status === 204 ? null : await response.json().catch(() => ({}));

  if (!response.ok) {

    const message = data?.detail || Object.entries(data || {}).map(([k,v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") || `Request failed (${response.status})`;

    throw new Error(message);

  }

  return data;

}

const initials = (user) => `${user?.first_name?.[0] || user?.email?.[0] || "S"}`.toUpperCase();

const money = (n) => n === 0 ? "Free" : `$${n}/mo`;

// Clipboard API is not available in every browser/context. Use a textarea fallback.
async function copyTextToClipboard(value) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Continue to the legacy fallback below.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  let copied = false;
  try { copied = document.execCommand("copy"); } catch { copied = false; }
  document.body.removeChild(textarea);
  return copied;
}

function buildInvitationUrl(token) {
  const configuredBase = import.meta.env.VITE_APP_URL || window.location.origin;
  const base = configuredBase.replace(/\/$/, "");
  return `${base}/?invite=${encodeURIComponent(token)}`;
}



export default function App() {

  const [user, setUser] = useState(null);

  const [organizations, setOrganizations] = useState([]);

  const [orgId, setOrgId] = useState(localStorage.getItem("saasflow_org") || "");

  const [page, setPage] = useState("Overview");

  const [dashboard, setDashboard] = useState(null);

  const [members, setMembers] = useState([]);

  const [invitations, setInvitations] = useState([]);

  const [activities, setActivities] = useState([]);

  const [billing, setBilling] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const [modal, setModal] = useState("");

  const [editingOrg, setEditingOrg] = useState(null);

  const [orgForm, setOrgForm] = useState({ name: "", description: "" });

  const [inviteForm, setInviteForm] = useState({ email: "", role: "member" });
  const [shareLink, setShareLink] = useState("");
  const [projectForm, setProjectForm] = useState({name:"",description:"",status:"planning",department:"",due_date:""});
  const [taskForm, setTaskForm] = useState({project:"",title:"",description:"",priority:"medium",status:"todo",assignee:"",due_date:""});
  const [departmentForm, setDepartmentForm] = useState({name:"",description:""});

  const [search, setSearch] = useState("");

  const [inviteTokenFromUrl] = useState(() => new URLSearchParams(window.location.search).get("invite") || "");



  const currentOrg = useMemo(() => organizations.find(o => String(o.id) === String(orgId)) || organizations[0] || null, [organizations, orgId]);

  const auth = Boolean(localStorage.getItem(tokenKey));

  useEffect(() => {
    if (auth && inviteTokenFromUrl) setPage("Team members");
  }, [auth, inviteTokenFromUrl]);



  const loadOrganizations = useCallback(async () => {

    const list = await api("/organizations/");

    setOrganizations(list);

    if (list.length) {

      const selected = list.find(o => String(o.id) === String(orgId)) || list[0];

      setOrgId(String(selected.id));

      localStorage.setItem("saasflow_org", String(selected.id));

    } else {

      setOrgId("");

      localStorage.removeItem("saasflow_org");

    }

    return list;

  }, [orgId]);



  const loadOrgData = useCallback(async (id) => {

    if (!id) return;

    const [dash, memberList, inviteList, activityList, bill, projectList, taskList, departmentList, notificationList, analyticsData] = await Promise.all([

      api(`/organizations/${id}/dashboard/`),

      api(`/organizations/${id}/members/`),

      api(`/organizations/${id}/invitations/`),

      api(`/organizations/${id}/activity/`),

      api(`/organizations/${id}/billing/`),
      api(`/organizations/${id}/projects/`),
      api(`/organizations/${id}/tasks/`),
      api(`/organizations/${id}/departments/`),
      api(`/organizations/${id}/notifications/`),
      api(`/organizations/${id}/analytics/`)

    ]);

    setDashboard(dash); setMembers(memberList); setInvitations(inviteList);
    setActivities(activityList); setBilling(bill);
    setProjects(projectList); setTasks(taskList); setDepartments(departmentList);
    setNotifications(notificationList); setAnalytics(analyticsData);

  }, []);

  useEffect(() => {
    if (auth && orgId) {
      loadOrgData(orgId).catch((e) => setError(e.message));
    }
  }, [auth, orgId, loadOrgData]);

  const loadProfile = useCallback(async () => {

    const p = await api("/profile/");

    setProfile(p); setUser(p); return p;

  }, []);



  const loadAll = useCallback(async () => {

    setLoading(true); setError("");

    try {

      await loadProfile();

      const list = await loadOrganizations();

      const id = list.find(o => String(o.id) === String(localStorage.getItem("saasflow_org")))?.id || list[0]?.id;

      if (id) await loadOrgData(id);

    } catch (e) {

      setError(e.message);

      if (/token|credentials|authenticate/i.test(e.message)) logout();

    } finally { setLoading(false); }

  }, [loadProfile, loadOrganizations, loadOrgData]);



  useEffect(() => {

    if (auth) loadAll(); else setLoading(false);

  }, []); // initial session restoration



  useEffect(() => {

    if (auth && orgId) loadOrgData(orgId).catch(e => setError(e.message));

  }, [orgId]);



  function logout() {

    const refresh = localStorage.getItem(refreshKey);

    const access = localStorage.getItem(tokenKey);

    if (refresh && access) fetch(`${API}/auth/logout/`, {

      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },

      body: JSON.stringify({ refresh })

    }).catch(() => {});

    localStorage.removeItem(tokenKey); localStorage.removeItem(refreshKey); localStorage.removeItem("saasflow_org");

    setUser(null); setOrganizations([]); setDashboard(null); setPage("Overview");

  }



  async function handleAuth(mode, values) {

    setBusy(true); setError("");

    try {

      if (mode === "register") {

        await api("/auth/register/", { method: "POST", body: JSON.stringify(values) });

      }

      const data = await api("/auth/login/", { method: "POST", body: JSON.stringify({ email: values.email, password: values.password }) });

      localStorage.setItem(tokenKey, data.access); localStorage.setItem(refreshKey, data.refresh);

      setUser(data.user);

      if (inviteTokenFromUrl) {
        await api("/invitations/accept/", {
          method: "POST",
          body: JSON.stringify({ token: inviteTokenFromUrl })
        });
        window.history.replaceState({}, "", window.location.pathname);
      }
      await loadAll();

    } catch (e) { setError(e.message); }

    finally { setBusy(false); }

  }



  async function createOrganization(e) {

    e.preventDefault(); setBusy(true); setError("");

    try {

      const result = await api("/organizations/", { method: "POST", body: JSON.stringify(orgForm) });

      const list = await loadOrganizations();

      setOrgId(String(result.id)); localStorage.setItem("saasflow_org", String(result.id));

      await loadOrgData(result.id); setModal(""); setOrgForm({name:"",description:""});

      setNotice("Organization created successfully."); setPage("Overview");

    } catch(e) { setError(e.message); } finally { setBusy(false); }

  }

  async function saveOrganization(e) {

    e.preventDefault(); if (!currentOrg) return;

    setBusy(true);

    try {

      await api(`/organizations/${currentOrg.id}/`, { method: "PATCH", body: JSON.stringify(orgForm) });

      await loadOrganizations(); await loadOrgData(currentOrg.id);

      setModal(""); setNotice("Organization updated.");

    } catch(e) { setError(e.message); } finally { setBusy(false); }

  }

  async function deleteOrganization() {

    if (!currentOrg || !confirm(`Delete ${currentOrg.name}? This permanently removes its workspace data.`)) return;

    setBusy(true);

    try {

      await api(`/organizations/${currentOrg.id}/`, { method: "DELETE" });

      const list = await loadOrganizations();

      if (list[0]) await loadOrgData(list[0].id); else setDashboard(null);

      setPage("Organizations"); setNotice("Organization deleted.");

    } catch(e) { setError(e.message); } finally { setBusy(false); }

  }

  async function inviteMember(e) {
    e.preventDefault();
    if (!orgId) {
      setError("Select or create a workspace before inviting a teammate.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const invitation = await api(`/organizations/${orgId}/invitations/`, {
        method: "POST",
        body: JSON.stringify(inviteForm),
      });

      if (!invitation?.token) {
        throw new Error("The server created no invitation token. Check InvitationSerializer in the backend.");
      }

      const link = buildInvitationUrl(invitation.token);
      setShareLink(link);
      setModal("share-link");
      setInviteForm({ email: "", role: "member" });

      const copied = await copyTextToClipboard(link);
      setNotice(
        copied
          ? "Invitation created and link copied. You can now share it."
          : "Invitation created. The link is displayed below; select it and copy manually if needed."
      );

      // Refresh the invitation list without losing the generated link if refresh fails.
      try { await loadOrgData(orgId); }
      catch (refreshError) { setError(`Invitation was created, but the list could not refresh: ${refreshError.message}`); }
    } catch (e) {
      setError(e.message || "Could not create the invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitationLink(token) {
    if (!token) {
      setError("This invitation does not contain a token. Refresh the page and try again.");
      return;
    }

    const link = buildInvitationUrl(token);
    setShareLink(link);
    setModal("share-link");

    const copied = await copyTextToClipboard(link);
    setNotice(
      copied
        ? "Invitation link copied. Share it with your teammate."
        : "The link is displayed in the invitation window. Select it and copy manually."
    );
  }

  async function updateRole(member, role) {

    try {

      await api(`/organizations/${orgId}/members/${member.id}/`, {method:"PATCH",body:JSON.stringify({role})});

      await loadOrgData(orgId); setNotice("Member role updated.");

    } catch(e) { setError(e.message); }

  }

  async function removeMember(member) {

    if (!confirm(`Remove ${member.email} from this organization?`)) return;

    try { await api(`/organizations/${orgId}/members/${member.id}/`, {method:"DELETE"}); await loadOrgData(orgId); setNotice("Member removed."); }

    catch(e) { setError(e.message); }

  }

  async function revokeInvitation(inv) {

    try { await api(`/organizations/${orgId}/invitations/${inv.id}/revoke/`, {method:"POST"}); await loadOrgData(orgId); setNotice("Invitation revoked."); }

    catch(e) { setError(e.message); }

  }

  async function acceptInvitation(token) {
    setBusy(true);
    setError("");
    try {
      await api("/invitations/accept/", {
        method: "POST",
        body: JSON.stringify({ token })
      });
      window.history.replaceState({}, "", window.location.pathname);
      await loadAll();
      setNotice("Invitation accepted successfully. You have joined the organization.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePlan(plan) {

    setBusy(true);

    try { const result = await api(`/organizations/${orgId}/billing/`, {method:"POST",body:JSON.stringify({plan})}); if (result.checkout_url) { window.location.assign(result.checkout_url); return; } await loadOrgData(orgId); setNotice(result.message); }

    catch(e) { setError(e.message); } finally { setBusy(false); }

  }

  async function createProject(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await api(`/organizations/${orgId}/projects/`, {method:"POST", body:JSON.stringify({...projectForm, department:projectForm.department || null, due_date:projectForm.due_date || null})});
      await loadOrgData(orgId); setModal(""); setProjectForm({name:"",description:"",status:"planning",department:"",due_date:""}); setNotice("Project created successfully.");
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }

  async function createDepartment(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await api(`/organizations/${orgId}/departments/`, {method:"POST", body:JSON.stringify(departmentForm)});
      await loadOrgData(orgId); setModal(""); setDepartmentForm({name:"",description:""}); setNotice("Department created successfully.");
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }

  async function createTask(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await api(`/organizations/${orgId}/tasks/`, {method:"POST", body:JSON.stringify({...taskForm, assignee:taskForm.assignee || null, due_date:taskForm.due_date || null})});
      await loadOrgData(orgId); setModal(""); setTaskForm({project:String(projects[0]?.id||""),title:"",description:"",priority:"medium",status:"todo",assignee:"",due_date:""}); setNotice("Task created and assignment notification sent.");
    } catch(e) { setError(e.message); } finally { setBusy(false); }
  }

  async function updateTaskStatus(task, nextStatus) {
    try {
      await api(`/organizations/${orgId}/tasks/${task.id}/`, {method:"PATCH", body:JSON.stringify({status:nextStatus})});
      await loadOrgData(orgId); setNotice("Task status updated.");
    } catch(e) { setError(e.message); }
  }

  async function updateProjectStatus(project, nextStatus) {
    try {
      await api(`/organizations/${orgId}/projects/${project.id}/`, {method:"PATCH", body:JSON.stringify({status:nextStatus})});
      await loadOrgData(orgId); setNotice("Project status updated.");
    } catch(e) { setError(e.message); }
  }

  async function deleteProject(project) {
    if (!confirm(`Delete project ${project.name} and its tasks?`)) return;
    try {
      await api(`/organizations/${orgId}/projects/${project.id}/`, {method:"DELETE"});
      await loadOrgData(orgId); setNotice("Project and its tasks were deleted.");
    } catch(e) { setError(e.message); }
  }

  async function deleteTask(task) {
    if (!confirm(`Delete task ${task.title}?`)) return;
    try {
      await api(`/organizations/${orgId}/tasks/${task.id}/`, {method:"DELETE"});
      await loadOrgData(orgId); setNotice("Task deleted.");
    } catch(e) { setError(e.message); }
  }

  async function saveProfile(e) {

    e.preventDefault(); setBusy(true);

    try { const p=await api("/profile/",{method:"PATCH",body:JSON.stringify(profile)}); setProfile(p);setUser(p);setNotice("Profile saved."); }

    catch(e){setError(e.message);}finally{setBusy(false);}

  }



  if (loading) return <div className="loading-screen"><div className="brand-mark">S</div><b>Loading SaaSFlow…</b></div>;

  if (!auth || !user) return <AuthScreen onSubmit={handleAuth} busy={busy} error={error}/>;



  const nav = [

    [LayoutDashboard,"Overview"],[FolderKanban,"Projects"],[Building2,"Organizations"],[Users,"Team members"],

    [Bell,"Notifications"],[BarChart3,"Analytics"],[Activity,"Activity"],[CreditCard,"Billing"],[Settings,"Settings"]

  ];

  const isAdmin = ["owner","admin"].includes(currentOrg?.role);

  const filteredMembers = members.filter(m => `${m.email} ${m.first_name} ${m.last_name} ${m.role}`.toLowerCase().includes(search.toLowerCase()));



  return <div className="app-shell">

    <aside className="sidebar">

      <div className="brand"><span className="brand-mark">S</span><span>SaaSFlow</span></div>

      <div className="workspace-label">WORKSPACE</div>

      <div className="workspace-select">

        <select value={orgId} onChange={e=>{setOrgId(e.target.value);localStorage.setItem("saasflow_org",e.target.value);setPage("Overview");}} aria-label="Select workspace">

          {organizations.map(o=><option key={o.id} value={o.id}>{o.name} · {o.plan}</option>)}

        </select><ChevronDown size={15}/>

      </div>

      <button className="create-workspace" onClick={()=>{setOrgForm({name:"",description:""});setModal("organization");}}> <Plus size={15}/> New workspace</button>

      <nav>{nav.map(([Icon,label])=><button key={label} onClick={()=>{setPage(label);setError("");}} className={`nav-item ${page===label?"active":""}`}><Icon size={18}/><span>{label}</span></button>)}</nav>

      <div className="sidebar-bottom">

        <div className="help-card"><ShieldCheck size={18}/><b>Workspace security</b><p>Your organization data is isolated by membership permissions.</p></div>

        <div className="profile"><div className="avatar">{initials(user)}</div><span><b>{user.first_name || user.email}</b><small>{user.email}</small></span><button title="Sign out" className="icon-button light" onClick={logout}><LogOut size={16}/></button></div>

      </div>

    </aside>

    <main className="main">

      <header className="topbar"><div className="breadcrumb">{currentOrg?.name || "Workspace"} <span>/</span> {page}</div><div className="top-actions"><span className="status-pill"><i/> Workspace active</span><div className="avatar small">{initials(user)}</div></div></header>

      <section className="content">

        {error && <div className="alert error"><AlertCircle size={17}/><span>{error}</span><button onClick={()=>setError("")}><X size={15}/></button></div>}

        {notice && <div className="alert success"><Check size={17}/><span>{notice}</span><button onClick={()=>setNotice("")}><X size={15}/></button></div>}

        {!organizations.length ? <EmptyWorkspace onCreate={()=>{setOrgForm({name:"",description:""});setModal("organization");}} onAccept={acceptInvitation} initialToken={inviteTokenFromUrl}/> : <>

          {page==="Overview" && <Overview data={dashboard} user={user} onInvite={()=>setModal("invite")} onPage={setPage} onRefresh={()=>loadOrgData(orgId)}/>}

          {page==="Projects" && <ProjectsPage projects={projects} tasks={tasks} members={members} departments={departments} user={user} canManage={currentOrg?.role!=="member"} canAdmin={isAdmin} onCreateProject={()=>{setProjectForm({name:"",description:"",status:"planning",department:"",due_date:""});setModal("project");}} onCreateTask={()=>{setTaskForm({project:String(projects[0]?.id||""),title:"",description:"",priority:"medium",status:"todo",assignee:"",due_date:""});setModal("task");}} onCreateDepartment={()=>{setDepartmentForm({name:"",description:""});setModal("department");}} onTaskStatus={updateTaskStatus} onProjectStatus={updateProjectStatus} onDeleteProject={deleteProject} onDeleteTask={deleteTask}/>}

          {page==="Organizations" && <OrganizationsPage organizations={organizations} current={currentOrg} onSelect={id=>{setOrgId(String(id));localStorage.setItem("saasflow_org",String(id));setPage("Overview");}} onCreate={()=>{setOrgForm({name:"",description:""});setModal("organization");}} onEdit={()=>{setOrgForm({name:currentOrg.name,description:currentOrg.description});setModal("edit-org");}} onDelete={deleteOrganization}/>}

          {page==="Team members" && <TeamPage members={filteredMembers} invitations={invitations} isAdmin={isAdmin} search={search} setSearch={setSearch} onInvite={()=>setModal("invite")} onRole={updateRole} onRemove={removeMember} onRevoke={revokeInvitation} onAccept={acceptInvitation} initialToken={inviteTokenFromUrl} onCopyLink={copyInvitationLink}/>}

          {page==="Notifications" && <NotificationsPage notifications={notifications} onRead={async n=>{await api(`/organizations/${orgId}/notifications/${n.id}/read/`,{method:"POST"});await loadOrgData(orgId);}}/>}

          {page==="Analytics" && <AnalyticsPage analytics={analytics} tasks={tasks} projects={projects} orgId={orgId}/>}

          {page==="Activity" && <ActivityPage activities={activities}/>}

          {page==="Billing" && <BillingPage billing={billing} current={currentOrg} onChange={changePlan} busy={busy} canManage={isAdmin}/>}

          {page==="Settings" && <SettingsPage profile={profile} setProfile={setProfile} org={currentOrg} onSave={saveProfile} onPasswordChange={async (old_password,new_password)=>{await api("/profile/password/",{method:"POST",body:JSON.stringify({old_password,new_password})});setNotice("Password changed successfully.");}} onEditOrg={()=>{setOrgForm({name:currentOrg.name,description:currentOrg.description});setModal("edit-org");}} onDeleteOrg={deleteOrganization}/>}

        </>}

        <footer>© {new Date().getFullYear()} SaaSFlow · Multi-tenant SaaS platform</footer>

      </section>

    </main>

    {modal && <Modal title={modal==="organization"?"Create organization":modal==="edit-org"?"Edit organization":modal==="share-link"?"Share invitation link":modal==="project"?"Create project":modal==="task"?"Create task":modal==="department"?"Create department":"Invite a team member"} onClose={()=>setModal("")}>

      {modal === "share-link" ? <div className="form-stack">
        <p className="hint">Your invitation is ready. Copy this complete link and send it to the invited teammate.</p>
        <Field label="Invitation URL"><input type="text" readOnly value={shareLink} onFocus={e=>e.target.select()} onClick={e=>e.target.select()} /></Field>
        <button type="button" className="primary-button full" onClick={async()=>{const copied=await copyTextToClipboard(shareLink);setNotice(copied?"Invitation link copied successfully.":"Automatic copying is blocked. Click the link field, press Ctrl+A, then Ctrl+C.");}}>Copy invitation link</button>
        {((import.meta.env.VITE_APP_URL || window.location.origin).includes("localhost") || (import.meta.env.VITE_APP_URL || window.location.origin).includes("127.0.0.1")) && <p className="hint">Local development link: this address works only on your computer. To invite people on other devices, deploy the frontend and set VITE_APP_URL to its public HTTPS address.</p>}
        <button type="button" className="secondary-button full" onClick={()=>setModal("")}>Done</button>
      </div> : modal==="project" ? <form className="form-stack" onSubmit={createProject}>
        <Field label="Project name"><input required maxLength="160" value={projectForm.name} onChange={e=>setProjectForm({...projectForm,name:e.target.value})}/></Field>
        <Field label="Description"><textarea rows="3" value={projectForm.description} onChange={e=>setProjectForm({...projectForm,description:e.target.value})}/></Field>
        <Field label="Status"><select value={projectForm.status} onChange={e=>setProjectForm({...projectForm,status:e.target.value})}><option value="planning">Planning</option><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option></select></Field>
        <Field label="Department"><select value={projectForm.department||""} onChange={e=>setProjectForm({...projectForm,department:e.target.value})}><option value="">No department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Due date"><input type="date" value={projectForm.due_date} onChange={e=>setProjectForm({...projectForm,due_date:e.target.value})}/></Field>
        <button className="primary-button full" disabled={busy}>{busy?"Creating…":"Create project"}</button>
      </form> : modal==="department" ? <form className="form-stack" onSubmit={createDepartment}>
        <Field label="Department name"><input required maxLength="100" value={departmentForm.name} onChange={e=>setDepartmentForm({...departmentForm,name:e.target.value})}/></Field>
        <Field label="Description"><textarea rows="3" value={departmentForm.description} onChange={e=>setDepartmentForm({...departmentForm,description:e.target.value})}/></Field>
        <button className="primary-button full" disabled={busy}>{busy?"Creating…":"Create department"}</button>
      </form> : modal==="task" ? <form className="form-stack" onSubmit={createTask}>
        <Field label="Project"><select required value={taskForm.project} onChange={e=>setTaskForm({...taskForm,project:e.target.value})}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Task title"><input required maxLength="180" value={taskForm.title} onChange={e=>setTaskForm({...taskForm,title:e.target.value})}/></Field>
        <Field label="Description"><textarea rows="3" value={taskForm.description} onChange={e=>setTaskForm({...taskForm,description:e.target.value})}/></Field>
        <div className="two-col"><Field label="Priority"><select value={taskForm.priority} onChange={e=>setTaskForm({...taskForm,priority:e.target.value})}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field><Field label="Assignee"><select value={taskForm.assignee} onChange={e=>setTaskForm({...taskForm,assignee:e.target.value})}><option value="">Unassigned</option>{members.map(m=><option key={m.user_id} value={m.user_id}>{m.email}</option>)}</select></Field></div>
        <Field label="Due date"><input type="date" value={taskForm.due_date} onChange={e=>setTaskForm({...taskForm,due_date:e.target.value})}/></Field>
        <button className="primary-button full" disabled={busy || !projects.length}>{busy?"Creating…":"Create task"}</button>
      </form> : (modal==="organization"||modal==="edit-org") ? <form className="form-stack" onSubmit={modal==="organization"?createOrganization:saveOrganization}>

        <Field label="Organization name"><input required minLength="2" maxLength="120" value={orgForm.name} onChange={e=>setOrgForm({...orgForm,name:e.target.value})} placeholder="e.g. Acme Inc."/></Field>

        <Field label="Description"><textarea value={orgForm.description} onChange={e=>setOrgForm({...orgForm,description:e.target.value})} rows="3" placeholder="What does this workspace manage?"/></Field>

        <button className="primary-button full" disabled={busy}>{busy?"Saving…":"Save organization"}</button>

      </form> : <form className="form-stack" onSubmit={inviteMember}>

        <Field label="Member email"><input type="email" required value={inviteForm.email} onChange={e=>setInviteForm({...inviteForm,email:e.target.value})} placeholder="teammate@example.com"/></Field>

        <Field label="Role"><select value={inviteForm.role} onChange={e=>setInviteForm({...inviteForm,role:e.target.value})}><option value="member">Member</option><option value="manager">Manager</option><option value="admin">Admin</option></select></Field>

        <p className="hint">A secure invitation link will be generated and copied automatically. Share it with your teammate. The link expires after 7 days.</p>

        <button className="primary-button full" disabled={busy}>{busy?"Creating…":"Create invitation"}</button>

      </form>}

    </Modal>}

  </div>;

}



function AuthScreen({onSubmit,busy,error}) {

  const [mode,setMode]=useState("login");

  const [form,setForm]=useState({email:"",first_name:"",last_name:"",password:"",password_confirm:""});

  const change=(k,v)=>setForm(s=>({...s,[k]:v}));

  return <div className="auth-shell"><div className="auth-card"><div className="brand auth-brand"><span className="brand-mark">S</span><span>SaaSFlow</span></div><p className="eyebrow">MULTI-TENANT WORKSPACE PLATFORM</p><h1>{mode==="login"?"Welcome back":"Create your account"}</h1><p className="subheading">{mode==="login"?"Sign in to manage your workspace.":"Start organizing your teams and workspaces."}</p>

    {error&&<div className="alert error">{error}</div>}

    <form className="form-stack" onSubmit={e=>{e.preventDefault();onSubmit(mode,form);}}>

      {mode==="register"&&<><div className="two-col"><Field label="First name"><input required value={form.first_name} onChange={e=>change("first_name",e.target.value)}/></Field><Field label="Last name"><input required value={form.last_name} onChange={e=>change("last_name",e.target.value)}/></Field></div></>}

      <Field label="Email address"><input type="email" required autoComplete="email" value={form.email} onChange={e=>change("email",e.target.value)} placeholder="you@company.com"/></Field>

      <Field label="Password"><input type="password" required minLength="8" autoComplete={mode==="login"?"current-password":"new-password"} value={form.password} onChange={e=>change("password",e.target.value)} placeholder="At least 8 characters"/></Field>

      {mode==="register"&&<Field label="Confirm password"><input type="password" required value={form.password_confirm} onChange={e=>change("password_confirm",e.target.value)}/></Field>}

      <button className="primary-button full" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in":"Create account"}</button>

    </form>

    <p className="auth-switch">{mode==="login"?"New to SaaSFlow?":"Already have an account?"} <button onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Create account":"Sign in"}</button></p>

  </div></div>;

}

function Field({label,children}) {return <label className="field"><span>{label}</span>{children}</label>}

function Modal({title,onClose,children}) {return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={18}/></button></div>{children}</div></div>}

function EmptyWorkspace({onCreate,onAccept,initialToken}) {
  const [token,setToken] = useState(initialToken || "");
  useEffect(() => { if (initialToken) setToken(initialToken); }, [initialToken]);
  return <div className="empty-workspace">
    <div className="empty-icon large"><Building2 size={28}/></div>
    <h1>Create your first workspace</h1>
    <p>Your organizations and teams will appear here. Create a workspace or accept an invitation to get started.</p>
    <button className="primary-button" onClick={onCreate}><Plus size={16}/> Create organization</button>
    <div className="accept-invite-empty">
      <b>Have an invitation?</b>
      <div className="accept-form">
        <input value={token} onChange={e=>setToken(e.target.value)} placeholder="Invitation token"/>
        <button className="secondary-button" disabled={!token} onClick={()=>onAccept(token)}>Accept invitation</button>
      </div>
    </div>
  </div>;
}

function PageHeader({eyebrow,title,description,action}) {return <div className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="subheading">{description}</p></div>{action}</div>}

function Overview({data,user,onInvite,onPage,onRefresh}) {

  if(!data)return <div className="empty-state"><p>Loading workspace data…</p></div>;

  return <><PageHeader eyebrow="WORKSPACE OVERVIEW" title={`Good day, ${user.first_name||"there"}`} description={`Here's what's happening in ${data.organization.name}.`} action={<button className="primary-button" onClick={onInvite}><Plus size={15}/> Invite a member</button>}/>

    <div className="notice"><ShieldCheck size={19}/><div><b>Welcome to your SaaSFlow workspace</b><p>Your workspace data is backed by organization membership permissions.</p></div><button className="icon-button" onClick={onRefresh}><RefreshCw size={15}/></button></div>

    <div className="section-heading"><div><h2>Workspace overview</h2><p>Live information from your database.</p></div><span className="muted">Updated just now</span></div>

    <div className="metrics">

      <Metric title="Team members" value={data.team_members} note="Active workspace members" icon={<Users/>}/>

      <Metric title="Active invitations" value={data.active_invitations} note="Awaiting acceptance" icon={<Mail/>}/>

      <Metric title="Subscription" value={data.subscription?.plan||"Free"} note={data.subscription?.status||"No subscription"} icon={<CreditCard/>}/>

      <Metric title="Your organizations" value={data.organizations} note="Workspaces you can access" icon={<Building2/>}/>

    </div>

    <div className="lower-grid"><section className="panel"><div className="panel-heading"><div><h3>Recent activity</h3><p>Latest events in your workspace</p></div><button className="text-button" onClick={()=>onPage("Activity")}>View all <ArrowUpRight size={15}/></button></div><ActivityList items={data.recent_activity}/></section>

      <section className="panel"><div className="panel-heading"><div><h3>Workspace details</h3><p>Organization information</p></div></div><div className="detail-row"><span>Organization</span><b>{data.organization.name}</b></div><div className="detail-row"><span>Your role</span><b className="capitalize">{data.organization.role}</b></div><div className="detail-row"><span>Plan</span><b className="capitalize">{data.organization.plan}</b></div><div className="detail-row"><span>Members</span><b>{data.team_members}</b></div></section></div>

  </>;

}

function Metric({title,value,note,icon}) {return <div className="metric-card"><div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div><strong>{value}</strong><small>{note}</small></div>}

function OrganizationsPage({organizations,current,onSelect,onCreate,onEdit,onDelete}) {return <><PageHeader eyebrow="WORKSPACES" title="Organizations" description="Create and manage the organizations you belong to." action={<button className="primary-button" onClick={onCreate}><Plus size={15}/> New organization</button>}/><div className="panel table-panel"><div className="panel-heading"><div><h3>Your organizations</h3><p>{organizations.length} workspace{organizations.length===1?"":"s"} available</p></div></div><div className="table-wrap"><table><thead><tr><th>Organization</th><th>Your role</th><th>Plan</th><th>Members</th><th>Created</th><th>Actions</th></tr></thead><tbody>{organizations.map(o=><tr key={o.id}><td><b>{o.name}</b><small className="table-sub">{o.slug}</small></td><td><span className="role-pill">{o.role}</span></td><td className="capitalize">{o.plan}</td><td>{o.member_count}</td><td>{new Date(o.created_at).toLocaleDateString()}</td><td><div className="row-actions"><button className="small-button" onClick={()=>onSelect(o.id)}>Open</button>{String(current?.id)===String(o.id)&&<><button className="icon-button" title="Edit current organization" onClick={onEdit}><Pencil size={15}/></button>{o.role==="owner"&&<button className="icon-button danger" title="Delete organization" onClick={onDelete}><Trash2 size={15}/></button>}</>}</div></td></tr>)}</tbody></table></div></div></>}

function ProjectsPage({projects,tasks,members,departments,user,canManage,canAdmin,onCreateProject,onCreateTask,onCreateDepartment,onTaskStatus,onProjectStatus,onDeleteProject,onDeleteTask}) {
  const [filter,setFilter]=useState("all");
  const visibleTasks=tasks.filter(t=>filter==="all"||t.status===filter);
  const completed=tasks.filter(t=>t.status==="done").length;
  return <>
    <PageHeader eyebrow="DELIVERY WORKSPACE" title="Projects & tasks" description="Plan work, assign ownership, track priorities and move tasks through delivery." action={<div className="button-row">{canAdmin&&<button className="secondary-button" onClick={onCreateDepartment}><Plus size={14}/> Department</button>}{canManage&&<button className="secondary-button" onClick={onCreateProject}><Plus size={14}/> New project</button>}<button className="primary-button" disabled={!projects.length} onClick={onCreateTask}><Plus size={14}/> New task</button></div>}/>
    <div className="metrics"><Metric title="Projects" value={projects.length} icon={<FolderKanban/>} note="In this workspace"/><Metric title="Total tasks" value={tasks.length} icon={<ClipboardList/>} note="Across all projects"/><Metric title="Completed" value={completed} icon={<Check/>} note="Tasks marked done"/><Metric title="Completion" value={`${tasks.length?Math.round(completed/tasks.length*100):0}%`} icon={<Activity/>} note="Workspace task progress"/></div>
    <div className="section-heading section-gap"><h2>Projects</h2><span className="muted">{departments.length} departments</span></div>
    <div className="project-grid">{projects.map(p=><article className="panel project-card" key={p.id}><div className="project-card-head"><select className="inline-select" value={p.status} onChange={e=>onProjectStatus(p,e.target.value)} disabled={!canManage}><option value="planning">Planning</option><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option></select><small>{p.owner_email}</small>{canAdmin&&<button className="icon-button danger" title="Delete project" onClick={()=>onDeleteProject(p)}><Trash2 size={14}/></button>}</div><h3>{p.name}</h3><p>{p.description||"No project description provided."}</p>{p.department_name&&<small className="table-sub">Department: {p.department_name}</small>}<div className="progress-track"><span style={{width:`${p.task_count?Math.round((p.completed_task_count/p.task_count)*100):0}%`}}/></div><div className="project-meta"><span>{p.completed_task_count||0}/{p.task_count||0} tasks completed</span><span>{p.due_date?`Due ${new Date(p.due_date).toLocaleDateString()}`:"No due date"}</span></div></article>)}{!projects.length&&<div className="panel empty-state"><div className="empty-icon"><FolderKanban/></div><b>No projects yet</b><p>Create a project to start organizing work and tasks.</p>{canManage&&<button className="primary-button" onClick={onCreateProject}>Create first project</button>}</div>}</div>
    <div className="section-heading section-gap"><h2>Task board</h2><select className="inline-select" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></div>
    <div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Task</th><th>Project</th><th>Assignee</th><th>Priority</th><th>Status</th><th>Due</th><th></th></tr></thead><tbody>{visibleTasks.map(t=><tr key={t.id}><td><b>{t.title}</b><small className="table-sub">{t.description}</small></td><td>{projects.find(p=>p.id===t.project)?.name||"Project"}</td><td>{t.assignee_email||"Unassigned"}</td><td><span className={`priority-pill ${t.priority}`}>{t.priority}</span></td><td><select className="inline-select" value={t.status} disabled={!canManage && t.assignee_email!==user?.email && t.created_by_email!==user?.email} onChange={e=>onTaskStatus(t,e.target.value)}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></td><td>{t.due_date?new Date(t.due_date).toLocaleDateString():"—"}</td><td>{canManage&&<button className="icon-button danger" title="Delete task" onClick={()=>onDeleteTask(t)}><Trash2 size={14}/></button>}</td></tr>)}</tbody></table>{!visibleTasks.length&&<div className="empty-inline">No tasks match this filter.</div>}</div></div>
  </>;
}

function TeamPage({
  members,invitations,isAdmin,search,setSearch,onInvite,onRole,onRemove,
  onRevoke,onAccept,initialToken,onCopyLink
}) {
  const [token,setToken] = useState(initialToken || "");
  useEffect(() => { if (initialToken) setToken(initialToken); }, [initialToken]);

  return <>
    <PageHeader eyebrow="PEOPLE" title="Team members" description="Manage workspace membership, roles and invitations." action={isAdmin&&<button className="primary-button" onClick={onInvite}><Plus size={15}/> Invite member</button>}/>
    <div className="panel table-panel">
      <div className="panel-heading">
        <div><h3>Members</h3><p>{members.length} people in this workspace</p></div>
        <div className="search-box"><Search size={15}/><input placeholder="Search members…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Member</th><th>Role</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody>
            {members.map(m=><tr key={m.id}>
              <td><div className="member-cell"><div className="avatar">{(m.first_name?.[0]||m.email[0]).toUpperCase()}</div><span><b>{[m.first_name,m.last_name].filter(Boolean).join(" ")||m.email}</b><small>{m.email}</small></span></div></td>
              <td>{isAdmin&&m.role!=="owner"?<select className="inline-select" value={m.role} onChange={e=>onRole(m,e.target.value)}><option value="admin">Admin</option><option value="manager">Manager</option><option value="member">Member</option></select>:<span className="role-pill">{m.role}</span>}</td>
              <td>{new Date(m.joined_at).toLocaleDateString()}</td>
              <td>{isAdmin&&m.role!=="owner"&&<button className="icon-button danger" onClick={()=>onRemove(m)} title="Remove member"><Trash2 size={15}/></button>}</td>
            </tr>)}
          </tbody>
        </table>
        {!members.length&&<div className="empty-inline">No members found.</div>}
      </div>
    </div>
    <div className="panel table-panel section-gap">
      <div className="panel-heading"><div><h3>Invitations</h3><p>Copy a secure invitation link and share it with the invited person.</p></div></div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th>Invitation link</th><th></th></tr></thead>
          <tbody>
            {invitations.map(i=><tr key={i.id}>
              <td>{i.email}</td>
              <td className="capitalize">{i.role}</td>
              <td><span className={`status-tag ${i.status}`}>{i.status}</span></td>
              <td>{new Date(i.expires_at).toLocaleDateString()}</td>
              <td>{i.status==="pending" && i.token ? <button className="small-button" onClick={()=>onCopyLink(i.token)}>Copy link</button> : <span className="muted">{i.status==="pending"?"Admin only":"Unavailable"}</span>}</td>
              <td>{isAdmin&&i.status==="pending"&&<button className="small-button danger-text" onClick={()=>onRevoke(i)}>Revoke</button>}</td>
            </tr>)}
          </tbody>
        </table>
        {!invitations.length&&<div className="empty-inline">No invitations yet.</div>}
      </div>
    </div>
    <div className="panel accept-panel">
      <div><h3>Accept an invitation</h3><p>Open an invitation link or paste its token here. You must be signed in using the invited email address.</p></div>
      <div className="accept-form">
        <input value={token} onChange={e=>setToken(e.target.value)} placeholder="Invitation token"/>
        <button className="secondary-button" disabled={!token} onClick={()=>onAccept(token)}>Accept invitation</button>
      </div>
    </div>
  </>;
}

function NotificationsPage({notifications,onRead}) {return <><PageHeader eyebrow="INBOX" title="Notifications" description="Updates about assignments and workspace activity."/><div className="panel"><div className="panel-heading"><div><h3>Your notifications</h3><p>{notifications.filter(n=>!n.is_read).length} unread</p></div></div>{notifications.length?notifications.map(n=><div className={`notification-row ${n.is_read?"read":"unread"}`} key={n.id}><div><b>{n.title}</b><p>{n.message}</p><small>{new Date(n.created_at).toLocaleString()} · {n.actor_email||"System"}</small></div>{!n.is_read&&<button className="small-button" onClick={()=>onRead(n)}>Mark read</button>}</div>):<div className="empty-state"><div className="empty-icon"><Bell/></div><b>You're all caught up</b><p>Task assignments and other updates will appear here.</p></div>}</div></>}

function AnalyticsPage({analytics,tasks,projects,orgId}) {const [err,setErr]=useState("");const download=async()=>{try{setErr("");const response=await fetch(`${API}/organizations/${orgId}/analytics/?format=csv`,{headers:{Authorization:`Bearer ${localStorage.getItem(tokenKey)}`}});if(!response.ok)throw new Error("Could not export report.");const blob=await response.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="saasflow-task-report.csv";a.click();URL.revokeObjectURL(url);}catch(e){setErr(e.message);}};const total=analytics?.task_count||0;return <><PageHeader eyebrow="WORKSPACE INSIGHTS" title="Analytics & reports" description="Track delivery progress, workload and overdue work." action={<button className="primary-button" onClick={download}>Export task CSV</button>}/>{err&&<div className="alert error">{err}</div>}<div className="metrics"><Metric title="Projects" value={analytics?.project_count||0} icon={<FolderKanban/>} note="Total projects"/><Metric title="Tasks" value={total} icon={<ClipboardList/>} note="All task records"/><Metric title="Completed" value={analytics?.completed_tasks||0} icon={<Check/>} note="Tasks done"/><Metric title="Overdue" value={analytics?.overdue_tasks||0} icon={<Clock3/>} note="Open tasks past due"/></div><div className="lower-grid"><div className="panel"><div className="panel-heading"><div><h3>Task status breakdown</h3><p>Current distribution of work</p></div></div>{[ ["To do","todo"],["In progress","in_progress"],["Blocked","blocked"],["Done","done"] ].map(([label,key])=><div className="detail-row" key={key}><span>{label}</span><b>{analytics?.task_status?.[key]||0}</b></div>)}</div><div className="panel"><div className="panel-heading"><div><h3>Project status</h3><p>Portfolio health at a glance</p></div></div>{[["Planning","planning"],["Active","active"],["On hold","on_hold"],["Completed","completed"]].map(([label,key])=><div className="detail-row" key={key}><span>{label}</span><b>{analytics?.project_status?.[key]||0}</b></div>)}</div></div></>}

function ActivityPage({activities}) {return <><PageHeader eyebrow="AUDIT TRAIL" title="Activity" description="A chronological record of important workspace events."/><div className="panel"><div className="panel-heading"><div><h3>Recent events</h3><p>{activities.length} latest events</p></div></div><ActivityList items={activities} detailed/></div></>}

function ActivityList({items=[],detailed=false}) {return items.length?<div className="activity-list">{items.map(a=><div className="activity-item" key={a.id}><div className="activity-dot"><Activity size={15}/></div><div className="activity-copy"><b>{a.description}</b>{detailed&&<small>{a.action} · {a.actor_email||"System"}</small>}<small>{new Date(a.created_at).toLocaleString()} · {a.actor_email||"System"}</small></div></div>)}</div>:<div className="empty-state"><div className="empty-icon"><Activity size={22}/></div><b>No activity yet</b><p>Organization events will appear here as your team uses SaaSFlow.</p></div>}

function BillingPage({billing,current,onChange,busy,canManage}) {const plans=billing?.plans||[];return <><PageHeader eyebrow="SUBSCRIPTION" title="Billing & plans" description="Review your plan and choose the level that fits your team."/><div className="billing-current panel"><div><span className="eyebrow">CURRENT PLAN</span><h2 className="capitalize">{billing?.subscription?.plan||current?.plan||"Free"}</h2><p className="subheading">Status: {billing?.subscription?.status||"Active"} · Billing provider: {billing?.subscription?.provider||"Manual / development"}</p></div><span className={`status-tag ${billing?.subscription?.status||"active"}`}>{billing?.subscription?.status||"Active"}</span></div><div className="plan-grid">{plans.map(p=><div className={`plan-card ${p.id===(billing?.subscription?.plan||current?.plan)?"selected":""}`} key={p.id}><div className="plan-top"><h3>{p.name}</h3>{p.id==="pro"&&<span className="popular">POPULAR</span>}</div><strong>{money(p.price)}</strong><p className="plan-desc">{p.id==="free"?"For getting started":p.id==="pro"?"For growing teams":"For larger organizations"}</p><ul>{p.features.map(f=><li key={f}><Check size={15}/>{f}</li>)}</ul><button className={p.id===(billing?.subscription?.plan||current?.plan)?"secondary-button":"primary-button"} disabled={busy||!canManage||p.id===(billing?.subscription?.plan||current?.plan)} onClick={()=>onChange(p.id)}>{p.id===(billing?.subscription?.plan||current?.plan)?"Current plan":`Select ${p.name}`}</button></div>)}</div><div className="notice billing-note"><LockKeyhole size={18}/><div><b>Payment integration status</b><p>{billing?.payment_configured?"Stripe credentials, webhook secret and recurring price IDs are configured. Complete test-mode checkout, renewal and cancellation checks before accepting live payments.":"Stripe billing is not fully configured. Paid checkout is disabled; manual plan changes are development-only and do not charge a card."}</p></div></div></>}

function SettingsPage({profile,setProfile,org,onSave,onPasswordChange,onEditOrg,onDeleteOrg}) {const [oldPassword,setOldPassword]=useState("");const [newPassword,setNewPassword]=useState("");const [passwordBusy,setPasswordBusy]=useState(false);const [passErr,setPassErr]=useState("");return <><PageHeader eyebrow="PREFERENCES" title="Settings" description="Manage your personal account and organization profile."/><div className="settings-grid"><form className="panel form-stack" onSubmit={onSave}><div className="panel-heading"><div><h3>Personal profile</h3><p>Update the name associated with your account.</p></div><UserRound size={20}/></div><Field label="Email address"><input value={profile?.email||""} disabled/></Field><div className="two-col"><Field label="First name"><input value={profile?.first_name||""} onChange={e=>setProfile({...profile,first_name:e.target.value})}/></Field><Field label="Last name"><input value={profile?.last_name||""} onChange={e=>setProfile({...profile,last_name:e.target.value})}/></Field></div><button className="primary-button">Save profile</button></form><div className="panel form-stack"><div className="panel-heading"><div><h3>Organization settings</h3><p>Workspace details and ownership.</p></div><Building2 size={20}/></div><Field label="Organization name"><input value={org?.name||""} disabled/></Field><Field label="Workspace slug"><input value={org?.slug||""} disabled/></Field><Field label="Your role"><input value={org?.role||""} disabled/></Field><div className="button-row"><button type="button" className="secondary-button" onClick={onEditOrg}>Edit organization</button>{org?.role==="owner"&&<button type="button" className="danger-button" onClick={onDeleteOrg}>Delete organization</button>}</div></div><form className="panel form-stack" onSubmit={async e=>{e.preventDefault();setPasswordBusy(true);setPassErr("");try{await onPasswordChange(oldPassword,newPassword);setOldPassword("");setNewPassword("");}catch(err){setPassErr(err.message);}finally{setPasswordBusy(false);}}}><div className="panel-heading"><div><h3>Change password</h3><p>Use your current password to set a new one.</p></div><LockKeyhole size={20}/></div>{passErr&&<div className="alert error">{passErr}</div>}<Field label="Current password"><input type="password" required value={oldPassword} onChange={e=>setOldPassword(e.target.value)}/></Field><Field label="New password"><input type="password" required minLength="8" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></Field><button className="secondary-button" disabled={passwordBusy}>{passwordBusy?"Updating…":"Update password"}</button></form></div><div className="notice"><LockKeyhole size={18}/><div><b>Security note</b><p>JWT authentication is enabled. Password reset, MFA and verified email workflows are not configured in this starter release.</p></div></div></>}
