'use strict';
const express = require('express');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { notifyUsers } = require('../services/notification.service');
const { requirePermission } = require('../middleware/auth');
const { USR, OFF } = require('./_refs');

const meetingsRouter = express.Router();

const participantsSchema = z.array(z.string().uuid()).max(300);

meetingsRouter.use(
  '/',
  createResourceRouter({
    name: 'Meeting',
    model: db.Meeting,
    module: 'meetings',
    searchFields: ['title', 'agenda', 'location'],
    filterFields: ['type', 'status', 'officeId', 'organizerId'],
    dateField: 'scheduledAt',
    scope: {
      office: 'officeId',
      own: ['organizerId', 'createdById'],
      // Invited participants can always see the meeting.
      extra: (user) => [{ participants: { [Op.contains]: [user.id] } }],
    },
    schemaOverrides: { participants: participantsSchema },
    include: [ref(db.User, 'organizer', USR), ref(db.Office, 'office', OFF)],
    detailInclude: [
      ref(db.User, 'organizer', USR),
      ref(db.Office, 'office', OFF),
      { model: db.Decision, as: 'decisions', required: false, include: [ref(db.User, 'responsible', USR)] },
    ],
    defaultOrder: [['scheduledAt', 'DESC']],
    listWhere: (req) => (req.query.invited === 'true' ? { participants: { [Op.contains]: [req.user.id] } } : {}),
    hooks: {
      beforeCreate: (data, req) => ({ ...data, organizerId: data.organizerId || req.user.id }),
      afterCreate: async (rec, req, t) => {
        await notifyUsers(
          (rec.participants || []).filter((id) => id !== req.user.id),
          {
            type: 'meeting.invited',
            titleAr: `دعوة لاجتماع: ${rec.title}`,
            titleEn: `Meeting invitation: ${rec.title}`,
            link: '/meetings',
            entity: 'Meeting',
            entityId: rec.id,
          },
          { transaction: t }
        );
      },
    },
  })
);

const decisionsRouter = createResourceRouter({
  name: 'Decision',
  model: db.Decision,
  module: 'meetings',
  searchFields: ['title', 'number', 'description'],
  filterFields: ['meetingId', 'status', 'type', 'responsibleId'],
  dateField: 'dueDate',
  include: [ref(db.Meeting, 'meeting', ['id', 'title', 'scheduledAt', 'type']), ref(db.User, 'responsible', USR)],
  defaultOrder: [['dueDate', 'ASC NULLS LAST']],
  transform: (json) => ({
    ...json,
    isOverdue:
      !!json.dueDate && !['implemented', 'cancelled'].includes(json.status) && json.dueDate < new Date().toISOString().slice(0, 10),
  }),
  hooks: {
    afterCreate: async (rec, req, t) => {
      if (rec.responsibleId && rec.responsibleId !== req.user.id) {
        await notifyUsers(
          [rec.responsibleId],
          { type: 'decision.assigned', titleAr: `قرار/توصية بمسؤوليتك: ${rec.title}`, titleEn: `Decision assigned to you: ${rec.title}`, link: '/meetings/decisions', entity: 'Decision', entityId: rec.id },
          { transaction: t }
        );
      }
    },
  },
  extend(r, helpers) {
    // Convert a decision into a follow-up task for the responsible person.
    r.post('/:id/create-task', requirePermission('tasks:create'), async (req, res) => {
      const decision = await helpers.findScoped(req, req.params.id);
      const task = await db.Task.create({
        title: decision.title,
        description: decision.description,
        decisionId: decision.id,
        assigneeId: decision.responsibleId,
        dueDate: decision.dueDate,
        officeId: req.user.officeId,
        createdById: req.user.id,
      });
      res.status(201).json({ data: task });
    });
  },
});

module.exports = { meetingsRouter, decisionsRouter };
