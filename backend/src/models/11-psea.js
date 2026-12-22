'use strict';
const helpers = require('./_helpers');

/**
 * PSEA & Safeguarding. Fields suffixed with "Enc" are encrypted at rest (AES-256-GCM)
 * by services/psea.service.js and are never exposed by generic endpoints.
 */
module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Complaint = sequelize.define(
    'Complaint',
    {
      ...h.pk(),
      referenceCode: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      channel: h.en('complaintChannel', 'hotline'),
      category: h.en('complaintCategory', 'other'),
      sensitivity: h.en('complaintSensitivity', 'sensitive'),
      receivedAt: h.datetime(false),
      isAnonymous: h.bool(false),
      complainantNameEnc: h.text(),
      complainantContactEnc: h.text(),
      complainantGender: h.enNullable('gender'),
      complainantAgeGroup: h.en('ageGroup', 'unknown'),
      governorate: h.str(60),
      descriptionEnc: h.text(),
      status: h.en('complaintStatus', 'received'),
      officeId: h.fk(),
      projectId: h.fk(),
      receivedById: h.fk(),
      closedAt: h.datetime(),
      createdById: h.fk(),
    },
    { tableName: 'Complaints', paranoid: true, indexes: [{ fields: ['status'] }, { fields: ['category'] }] }
  );

  const Case = sequelize.define(
    'Case',
    {
      ...h.pk(),
      caseNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      complaintId: h.fk(),
      title: h.reqStr(250),
      caseManagerId: h.fk(),
      priority: h.en('casePriority', 'medium'),
      status: h.en('caseStatus', 'open'),
      openedAt: h.datetime(false),
      responseDeadline: h.date(),
      closedAt: h.datetime(),
      closureReason: h.text(),
      survivorSupportProvided: h.bool(false),
      summaryEnc: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Cases', paranoid: true }
  );

  const CaseAction = sequelize.define(
    'CaseAction',
    {
      ...h.pk(),
      caseId: h.fk(false),
      actionDate: h.datetime(false),
      actionType: h.reqStr(100),
      notesEnc: h.text(),
      performedById: h.fk(),
    },
    { tableName: 'CaseActions' }
  );

  const Referral = sequelize.define(
    'Referral',
    {
      ...h.pk(),
      caseId: h.fk(false),
      referredTo: h.reqStr(200),
      serviceType: h.en('referralService', 'other'),
      referralDate: h.date(false),
      consentObtained: h.bool(false),
      status: h.en('referralStatus', 'pending'),
      feedback: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Referrals', paranoid: true }
  );

  Complaint.associate = (m) => {
    Complaint.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Complaint.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Complaint.belongsTo(m.User, { foreignKey: 'receivedById', as: 'receivedBy' });
    Complaint.hasMany(m.Case, { foreignKey: 'complaintId', as: 'cases' });
  };
  Case.associate = (m) => {
    Case.belongsTo(m.Complaint, { foreignKey: 'complaintId', as: 'complaint' });
    Case.belongsTo(m.User, { foreignKey: 'caseManagerId', as: 'caseManager' });
    Case.hasMany(m.CaseAction, { foreignKey: 'caseId', as: 'actions' });
    Case.hasMany(m.Referral, { foreignKey: 'caseId', as: 'referrals' });
  };
  CaseAction.associate = (m) => {
    CaseAction.belongsTo(m.Case, { foreignKey: 'caseId', as: 'case', onDelete: 'CASCADE' });
    CaseAction.belongsTo(m.User, { foreignKey: 'performedById', as: 'performedBy' });
  };
  Referral.associate = (m) => {
    Referral.belongsTo(m.Case, { foreignKey: 'caseId', as: 'case', onDelete: 'CASCADE' });
  };

  return { Complaint, Case, CaseAction, Referral };
};
