'use strict';
const express = require('express');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { addTransition, reasonSchema, noteSchema } = require('../services/workflow.service');
const { notifyPermission, notifyUsers } = require('../services/notification.service');
const { dateRange } = require('../validators/autoSchema');
const { forbidden, badRequest } = require('../utils/errors');
const { USR, OFF, NAMED, EMP, PROJ } = require('./_refs');

const router = express.Router();

const PAYROLL_FIELDS = ['basicSalary', 'allowances', 'salaryCurrency', 'bankName', 'bankAccount'];
const employeeInclude = { model: db.Employee, as: 'employee', attributes: EMP, required: false };

function daysBetween(start, end) {
  const ms = new Date(`${end}T00:00:00Z`) - new Date(`${start}T00:00:00Z`);
  return Math.floor(ms / 86400000) + 1;
}

async function officeOfEmployee(employeeId, t) {
  const emp = await db.Employee.findByPk(employeeId, { attributes: ['id', 'officeId'], transaction: t });
  if (!emp) throw badRequest('Employee not found');
  return emp.officeId;
}

router.use(
  '/employees',
  createResourceRouter({
    name: 'Employee',
    model: db.Employee,
    module: 'hr',
    searchFields: ['fullNameAr', 'fullNameEn', 'employeeNumber', 'jobTitle', 'email', 'phone'],
    filterFields: ['status', 'departmentId', 'officeId', 'gender'],
    dateField: 'hireDate',
    scope: { office: 'officeId', department: 'departmentId', own: ['userId'] },
    sensitive: { 'payroll:view': PAYROLL_FIELDS },
    sensitiveWrite: { 'payroll:update': PAYROLL_FIELDS },
    readOnly: ['photoPath', 'photoMime', 'photoUpdatedAt'],
    transform: (json) => {
      json.hasPhoto = !!json.photoPath;
      delete json.photoPath;
      return json;
    },
    include: [
      ref(db.Department, 'department', NAMED),
      ref(db.Office, 'office', OFF),
      ref(db.Employee, 'supervisor', ['id', 'fullNameAr', 'fullNameEn']),
      ref(db.User, 'user', USR),
    ],
    defaultOrder: [['employeeNumber', 'ASC']],
  })
);

router.use(
  '/contracts',
  createResourceRouter({
    name: 'EmploymentContract',
    model: db.EmploymentContract,
    module: 'hr',
    searchFields: ['contractNumber'],
    filterFields: ['employeeId', 'type', 'status', 'projectId'],
    dateField: 'startDate',
    scope: { office: '$employee.officeId$', employee: 'employeeId' },
    scopeInclude: [employeeInclude],
    sensitive: { 'payroll:view': ['salary'] },
    sensitiveWrite: { 'payroll:update': ['salary'] },
    refine: dateRange(),
    include: [employeeInclude, ref(db.Project, 'project', PROJ)],
  })
);

router.use(
  '/leave-requests',
  createResourceRouter({
    name: 'LeaveRequest',
    model: db.LeaveRequest,
    module: 'hr',
    filterFields: ['employeeId', 'type', 'status', 'officeId'],
    dateField: 'startDate',
    scope: { office: 'officeId', own: ['createdById'], employee: 'employeeId' },
    readOnly: ['status', 'approvedById', 'decidedAt', 'decisionNote', 'officeId'],
    refine: dateRange(),
    isLocked: (r) => r.status !== 'pending',
    include: [employeeInclude, ref(db.User, 'approvedBy', USR)],
    hooks: {
      beforeCreate: async (data, req, t) => {
        data.officeId = await officeOfEmployee(data.employeeId, t);
        if (!data.days) data.days = daysBetween(data.startDate, data.endDate);
        return data;
      },
      afterCreate: async (record, req, t) => {
        await notifyPermission(
          'hr:approve',
          {
            type: 'leave.submitted',
            titleAr: 'طلب إجازة جديد بانتظار الاعتماد',
            titleEn: 'New leave request awaiting approval',
            link: '/hr/leave-requests',
            entity: 'LeaveRequest',
            entityId: record.id,
          },
          { officeId: record.officeId, excludeUserId: req.user.id, transaction: t }
        );
      },
    },
    extend(r, helpers) {
      const guard = async (record, body, req) => {
        if (req.user.employeeId && record.employeeId === req.user.employeeId) {
          throw forbidden('You cannot decide on your own leave request');
        }
      };
      const notifyRequester = (approved) => async (record, req, t) => {
        await notifyUsers(
          [record.createdById],
          {
            type: approved ? 'leave.approved' : 'leave.rejected',
            titleAr: approved ? 'تم اعتماد طلب الإجازة' : 'تم رفض طلب الإجازة',
            titleEn: approved ? 'Your leave request was approved' : 'Your leave request was rejected',
            link: '/self-service',
            entity: 'LeaveRequest',
            entityId: record.id,
          },
          { transaction: t }
        );
      };
      addTransition(r, helpers, 'LeaveRequest', {
        action: 'approve',
        permission: 'hr:approve',
        from: ['pending'],
        to: 'approved',
        sod: true,
        guard,
        schema: noteSchema,
        apply: (rec, body, req) => ({ approvedById: req.user.id, decidedAt: new Date(), decisionNote: body.note || null }),
        after: notifyRequester(true),
      });
      addTransition(r, helpers, 'LeaveRequest', {
        action: 'reject',
        permission: 'hr:approve',
        from: ['pending'],
        to: 'rejected',
        guard,
        schema: reasonSchema,
        apply: (rec, body, req) => ({ approvedById: req.user.id, decidedAt: new Date(), decisionNote: body.reason }),
        after: notifyRequester(false),
      });
      addTransition(r, helpers, 'LeaveRequest', {
        action: 'cancel',
        permission: 'hr:update',
        from: ['pending', 'approved'],
        to: 'cancelled',
      });
    },
  })
);

router.use(
  '/attendance',
  createResourceRouter({
    name: 'Attendance',
    model: db.Attendance,
    module: 'hr',
    filterFields: ['employeeId', 'status', 'officeId', 'date'],
    dateField: 'date',
    scope: { office: 'officeId', employee: 'employeeId' },
    readOnly: ['officeId'],
    include: [employeeInclude],
    defaultOrder: [['date', 'DESC']],
    hooks: {
      beforeCreate: async (data, req, t) => {
        data.officeId = await officeOfEmployee(data.employeeId, t);
        return data;
      },
    },
  })
);

router.use(
  '/performance-reviews',
  createResourceRouter({
    name: 'PerformanceReview',
    model: db.PerformanceReview,
    module: 'hr',
    searchFields: ['period'],
    filterFields: ['employeeId', 'status', 'rating', 'reviewerId'],
    dateField: 'reviewDate',
    scope: { office: '$employee.officeId$', own: ['reviewerId', 'createdById'], employee: 'employeeId' },
    scopeInclude: [employeeInclude],
    include: [employeeInclude, ref(db.User, 'reviewer', USR)],
  })
);

router.use(
  '/trainings',
  createResourceRouter({
    name: 'Training',
    model: db.Training,
    module: 'hr',
    searchFields: ['title', 'provider'],
    filterFields: ['employeeId', 'status'],
    dateField: 'startDate',
    scope: { office: '$employee.officeId$', own: ['createdById'], employee: 'employeeId' },
    scopeInclude: [employeeInclude],
    refine: dateRange(),
    include: [employeeInclude],
  })
);

module.exports = router;
