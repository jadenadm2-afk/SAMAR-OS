'use strict';
/** Employee self-service: own profile, leave requests and attendance. */
const express = require('express');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('../services/audit.service');
const { notifyPermission } = require('../services/notification.service');
const { requirePermission } = require('../middleware/auth');
const enums = require('../config/enums');
const { DATE_RE } = require('../validators/autoSchema');
const { AppError, notFound } = require('../utils/errors');

const router = express.Router();

function requireEmployee(req) {
  if (!req.user.employeeId) throw new AppError(409, 'Your account is not linked to an employee record', 'NO_EMPLOYEE');
  return req.user.employeeId;
}

router.get('/profile', requirePermission('selfservice:view'), async (req, res) => {
  if (!req.user.employeeId) return res.json({ data: null });
  const emp = await db.Employee.findByPk(req.user.employeeId, {
    attributes: { exclude: ['bankAccount', 'bankName', 'nationalId'] },
    include: [
      { model: db.Department, as: 'department', attributes: ['id', 'nameAr', 'nameEn'] },
      { model: db.Office, as: 'office', attributes: ['id', 'nameAr', 'nameEn'] },
      { model: db.Employee, as: 'supervisor', attributes: ['id', 'fullNameAr', 'fullNameEn'] },
    ],
  });
  const year = new Date().getFullYear();
  const usedAnnual =
    (await db.LeaveRequest.sum('days', {
      where: { employeeId: req.user.employeeId, type: 'annual', status: 'approved', startDate: { [Op.gte]: `${year}-01-01` } },
    })) || 0;
  res.json({ data: { ...emp.toJSON(), leaveSummary: { year, usedAnnual } } });
});

router.get('/leave-requests', requirePermission('selfservice:view'), async (req, res) => {
  const employeeId = requireEmployee(req);
  const rows = await db.LeaveRequest.findAll({ where: { employeeId }, order: [['startDate', 'DESC']], limit: 100 });
  res.json({ data: rows });
});

const leaveSchema = z
  .object({
    type: z.enum(enums.leaveType),
    startDate: z.string().regex(DATE_RE),
    endDate: z.string().regex(DATE_RE),
    reason: z.string().max(2000).optional().nullable(),
  })
  .refine((d) => d.endDate >= d.startDate, { message: 'End date must be on or after start date', path: ['endDate'] });

router.post('/leave-requests', requirePermission('selfservice:create'), async (req, res) => {
  const employeeId = requireEmployee(req);
  const data = leaveSchema.parse(req.body);
  const emp = await db.Employee.findByPk(employeeId);
  const overlap = await db.LeaveRequest.count({
    where: {
      employeeId,
      status: { [Op.in]: ['pending', 'approved'] },
      startDate: { [Op.lte]: data.endDate },
      endDate: { [Op.gte]: data.startDate },
    },
  });
  if (overlap) throw new AppError(409, 'You already have a leave request overlapping these dates', 'OVERLAP');
  const days = Math.floor((new Date(data.endDate) - new Date(data.startDate)) / 86400000) + 1;
  const leave = await db.LeaveRequest.create({ ...data, days, employeeId, officeId: emp.officeId, status: 'pending', createdById: req.user.id });
  await audit.log(req, 'create', 'LeaveRequest', leave.id, leave.toJSON());
  await notifyPermission(
    'hr:approve',
    {
      type: 'leave.submitted',
      titleAr: `طلب إجازة من ${emp.fullNameAr}`,
      titleEn: `Leave request from ${emp.fullNameEn || emp.fullNameAr}`,
      link: '/hr/leave-requests',
      entity: 'LeaveRequest',
      entityId: leave.id,
    },
    { officeId: emp.officeId, excludeUserId: req.user.id }
  );
  res.status(201).json({ data: leave });
});

router.post('/leave-requests/:id/cancel', requirePermission('selfservice:create'), async (req, res) => {
  const employeeId = requireEmployee(req);
  const leave = await db.LeaveRequest.findOne({ where: { id: req.params.id, employeeId } });
  if (!leave) throw notFound();
  if (leave.status !== 'pending') throw new AppError(409, 'Only pending requests can be cancelled', 'INVALID_STATE');
  await leave.update({ status: 'cancelled' });
  await audit.log(req, 'cancel', 'LeaveRequest', leave.id);
  res.json({ data: leave });
});

router.get('/attendance', requirePermission('selfservice:view'), async (req, res) => {
  const employeeId = requireEmployee(req);
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const rows = await db.Attendance.findAll({ where: { employeeId, date: { [Op.gte]: since } }, order: [['date', 'DESC']] });
  res.json({ data: rows });
});

async function checkInOut(req, res, kind) {
  const employeeId = requireEmployee(req);
  const emp = await db.Employee.findByPk(employeeId);
  const today = new Date().toISOString().slice(0, 10);
  let rec = await db.Attendance.findOne({ where: { employeeId, date: today } });
  if (kind === 'in') {
    if (rec && rec.checkIn) throw new AppError(409, 'Already checked in today', 'ALREADY_CHECKED_IN');
    if (rec) await rec.update({ checkIn: new Date(), status: 'present' });
    else rec = await db.Attendance.create({ employeeId, officeId: emp.officeId, date: today, checkIn: new Date(), status: 'present', createdById: req.user.id });
  } else {
    if (!rec || !rec.checkIn) throw new AppError(409, 'You have not checked in today', 'NOT_CHECKED_IN');
    if (rec.checkOut) throw new AppError(409, 'Already checked out today', 'ALREADY_CHECKED_OUT');
    await rec.update({ checkOut: new Date() });
  }
  await audit.log(req, `attendance.check_${kind}`, 'Attendance', rec.id);
  res.json({ data: rec });
}

router.post('/attendance/check-in', requirePermission('selfservice:create'), (req, res) => checkInOut(req, res, 'in'));
router.post('/attendance/check-out', requirePermission('selfservice:create'), (req, res) => checkInOut(req, res, 'out'));

module.exports = router;
