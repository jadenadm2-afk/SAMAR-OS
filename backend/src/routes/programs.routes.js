'use strict';
const express = require('express');
const { Op } = require('sequelize');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { notifyUsers } = require('../services/notification.service');
const { dateRange } = require('../validators/autoSchema');
const { requirePermission } = require('../middleware/auth');
const { USR, OFF, PROJ, ORG } = require('./_refs');

const programsRouter = express.Router();
const projectsRouter = express.Router();

const projectInclude = { model: db.Project, as: 'project', attributes: [...PROJ, 'officeId'], required: false };

/** Recompute project progress as the average progress of its (non-cancelled) activities. */
async function recomputeProjectProgress(projectId, t) {
  if (!projectId) return;
  const rows = await db.Activity.findAll({
    where: { projectId, status: { [Op.ne]: 'cancelled' } },
    attributes: ['progress'],
    transaction: t,
  });
  if (!rows.length) return;
  const avg = Math.round(rows.reduce((s, r) => s + r.progress, 0) / rows.length);
  await db.Project.update({ progress: avg }, { where: { id: projectId }, transaction: t });
}

programsRouter.use(
  '/',
  createResourceRouter({
    name: 'Program',
    model: db.Program,
    module: 'programs',
    searchFields: ['nameAr', 'nameEn', 'code'],
    filterFields: ['status', 'sector', 'managerId'],
    dateField: 'startDate',
    refine: dateRange(),
    include: [ref(db.User, 'manager', USR)],
    defaultOrder: [['code', 'ASC']],
  })
);

projectsRouter.use(
  '/',
  createResourceRouter({
    name: 'Project',
    model: db.Project,
    module: 'programs',
    searchFields: ['nameAr', 'nameEn', 'code', 'locations'],
    filterFields: ['status', 'programId', 'donorId', 'officeId', 'managerId', 'sector'],
    dateField: 'startDate',
    scope: { office: 'officeId', own: ['managerId', 'createdById'] },
    refine: dateRange(),
    include: [
      ref(db.Program, 'program', ['id', 'code', 'nameAr', 'nameEn']),
      ref(db.Donor, 'donor', ORG),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'manager', USR),
    ],
    extend(r, helpers) {
      // Project overview: activities, risks, indicators, budget vs actual.
      r.get('/:id/overview', requirePermission('programs:view'), async (req, res) => {
        const project = await helpers.findScoped(req, req.params.id);
        const [activities, risks, indicators, budgets, tasks] = await Promise.all([
          db.Activity.findAll({ where: { projectId: project.id }, order: [['startDate', 'ASC']] }),
          db.ProjectRisk.findAll({ where: { projectId: project.id } }),
          req.user.can('meal:view') ? db.Indicator.findAll({ where: { projectId: project.id } }) : [],
          req.user.can('finance:view')
            ? db.Budget.findAll({ where: { projectId: project.id }, include: [{ model: db.BudgetLine, as: 'lines' }] })
            : [],
          db.Task.count({ where: { projectId: project.id }, group: ['status'] }),
        ]);
        const budgetSummary = budgets.length
          ? budgets.reduce(
              (acc, b) => {
                b.lines.forEach((l) => {
                  acc.planned += l.plannedAmount;
                  acc.spent += l.spentAmount;
                });
                return acc;
              },
              { planned: 0, spent: 0 }
            )
          : null;
        res.json({
          data: {
            project: helpers.sanitize(project, req.user),
            activities,
            risks,
            indicators,
            budgetSummary,
            tasksByStatus: tasks,
          },
        });
      });
    },
  })
);

