'use strict';
const express = require('express');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const authController = require('../controllers/auth.controller');

const publicRoutes = require('./public.routes');
const organizationRoutes = require('./organization.routes');
const hrRoutes = require('./hr.routes');
const programs = require('./programs.routes');
const financeRoutes = require('./finance.routes');
const procurementRoutes = require('./procurement.routes');
const inventoryRoutes = require('./inventory.routes');
const partnersRoutes = require('./partners.routes');
const documentsRoutes = require('./documents.routes');
const mealRoutes = require('./meal.routes');
const pseaRoutes = require('./psea.routes');
const meetings = require('./meetings.routes');
const usersRoutes = require('./users.routes');
const rolesRoutes = require('./roles.routes');
const selfRoutes = require('./self.routes');
const system = require('./system.routes');
const reports = require('./reports.routes');
const approvalsRoutes = require('./approvals.routes');

const router = express.Router();

// Public
router.use('/', publicRoutes);

// Authentication
router.post('/auth/login', authLimiter, authController.login);
router.post('/auth/refresh', authLimiter, authController.refresh);
router.post('/auth/logout', authController.logout);
router.get('/auth/me', authenticate, authController.me);
router.put('/auth/me', authenticate, authController.updateProfile);
router.post('/auth/change-password', authenticate, authLimiter, authController.changePassword);

// Everything below requires authentication
router.use(authenticate);

router.use('/meta', system.metaRouter);
router.use('/lookup', system.lookupRouter);
router.use('/notifications', system.notificationsRouter);
router.use('/audit-logs', system.auditRouter);
router.use('/dashboard', reports.dashboardRouter);
router.use('/reports', reports.reportsRouter);

router.use('/users', usersRoutes);
router.use('/roles', rolesRoutes);
router.use('/organization', organizationRoutes);
router.use('/approvals', approvalsRoutes);
router.use('/hr', hrRoutes);
router.use('/self', selfRoutes);
router.use('/programs', programs.programsRouter);
router.use('/projects', programs.projectsRouter);
router.use('/activities', programs.activitiesRouter);
router.use('/project-risks', programs.risksRouter);
router.use('/tasks', programs.tasksRouter);
router.use('/finance', financeRoutes);
router.use('/procurement', procurementRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/partners', partnersRoutes);
router.use('/documents', documentsRoutes);
router.use('/meal', mealRoutes);
router.use('/psea', pseaRoutes);
router.use('/meetings', meetings.meetingsRouter);
router.use('/decisions', meetings.decisionsRouter);

module.exports = router;
