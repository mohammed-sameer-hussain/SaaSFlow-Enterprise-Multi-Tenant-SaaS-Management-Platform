/**
 * Core pure business logic for SaaSFlow multi-tenant platform.
 * Decoupled from UI and framework for reliable verification and testing.
 */

export interface PlanLimits {
  id: 'free' | 'pro' | 'enterprise';
  name: string;
  maxProjects: number;
  maxMembers: number;
  price: number;
}

export const PLAN_LIMITS: Record<string, PlanLimits> = {
  free: { id: 'free', name: 'Free', maxProjects: 3, maxMembers: 3, price: 0 },
  pro: { id: 'pro', name: 'Pro', maxProjects: 25, maxMembers: 25, price: 19 },
  enterprise: { id: 'enterprise', name: 'Enterprise', maxProjects: Infinity, maxMembers: Infinity, price: 99 },
};

export interface QuotaCheckResult {
  allowed: boolean;
  limit: number;
  current: number;
  remaining: number;
  reason?: string;
}

/**
 * Validates whether an organization can add a new resource (project or member) under their current plan.
 */
export function checkPlanQuota(
  plan: 'free' | 'pro' | 'enterprise' | string,
  resourceType: 'project' | 'member',
  currentCount: number
): QuotaCheckResult {
  const planConfig = PLAN_LIMITS[plan] || PLAN_LIMITS.free;
  const limit = resourceType === 'project' ? planConfig.maxProjects : planConfig.maxMembers;
  const allowed = currentCount < limit;
  const remaining = Math.max(0, limit - currentCount);

  return {
    allowed,
    limit,
    current: currentCount,
    remaining,
    reason: allowed
      ? undefined
      : `${planConfig.name} plan limit reached (${limit} ${resourceType}s). Upgrade to add more.`,
  };
}

export interface TaskRecord {
  id: number | string;
  status: 'todo' | 'in_progress' | 'blocked' | 'done' | string;
  priority?: 'low' | 'medium' | 'high' | 'urgent' | string;
  due_date?: string | null;
  title?: string;
  assignee?: number | string | null;
  project?: number | string;
}

/**
 * Calculates delivery KPIs from task list.
 */
export function calculateDeliveryMetrics(tasks: TaskRecord[], referenceDate = new Date()) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'done').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const blocked = tasks.filter((t) => t.status === 'blocked').length;
  const todo = tasks.filter((t) => t.status === 'todo').length;

  const refDateStr = referenceDate.toISOString().split('T')[0];

  const overdue = tasks.filter((t) => {
    if (!t.due_date || t.status === 'done') return false;
    return t.due_date < refDateStr;
  }).length;

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    inProgress,
    blocked,
    todo,
    overdue,
    completionRate,
  };
}

/**
 * Mitigates spreadsheet formula injection (CSV Injection / CWE-1236)
 * Prefixes cells starting with '=', '+', '-', '@', tab, or CR with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

/**
 * Validates email format.
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Filters tasks according to query criteria.
 */
export function filterTasks(
  tasks: TaskRecord[],
  criteria: {
    status?: string;
    priority?: string;
    search?: string;
    assignee?: number | string;
    project?: number | string;
  }
): TaskRecord[] {
  return tasks.filter((task) => {
    if (criteria.status && criteria.status !== 'all' && task.status !== criteria.status) {
      return false;
    }
    if (criteria.priority && criteria.priority !== 'all' && task.priority !== criteria.priority) {
      return false;
    }
    if (criteria.project && criteria.project !== 'all' && String(task.project) !== String(criteria.project)) {
      return false;
    }
    if (criteria.assignee && criteria.assignee !== 'all' && String(task.assignee) !== String(criteria.assignee)) {
      return false;
    }
    if (criteria.search) {
      const q = criteria.search.toLowerCase();
      const match = (task.title || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
}
