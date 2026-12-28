'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { Op } = require('sequelize');
const db = require('../models');
const config = require('../config');
const audit = require('../services/audit.service');
const { createResourceRouter, ref } = require('../services/resource.service');
const { requirePermission } = require('../middleware/auth');
const { badRequest, notFound, forbidden } = require('../utils/errors');
const { USR, NAMED, OFF } = require('./_refs');

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Organizational units (with circular-hierarchy protection)           */
/* ------------------------------------------------------------------ */
async function assertNoCycle(unitId, newParentId, t) {
  if (!newParentId) return;
  if (newParentId === unitId) throw badRequest('A unit cannot be its own parent', null);
  let cursor = newParentId;
  const seen = new Set();
  while (cursor) {
    if (cursor === unitId) throw badRequest('Circular organizational hierarchy is not allowed');
    if (seen.has(cursor)) break;
    seen.add(cursor);
    // eslint-disable-next-line no-await-in-loop
    const p = await db.OrganizationUnit.findByPk(cursor, { attributes: ['id', 'parentId'], transaction: t });
    cursor = p ? p.parentId : null;
  }
}

router.use(
  '/units',
  createResourceRouter({
    name: 'OrganizationUnit',
    model: db.OrganizationUnit,
    module: 'organization',
    searchFields: ['nameAr', 'nameEn', 'code'],
    filterFields: ['type', 'parentId', 'officeId', 'isActive'],
    include: [
      ref(db.OrganizationUnit, 'parent', NAMED),
      ref(db.Employee, 'managerEmployee', ['id', 'fullNameAr', 'fullNameEn']),
      ref(db.Office, 'office', OFF),
    ],
    defaultOrder: [['sortOrder', 'ASC'], ['nameAr', 'ASC']],
    hooks: {
      beforeUpdate: async (rec, data, req, t) => {
        if (data.parentId !== undefined) await assertNoCycle(rec.id, data.parentId, t);
        return data;
      },
      beforeDelete: async (rec, req, t) => {
        const [kids, emps] = await Promise.all([
          db.OrganizationUnit.count({ where: { parentId: rec.id }, transaction: t }),
          db.Employee.count({ where: { organizationUnitId: rec.id }, transaction: t }),
        ]);
        if (kids || emps) throw badRequest('Reassign child units and employees before deleting this unit');
      },
    },
  })
);

router.use(
  '/departments',
  createResourceRouter({
    name: 'Department',
    model: db.Department,
    module: 'organization',
    searchFields: ['nameAr', 'nameEn', 'code'],
    filterFields: ['organizationUnitId'],
    include: [ref(db.OrganizationUnit, 'organizationUnit', NAMED), ref(db.User, 'manager', USR)],
    defaultOrder: [['nameAr', 'ASC']],
  })
);

router.use(
  '/offices',
  createResourceRouter({
    name: 'Office',
    model: db.Office,
    module: 'organization',
    searchFields: ['nameAr', 'nameEn', 'code', 'city', 'governorate'],
    filterFields: ['type', 'governorate', 'isActive'],
    include: [ref(db.User, 'manager', USR)],
    defaultOrder: [['nameAr', 'ASC']],
  })
);

/* ------------------------------------------------------------------ */
/* Interactive organizational chart (built from live DB data)          */
/* ------------------------------------------------------------------ */
const CHART_EMP = [
  'id', 'employeeNumber', 'fullNameAr', 'fullNameEn', 'jobTitle', 'officeId',
  'departmentId', 'organizationUnitId', 'supervisorId', 'status', 'photoPath', 'photoUpdatedAt',
];

const toEmp = (e) => ({
  id: e.id,
  employeeNumber: e.employeeNumber,
  fullNameAr: e.fullNameAr,
  fullNameEn: e.fullNameEn,
  jobTitle: e.jobTitle,
  officeId: e.officeId,
  supervisorId: e.supervisorId,
  status: e.status,
  hasPhoto: !!e.photoPath,
  photoVersion: e.photoUpdatedAt ? new Date(e.photoUpdatedAt).getTime() : 0,
});

/**
 * GET /organization/chart?officeId=&includeInactive=
 * Returns { roots: [unitNode], unassigned: [employee], stats }.
 * Only non-sensitive employee fields are exposed (no payroll / national id).
 */
