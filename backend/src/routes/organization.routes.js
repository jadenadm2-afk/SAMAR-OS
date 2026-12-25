'use strict';
const express = require('express');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { USR, NAMED } = require('./_refs');

const router = express.Router();

router.use(
  '/units',
  createResourceRouter({
    name: 'OrganizationUnit',
    model: db.OrganizationUnit,
    module: 'organization',
    searchFields: ['nameAr', 'nameEn', 'code'],
    filterFields: ['type', 'parentId'],
    include: [ref(db.OrganizationUnit, 'parent', NAMED)],
    defaultOrder: [['nameAr', 'ASC']],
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

module.exports = router;
