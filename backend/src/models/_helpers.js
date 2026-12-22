'use strict';
const enums = require('../config/enums');

/** Shared attribute builders to keep model definitions consistent. */
module.exports = (DataTypes) => ({
  pk: () => ({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, allowNull: false },
  }),
  fk: (allowNull = true) => ({ type: DataTypes.UUID, allowNull }),
  str: (len = 255, allowNull = true) => ({ type: DataTypes.STRING(len), allowNull }),
  reqStr: (len = 255) => ({ type: DataTypes.STRING(len), allowNull: false }),
  text: () => ({ type: DataTypes.TEXT, allowNull: true }),
  money: (allowNull = false) => ({ type: DataTypes.DECIMAL(15, 2), allowNull, defaultValue: allowNull ? null : 0 }),
  num: () => ({ type: DataTypes.DECIMAL(15, 2), allowNull: true }),
  int: (def = null) => ({ type: DataTypes.INTEGER, allowNull: def === null, defaultValue: def }),
  bool: (def = false) => ({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue: def }),
  date: (allowNull = true) => ({ type: DataTypes.DATEONLY, allowNull }),
  datetime: (allowNull = true) => ({ type: DataTypes.DATE, allowNull }),
  json: (def = null) => ({ type: DataTypes.JSONB, allowNull: true, defaultValue: def }),
  /** ENUM from config/enums.js by key */
  en: (key, def) => {
    const values = enums[key];
    if (!values) throw new Error(`Unknown enum ${key}`);
    return { type: DataTypes.ENUM(...values), allowNull: false, defaultValue: def === undefined ? values[0] : def };
  },
  enNullable: (key) => ({ type: DataTypes.ENUM(...enums[key]), allowNull: true }),
  currency: () => ({ type: DataTypes.STRING(3), allowNull: false, defaultValue: 'USD' }),
});
