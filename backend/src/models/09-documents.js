'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Document = sequelize.define(
    'Document',
    {
      ...h.pk(),
      title: h.reqStr(250),
      description: h.text(),
      category: h.en('documentCategory', 'other'),
      confidentiality: h.en('confidentiality', 'internal'),
      referenceNumber: h.str(60),
      sender: h.str(200),
      recipient: h.str(200),
      correspondenceDate: h.date(),
      tags: h.json([]),
      projectId: h.fk(),
      officeId: h.fk(),
      entityType: h.str(60),
      entityId: h.str(60),
      currentVersion: h.int(0),
      fileName: h.str(255),
      mimeType: h.str(120),
      size: h.int(),
      storagePath: h.str(400),
      createdById: h.fk(),
    },
    { tableName: 'Documents', paranoid: true, indexes: [{ fields: ['category'] }, { fields: ['entityType', 'entityId'] }] }
  );

  const DocumentVersion = sequelize.define(
    'DocumentVersion',
    {
      ...h.pk(),
      documentId: h.fk(false),
      version: { type: DataTypes.INTEGER, allowNull: false },
      fileName: h.reqStr(255),
      mimeType: h.str(120),
      size: h.int(),
      storagePath: h.reqStr(400),
      checksum: h.str(128),
      notes: h.text(),
      uploadedById: h.fk(),
    },
    { tableName: 'DocumentVersions', indexes: [{ unique: true, fields: ['documentId', 'version'] }] }
  );

  Document.associate = (m) => {
    Document.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Document.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Document.belongsTo(m.User, { foreignKey: 'createdById', as: 'createdBy' });
    Document.hasMany(m.DocumentVersion, { foreignKey: 'documentId', as: 'versions' });
  };
  DocumentVersion.associate = (m) => {
    DocumentVersion.belongsTo(m.Document, { foreignKey: 'documentId', as: 'document', onDelete: 'CASCADE' });
    DocumentVersion.belongsTo(m.User, { foreignKey: 'uploadedById', as: 'uploadedBy' });
  };

  return { Document, DocumentVersion };
};