router.get('/chart', requirePermission('organization:view'), async (req, res) => {
  const { officeId, includeInactive } = req.query;
  const unitWhere = includeInactive === 'true' ? {} : { isActive: true };
  const [units, departments, employees, offices] = await Promise.all([
    db.OrganizationUnit.findAll({ where: unitWhere, order: [['sortOrder', 'ASC'], ['nameAr', 'ASC']], raw: true }),
    db.Department.findAll({ attributes: ['id', 'organizationUnitId'], raw: true }),
    db.Employee.findAll({
      attributes: CHART_EMP,
      where: { status: { [Op.ne]: 'terminated' }, ...(officeId ? { officeId } : {}) },
      order: [['fullNameAr', 'ASC']],
      raw: true,
    }),
    db.Office.findAll({ attributes: OFF, raw: true }),
  ]);

  const deptUnit = new Map(departments.map((d) => [d.id, d.organizationUnitId]));
  const officeMap = new Map(offices.map((o) => [o.id, o]));
  const empById = new Map(employees.map((e) => [e.id, e]));
  const byUnit = new Map();
  const unassigned = [];
  employees.forEach((e) => {
    const uid = e.organizationUnitId || deptUnit.get(e.departmentId) || null;
    if (!uid) return unassigned.push(toEmp(e));
    if (!byUnit.has(uid)) byUnit.set(uid, []);
    return byUnit.get(uid).push(toEmp(e));
  });

  const nodes = new Map(
    units.map((u) => {
      const mgr = u.managerEmployeeId ? empById.get(u.managerEmployeeId) : null;
      const members = (byUnit.get(u.id) || []).filter((e) => !mgr || e.id !== mgr.id);
      return [
        u.id,
        {
          id: u.id, code: u.code, nameAr: u.nameAr, nameEn: u.nameEn, type: u.type,
          parentId: u.parentId, description: u.description, isActive: u.isActive,
          office: u.officeId ? officeMap.get(u.officeId) || null : null,
          manager: mgr ? toEmp(mgr) : null,
          employees: members,
          children: [],
        },
      ];
    })
  );
  const roots = [];
  nodes.forEach((n) => {
    const parent = n.parentId ? nodes.get(n.parentId) : null;
    (parent ? parent.children : roots).push(n);
  });
  // Count all descendants' employees for the badges.
  const total = (n) => {
    n.totalEmployees = n.employees.length + (n.manager ? 1 : 0) + n.children.reduce((s, c) => s + total(c), 0);
    return n.totalEmployees;
  };
  roots.forEach(total);

  res.json({
    roots,
    unassigned,
    stats: { units: units.length, employees: employees.length, unassigned: unassigned.length },
  });
});

/* ------------------------------------------------------------------ */
/* Employee personal photos (private storage, authenticated download)  */
/* ------------------------------------------------------------------ */
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const photoDir = () => path.join(config.uploadDir, 'photos');

function sniffImage(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
});

/** HR editors, or the employee themself, may change a photo. */
async function loadEmployeeForPhotoWrite(req) {
  const emp = await db.Employee.findByPk(req.params.id);
  if (!emp) throw notFound('Employee not found');
  const isSelf = emp.userId && emp.userId === req.user.id;
  if (!isSelf && !req.user.permissions.has('hr:update')) throw forbidden();
  return emp;
}

function removeStored(rel) {
  if (!rel) return;
  const full = path.resolve(config.uploadDir, rel);
  if (full.startsWith(path.resolve(config.uploadDir)) && fs.existsSync(full)) fs.unlinkSync(full);
}

router.post(
  '/employees/:id/photo',
  requirePermission('hr:update', 'selfservice:view'),
  photoUpload.single('photo'),
  async (req, res) => {
    const emp = await loadEmployeeForPhotoWrite(req);
    if (!req.file) throw badRequest('Photo file is required');
    const kind = sniffImage(req.file.buffer);
    if (!kind) throw badRequest('Only JPEG, PNG or WebP images are allowed');
    fs.mkdirSync(photoDir(), { recursive: true });
    const name = `${emp.id}-${Date.now()}.${kind.ext}`;
    fs.writeFileSync(path.join(photoDir(), name), req.file.buffer, { mode: 0o600 });
    const old = emp.photoPath;
    await emp.update({ photoPath: path.join('photos', name), photoMime: kind.mime, photoUpdatedAt: new Date() });
    removeStored(old);
    await audit.log(req, 'photo_update', 'Employee', emp.id, {});
    res.json({ hasPhoto: true, photoVersion: new Date(emp.photoUpdatedAt).getTime() });
  }
);

router.delete('/employees/:id/photo', requirePermission('hr:update', 'selfservice:view'), async (req, res) => {
  const emp = await loadEmployeeForPhotoWrite(req);
  const old = emp.photoPath;
  await emp.update({ photoPath: null, photoMime: null, photoUpdatedAt: new Date() });
  removeStored(old);
  await audit.log(req, 'photo_delete', 'Employee', emp.id, {});
  res.json({ hasPhoto: false });
});

router.get(
  '/employees/:id/photo',
  requirePermission('organization:view', 'hr:view', 'selfservice:view'),
  async (req, res) => {
    const emp = await db.Employee.findByPk(req.params.id, { attributes: ['id', 'photoPath', 'photoMime'] });
    if (!emp || !emp.photoPath) throw notFound('No photo');
    const full = path.resolve(config.uploadDir, emp.photoPath);
    if (!full.startsWith(path.resolve(config.uploadDir)) || !fs.existsSync(full)) throw notFound('No photo');
    res.setHeader('Content-Type', emp.photoMime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(full);
  }
);

/** Assign an employee to a unit (drag/drop or quick edit from the chart). */
router.patch('/employees/:id/unit', requirePermission('organization:update'), async (req, res) => {
  const { unitId } = req.body || {};
  const emp = await db.Employee.findByPk(req.params.id);
  if (!emp) throw notFound('Employee not found');
  if (unitId && !(await db.OrganizationUnit.findByPk(unitId, { attributes: ['id'] }))) throw badRequest('Unit not found');
  const before = emp.organizationUnitId;
  await emp.update({ organizationUnitId: unitId || null });
  await audit.log(req, 'unit_assign', 'Employee', emp.id, { organizationUnitId: { from: before, to: unitId || null } });
  res.json({ ok: true });
});

module.exports = router;