const activitiesRouter = createResourceRouter({
  name: 'Activity',
  model: db.Activity,
  module: 'programs',
  searchFields: ['nameAr', 'nameEn', 'code', 'location'],
  filterFields: ['projectId', 'status', 'responsibleId'],
  dateField: 'startDate',
  scope: { office: '$project.officeId$', own: ['responsibleId', 'createdById'] },
  scopeInclude: [projectInclude],
  refine: dateRange(),
  include: [projectInclude, ref(db.User, 'responsible', USR)],
  hooks: {
    afterCreate: (rec, req, t) => recomputeProjectProgress(rec.projectId, t),
    afterUpdate: async (rec, before, req, t) => {
      await recomputeProjectProgress(rec.projectId, t);
      if (before.projectId !== rec.projectId) await recomputeProjectProgress(before.projectId, t);
    },
    beforeDelete: async (rec, req, t) => {
      await rec.update({ status: 'cancelled' }, { transaction: t });
      await recomputeProjectProgress(rec.projectId, t);
    },
  },
});

const risksRouter = createResourceRouter({
  name: 'ProjectRisk',
  model: db.ProjectRisk,
  module: 'programs',
  searchFields: ['title', 'category'],
  filterFields: ['projectId', 'status', 'ownerId'],
  scope: { office: '$project.officeId$', own: ['ownerId', 'createdById'] },
  scopeInclude: [projectInclude],
  include: [projectInclude, ref(db.User, 'owner', USR)],
  transform: (json) => ({ ...json, score: json.likelihood * json.impact }),
});

const tasksRouter = createResourceRouter({
  name: 'Task',
  model: db.Task,
  module: 'tasks',
  searchFields: ['title', 'description'],
  filterFields: ['status', 'priority', 'assigneeId', 'projectId', 'activityId', 'officeId', 'decisionId', 'createdById'],
  dateField: 'dueDate',
  scope: { office: 'officeId', own: ['assigneeId', 'createdById'] },
  readOnly: ['completedAt'],
  refine: (data, ctx) => dateRange('startDate', 'dueDate')(data, ctx),
  include: [
    ref(db.Project, 'project', PROJ),
    ref(db.User, 'assignee', USR),
    ref(db.User, 'createdBy', USR),
  ],
  defaultOrder: [['dueDate', 'ASC NULLS LAST']],
  listWhere: (req) => (req.query.mine === 'true' ? { assigneeId: req.user.id } : {}),
  transform: (json) => ({
    ...json,
    isOverdue: !!json.dueDate && !['done', 'cancelled'].includes(json.status) && json.dueDate < new Date().toISOString().slice(0, 10),
  }),
  hooks: {
    beforeCreate: (data) => {
      if (data.status === 'done') {
        data.completedAt = new Date();
        data.progress = 100;
      }
      return data;
    },
    afterCreate: async (rec, req, t) => {
      if (rec.assigneeId && rec.assigneeId !== req.user.id) {
        await notifyUsers(
          [rec.assigneeId],
          { type: 'task.assigned', titleAr: `مهمة جديدة: ${rec.title}`, titleEn: `New task: ${rec.title}`, link: '/tasks', entity: 'Task', entityId: rec.id },
          { transaction: t }
        );
      }
    },
    beforeUpdate: (rec, data) => {
      if (data.status === 'done' && rec.status !== 'done') {
        data.completedAt = new Date();
        data.progress = 100;
      } else if (data.status && data.status !== 'done') {
        data.completedAt = null;
      }
      return data;
    },
    afterUpdate: async (rec, before, req, t) => {
      if (rec.assigneeId && rec.assigneeId !== before.assigneeId && rec.assigneeId !== req.user.id) {
        await notifyUsers(
          [rec.assigneeId],
          { type: 'task.assigned', titleAr: `مهمة مسندة إليك: ${rec.title}`, titleEn: `Task assigned to you: ${rec.title}`, link: '/tasks', entity: 'Task', entityId: rec.id },
          { transaction: t }
        );
      }
      if (rec.status === 'done' && before.status !== 'done' && rec.createdById && rec.createdById !== req.user.id) {
        await notifyUsers(
          [rec.createdById],
          { type: 'task.completed', titleAr: `تم إنجاز المهمة: ${rec.title}`, titleEn: `Task completed: ${rec.title}`, link: '/tasks', entity: 'Task', entityId: rec.id },
          { transaction: t }
        );
      }
    },
  },
});

module.exports = { programsRouter, projectsRouter, activitiesRouter, risksRouter, tasksRouter, recomputeProjectProgress };
