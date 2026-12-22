'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Donor = sequelize.define(
    'Donor',
    {
      ...h.pk(),
      name: h.reqStr(200),
      nameAr: h.str(200),
      type: h.en('donorType', 'other'),
      country: h.str(80),
      contactPerson: h.str(150),
      email: h.str(150),
      phone: h.str(30),
      website: h.str(200),
      address: h.str(255),
      status: h.en('activeStatus', 'active'),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Donors', paranoid: true }
  );

  const Partner = sequelize.define(
    'Partner',
    {
      ...h.pk(),
      name: h.reqStr(200),
      nameAr: h.str(200),
      type: h.en('partnerType', 'local_ngo'),
      sector: h.str(60),
      governorate: h.str(60),
      contactPerson: h.str(150),
      email: h.str(150),
      phone: h.str(30),
      address: h.str(255),
      status: h.en('activeStatus', 'active'),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Partners', paranoid: true }
  );

  const Agreement = sequelize.define(
    'Agreement',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      title: h.reqStr(250),
      type: h.en('agreementType', 'grant'),
      donorId: h.fk(),
      partnerId: h.fk(),
      projectId: h.fk(),
      startDate: h.date(),
      endDate: h.date(),
      amount: h.money(true),
      currency: h.currency(),
      status: h.en('agreementStatus', 'draft'),
      obligations: h.text(),
      reportingSchedule: h.json([]),
      nextReportDue: h.date(),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Agreements', paranoid: true, indexes: [{ fields: ['endDate'] }] }
  );

  Donor.associate = (m) => {
    Donor.hasMany(m.Project, { foreignKey: 'donorId', as: 'projects' });
    Donor.hasMany(m.Agreement, { foreignKey: 'donorId', as: 'agreements' });
  };
  Partner.associate = (m) => {
    Partner.hasMany(m.Agreement, { foreignKey: 'partnerId', as: 'agreements' });
  };
  Agreement.associate = (m) => {
    Agreement.belongsTo(m.Donor, { foreignKey: 'donorId', as: 'donor' });
    Agreement.belongsTo(m.Partner, { foreignKey: 'partnerId', as: 'partner' });
    Agreement.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
  };

  return { Donor, Partner, Agreement };
};
