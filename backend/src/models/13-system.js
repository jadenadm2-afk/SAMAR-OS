'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  /** Atomic counters used to generate human-readable sequential references (e.g. TRX-2026-00001). */
  const Sequence = sequelize.define(
    'Sequence',
    {
      key: { type: DataTypes.STRING(60), primaryKey: true, allowNull: false },
      value: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    { tableName: 'Sequences' }
  );

  /** Key/value organization settings (e.g. data retention, organization profile). */
  const Setting = sequelize.define(
    'Setting',
    {
      key: { type: DataTypes.STRING(80), primaryKey: true, allowNull: false },
      value: h.json(),
      updatedById: h.fk(),
    },
    { tableName: 'Settings' }
  );

  return { Sequence, Setting };
};
