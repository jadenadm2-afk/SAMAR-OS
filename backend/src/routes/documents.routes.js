'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const config = require('../config');
const audit = require('../services/audit.service');
const { createResourceRouter, ref } = require('../services/resource.service');
const { requirePermission } = require('../middleware/auth');
const { forbidden, badRequest, notFound } = require('../utils/errors');
const { USR, OFF, PROJ } = require('./_refs');

/** Confidentiality level required to access each class. */
const LEVEL = { public: 1, internal: 1, confidential: 3, restricted: 4 };
const allowedClasses = (user) => Object.keys(LEVEL).filter((c) => LEVEL[c] <= user.clearanceLevel);

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) return cb(badRequest(`File type not allowed: ${file.mimetype}`));
    return cb(null, true);
  },
});

/** Persist a file outside any public directory; returns metadata. */
function storeFile(file) {
  const now = new Date();
  const dir = path.join(config.uploadDir, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'));
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
  const name = `${crypto.randomUUID()}${ext}`;
  const full = path.join(dir, name);
  fs.writeFileSync(full, file.buffer, { mode: 0o600 });
  return {
    fileName: Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 255),
    mimeType: file.mimetype,
    size: file.size,
    storagePath: path.relative(config.uploadDir, full),
    checksum: crypto.createHash('sha256').update(file.buffer).digest('hex'),
  };
}

function assertClearance(user, confidentiality) {
  if (confidentiality && LEVEL[confidentiality] > user.clearanceLevel) {
    throw forbidden('Your clearance level does not allow this confidentiality class');
  }
}

const FILE_FIELDS = ['currentVersion', 'fileName', 'mimeType', 'size', 'storagePath'];

const router = createResourceRouter({
  name: 'Document',
  model: db.Document,
  module: 'documents',
  searchFields: ['title', 'description', 'referenceNumber', 'sender', 'recipient', 'fileName'],
  filterFields: ['category', 'confidentiality', 'projectId', 'officeId', 'entityType', 'entityId', 'createdById'],
  dateField: 'correspondenceDate',
  readOnly: FILE_FIELDS,
  disable: ['create'],
  include: [ref(db.Project, 'project', PROJ), ref(db.Office, 'office', OFF), ref(db.User, 'createdBy', USR)],
  listWhere: (req) => ({
    [Op.or]: [{ confidentiality: allowedClasses(req.user) }, { createdById: req.user.id }],
  }),
  canAccess: (doc, user) => LEVEL[doc.confidentiality] <= user.clearanceLevel || doc.createdById === user.id,
  transform: (json) => {
    delete json.storagePath;
    return json;
  },
  hooks: {
    beforeUpdate: (rec, data, req) => {
      assertClearance(req.user, data.confidentiality);
      return data;
    },
  },
  extend(r, helpers) {
    // Upload a new document (multipart/form-data: file + metadata fields)
    r.post('/', requirePermission('documents:create'), upload.single('file'), async (req, res) => {
      if (!req.file) throw badRequest('File is required');
      const body = { ...req.body };
      if (typeof body.tags === 'string') {
        try {
          body.tags = JSON.parse(body.tags);
        } catch (e) {
          body.tags = body.tags.split(',').map((s) => s.trim()).filter(Boolean);
        }
      }
      const data = helpers.schemas.create.parse(body);
      assertClearance(req.user, data.confidentiality);
      const meta = storeFile(req.file);
      const doc = await db.sequelize.transaction(async (t) => {
        const d = await db.Document.create(
          {
            ...data,
            officeId: data.officeId || req.user.officeId || null,
            fileName: meta.fileName,
            mimeType: meta.mimeType,
            size: meta.size,
            storagePath: meta.storagePath,
            currentVersion: 1,
            createdById: req.user.id,
          },
          { transaction: t }
        );
        await db.DocumentVersion.create({ documentId: d.id, version: 1, ...meta, uploadedById: req.user.id }, { transaction: t });
        await audit.log(req, 'document.upload', 'Document', d.id, { title: d.title, fileName: meta.fileName, confidentiality: d.confidentiality }, { transaction: t });
        return d;
      });
      const fresh = await helpers.findScoped(req, doc.id);
      res.status(201).json({ data: helpers.sanitize(fresh, req.user) });
    });

    // Upload a new version
    r.post('/:id/versions', requirePermission('documents:update'), upload.single('file'), async (req, res) => {
      if (!req.file) throw badRequest('File is required');
      const notes = z.string().max(2000).optional().parse(req.body.notes);
      const doc = await helpers.findScoped(req, req.params.id, { include: [] });
      const meta = storeFile(req.file);
      await db.sequelize.transaction(async (t) => {
        const version = doc.currentVersion + 1;
        await db.DocumentVersion.create({ documentId: doc.id, version, ...meta, notes, uploadedById: req.user.id }, { transaction: t });
        await doc.update(
          { currentVersion: version, fileName: meta.fileName, mimeType: meta.mimeType, size: meta.size, storagePath: meta.storagePath },
          { transaction: t }
        );
        await audit.log(req, 'document.new_version', 'Document', doc.id, { version, fileName: meta.fileName }, { transaction: t });
      });
      const fresh = await helpers.findScoped(req, doc.id);
      res.status(201).json({ data: helpers.sanitize(fresh, req.user) });
    });

    r.get('/:id/versions', requirePermission('documents:view'), async (req, res) => {
      const doc = await helpers.findScoped(req, req.params.id, { include: [] });
      const versions = await db.DocumentVersion.findAll({
        where: { documentId: doc.id },
        attributes: { exclude: ['storagePath'] },
        include: [ref(db.User, 'uploadedBy', USR)],
        order: [['version', 'DESC']],
      });
      res.json({ data: versions });
    });

    // Secure download (optionally a specific version)
    r.get('/:id/download', requirePermission('documents:view'), async (req, res) => {
      const doc = await helpers.findScoped(req, req.params.id, { include: [] });
      let file = { storagePath: doc.storagePath, fileName: doc.fileName, mimeType: doc.mimeType };
      if (req.query.version) {
        const v = await db.DocumentVersion.findOne({ where: { documentId: doc.id, version: parseInt(req.query.version, 10) } });
        if (!v) throw notFound('Version not found');
        file = v;
      }
      const full = path.resolve(config.uploadDir, file.storagePath);
      if (!full.startsWith(config.uploadDir) || !fs.existsSync(full)) throw notFound('File not found in storage');
      await audit.log(req, 'document.download', 'Document', doc.id, { version: req.query.version || doc.currentVersion });
      res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
      res.setHeader('Cache-Control', 'private, no-store');
      fs.createReadStream(full).pipe(res);
    });
  },
});

module.exports = express.Router().use('/', router);
module.exports.LEVEL = LEVEL;
