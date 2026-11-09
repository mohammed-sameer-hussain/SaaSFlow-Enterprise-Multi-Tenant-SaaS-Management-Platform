import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPlanQuota,
  calculateDeliveryMetrics,
  sanitizeCsvCell,
  isValidEmail,
  filterTasks,
} from './saasflow_logic.ts';

test('checkPlanQuota enforces Free plan max limits', () => {
  const underLimit = checkPlanQuota('free', 'project', 2);
  assert.equal(underLimit.allowed, true);
  assert.equal(underLimit.remaining, 1);

  const atLimit = checkPlanQuota('free', 'project', 3);
  assert.equal(atLimit.allowed, false);
  assert.equal(atLimit.remaining, 0);
  assert.match(atLimit.reason || '', /Free plan limit reached/);

  const memberLimit = checkPlanQuota('free', 'member', 3);
  assert.equal(memberLimit.allowed, false);
});

test('checkPlanQuota allows high scale on Pro and Enterprise', () => {
  const proResult = checkPlanQuota('pro', 'project', 15);
  assert.equal(proResult.allowed, true);
  assert.equal(proResult.remaining, 10);

  const enterpriseResult = checkPlanQuota('enterprise', 'project', 100);
  assert.equal(enterpriseResult.allowed, true);
});

test('calculateDeliveryMetrics computes task progress and overdue status', () => {
  const mockTasks = [
    { id: 1, status: 'done', priority: 'high', due_date: '2026-01-01' },
    { id: 2, status: 'todo', priority: 'medium', due_date: '2026-01-01' }, // overdue
    { id: 3, status: 'in_progress', priority: 'urgent', due_date: '2026-12-31' }, // not overdue
    { id: 4, status: 'blocked', priority: 'low', due_date: null },
  ];

  const metrics = calculateDeliveryMetrics(mockTasks, new Date('2026-06-01'));
  assert.equal(metrics.total, 4);
  assert.equal(metrics.completed, 1);
  assert.equal(metrics.inProgress, 1);
  assert.equal(metrics.blocked, 1);
  assert.equal(metrics.todo, 1);
  assert.equal(metrics.overdue, 1); // task 2 is overdue
  assert.equal(metrics.completionRate, 25);
});

test('sanitizeCsvCell mitigates formula injection vulnerabilities', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A10)'), "'=SUM(A1:A10)");
  assert.equal(sanitizeCsvCell('+cmd|/c calc'), "'+cmd|/c calc");
  assert.equal(sanitizeCsvCell('-123'), "'-123");
  assert.equal(sanitizeCsvCell('@org'), "'@org");
  assert.equal(sanitizeCsvCell('Normal Task Title'), 'Normal Task Title');
  assert.equal(sanitizeCsvCell(null), '');
});

test('isValidEmail correctly identifies valid and invalid emails', () => {
  assert.equal(isValidEmail('admin@saasflow.dev'), true);
  assert.equal(isValidEmail('user.name+tag@company.co.uk'), true);
  assert.equal(isValidEmail('plainaddress'), false);
  assert.equal(isValidEmail('@missinguser.com'), false);
  assert.equal(isValidEmail('missingdomain@'), false);
});

test('filterTasks filters by status, priority, and text search', () => {
  const tasks = [
    { id: 1, title: 'Build auth flow', status: 'done', priority: 'high', project: 1 },
    { id: 2, title: 'Setup Stripe webhooks', status: 'in_progress', priority: 'urgent', project: 1 },
    { id: 3, title: 'Design landing page', status: 'todo', priority: 'low', project: 2 },
  ];

  const filteredByStatus = filterTasks(tasks, { status: 'in_progress' });
  assert.equal(filteredByStatus.length, 1);
  assert.equal(filteredByStatus[0].id, 2);

  const filteredBySearch = filterTasks(tasks, { search: 'stripe' });
  assert.equal(filteredBySearch.length, 1);
  assert.equal(filteredBySearch[0].id, 2);

  const filteredByProject = filterTasks(tasks, { project: 2 });
  assert.equal(filteredByProject.length, 1);
  assert.equal(filteredByProject[0].id, 3);
});
