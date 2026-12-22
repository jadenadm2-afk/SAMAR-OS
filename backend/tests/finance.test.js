'use strict';
const { db, createUser, api } = require('./helpers');

afterAll(() => db.sequelize.close());

describe('Finance workflows & segregation of duties', () => {
  let fm1;
  let fm2;
  let budget;
  let line;

  beforeAll(async () => {
    fm1 = await createUser(['finance_manager']);
    fm2 = await createUser(['finance_manager']);
    const b = await api(fm1.token).post('/api/finance/budgets', { code: `B${Date.now()}`, name: 'موازنة اختبار', fiscalYear: 2026, currency: 'USD' });
    expect(b.status).toBe(201);
    budget = b.body.data;
    const l = await api(fm1.token).post('/api/finance/budget-lines', { budgetId: budget.id, code: '1.1', description: 'رواتب', plannedAmount: 1000 });
    expect(l.status).toBe(201);
    line = l.body.data;
  });

  test('budget total follows its lines', async () => {
    const res = await api(fm1.token).get(`/api/finance/budgets/${budget.id}`);
    expect(res.body.data.totalAmount).toBe(1000);
    expect(res.body.data.lines).toHaveLength(1);
  });

  test('creator cannot approve own budget; another approver can', async () => {
    expect((await api(fm1.token).post(`/api/finance/budgets/${budget.id}/submit`)).status).toBe(200);
    const self = await api(fm1.token).post(`/api/finance/budgets/${budget.id}/approve`);
    expect(self.status).toBe(403);
    const other = await api(fm2.token).post(`/api/finance/budgets/${budget.id}/approve`);
    expect(other.status).toBe(200);
    expect(other.body.data.status).toBe('approved');
    // approved budgets are locked
    expect((await api(fm1.token).put(`/api/finance/budgets/${budget.id}`, { name: 'x' })).status).toBe(403);
    expect((await api(fm1.token).post('/api/finance/budget-lines', { budgetId: budget.id, code: '1.2', description: 'y', plannedAmount: 5 })).status).toBe(409);
  });

  test('approved expense updates budget line spending; over-budget requires confirmation', async () => {
    const t1 = await api(fm1.token).post('/api/finance/transactions', {
      type: 'expense',
      date: '2026-03-01',
      amount: 400,
      description: 'دفعة رواتب',
      budgetLineId: line.id,
    });
    expect(t1.status).toBe(201);
    expect(t1.body.data.reference).toMatch(/^EXP-\d{4}-\d{5}$/);
    expect(t1.body.data.status).toBe('draft');
    await api(fm1.token).post(`/api/finance/transactions/${t1.body.data.id}/submit`);
    expect((await api(fm1.token).post(`/api/finance/transactions/${t1.body.data.id}/approve`)).status).toBe(403);
    const ok = await api(fm2.token).post(`/api/finance/transactions/${t1.body.data.id}/approve`);
    expect(ok.status).toBe(200);
    const l1 = await db.BudgetLine.findByPk(line.id);
    expect(l1.spentAmount).toBe(400);

    const t2 = await api(fm1.token).post('/api/finance/transactions', { type: 'expense', date: '2026-03-02', amount: 700, description: 'تجاوز', budgetLineId: line.id });
    await api(fm1.token).post(`/api/finance/transactions/${t2.body.data.id}/submit`);
    const over = await api(fm2.token).post(`/api/finance/transactions/${t2.body.data.id}/approve`);
    expect(over.status).toBe(409);
    expect(over.body.error.code).toBe('OVER_BUDGET');
    const forced = await api(fm2.token).post(`/api/finance/transactions/${t2.body.data.id}/approve`, { allowOverBudget: true });
    expect(forced.status).toBe(200);
    expect((await db.BudgetLine.findByPk(line.id)).spentAmount).toBe(1100);

    // voiding reverses spending
    const voided = await api(fm2.token).post(`/api/finance/transactions/${t2.body.data.id}/void`, { reason: 'خطأ في الإدخال' });
    expect(voided.status).toBe(200);
    expect((await db.BudgetLine.findByPk(line.id)).spentAmount).toBe(400);
  });

  test('submitted transactions are locked for editing', async () => {
    const t = await api(fm1.token).post('/api/finance/transactions', { type: 'income', date: '2026-04-01', amount: 50, description: 'منحة' });
    await api(fm1.token).post(`/api/finance/transactions/${t.body.data.id}/submit`);
    const edit = await api(fm1.token).put(`/api/finance/transactions/${t.body.data.id}`, { amount: 60 });
    expect(edit.status).toBe(403);
  });

  test('approvers get notified on submission', async () => {
    const count = await db.Notification.count({ where: { userId: fm2.user.id, type: 'transaction.submitted' } });
    expect(count).toBeGreaterThan(0);
  });

  test('budget vs actual report and excel export', async () => {
    const rep = await api(fm1.token).get(`/api/reports/finance-budget-vs-actual?budgetId=${budget.id}`);
    expect(rep.status).toBe(200);
    expect(rep.body.data.rows[0].spentAmount).toBe(400);
    const xlsx = await api(fm1.token).post('/api/reports/finance-budget-vs-actual/export', { lang: 'ar', filters: { budgetId: budget.id } });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toMatch(/spreadsheetml/);
  });
});

describe('Inventory', () => {
  test('stock movements update balance and prevent negative stock', async () => {
    const ops = await createUser(['operations_manager']);
    const item = await api(ops.token).post('/api/inventory/items', { code: `IT${Date.now()}`, nameAr: 'سلة غذائية', unit: 'basket', reorderLevel: 5 });
    expect(item.status).toBe(201);
    const id = item.body.data.id;
    const inMv = await api(ops.token).post('/api/inventory/movements', { itemId: id, type: 'in', quantity: 10, date: '2026-05-01' });
    expect(inMv.status).toBe(201);
    expect(inMv.body.data.balanceAfter).toBe(10);
    const tooMuch = await api(ops.token).post('/api/inventory/movements', { itemId: id, type: 'out', quantity: 11, date: '2026-05-02' });
    expect(tooMuch.status).toBe(409);
    const out = await api(ops.token).post('/api/inventory/movements', { itemId: id, type: 'out', quantity: 6, date: '2026-05-02' });
    expect(out.status).toBe(201);
    const fresh = await api(ops.token).get(`/api/inventory/items/${id}`);
    expect(fresh.body.data.quantity).toBe(4);
    expect(fresh.body.data.isLowStock).toBe(true);
    // quantity cannot be edited directly
    await api(ops.token).put(`/api/inventory/items/${id}`, { quantity: 999 });
    expect((await db.InventoryItem.findByPk(id)).quantity).toBe(4);
  });
});
