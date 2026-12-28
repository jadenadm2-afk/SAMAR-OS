'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const OrganizationUnit = sequelize.define(
    'OrganizationUnit',
    {
      ...h.pk(),
      code: h.str(30),
      nameAr: h.reqStr(150),
      nameEn: h.reqStr(150),
      type: h.en('orgUnitType', 'unit'),
      parentId: h.fk(),
      managerEmployeeId: h.fk(),
      officeId: h.fk(),
      sortOrder: h.int(0),
      isActive: h.bool(true),
      description: h.text(),
    },
    { tableName: 'OrganizationUnits', paranoid: true }
  );

  const Department = sequelize.define(
    'Department',
    {
      ...h.pk(),
      code: h.str(30),
      nameAr: h.reqStr(150),
      nameEn: h.reqStr(150),
      organizationUnitId: h.fk(),
      managerId: h.fk(),
      description: h.text(),
    },
    { tableName: 'Departments', paranoid: true }
  );

  const Office = sequelize.define(
    'Office',
    {
      ...h.pk(),
      code: h.str(30),
      nameAr: h.reqStr(150),
      nameEn: h.reqStr(150),
      type: h.en('officeType', 'branch'),
      governorate: h.str(60),
      city: h.str(100),
      address: h.str(255),
      phone: h.str(30),
      email: h.str(150),
      managerId: h.fk(),
      isActive: h.bool(true),
    },
    { tableName: 'Offices', paranoid: true }
  );

  OrganizationUnit.associate = (m) => {
    OrganizationUnit.belongsTo(m.OrganizationUnit, { foreignKey: 'parentId', as: 'parent' });
    OrganizationUnit.hasMany(m.OrganizationUnit, { foreignKey: 'parentId', as: 'children' });
    OrganizationUnit.hasMany(m.Department, { foreignKey: 'organizationUnitId', as: 'departments' });
    OrganizationUnit.belongsTo(m.Employee, { foreignKey: 'managerEmployeeId', as: 'managerEmployee', constraints: false });
    OrganizationUnit.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office', constraints: false });
  };
  Department.associate = (m) => {
    Department.belongsTo(m.OrganizationUnit, { foreignKey: 'organizationUnitId', as: 'organizationUnit' });
    Department.belongsTo(m.User, { foreignKey: 'managerId', as: 'manager', constraints: false });
  };
  Office.associate = (m) => {
    Office.belongsTo(m.User, { foreignKey: 'managerId', as: 'manager', constraints: false });
  };

  return { OrganizationUnit, Department, Office };
};
