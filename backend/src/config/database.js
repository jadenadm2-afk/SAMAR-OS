'use strict';
// Sequelize / sequelize-cli database configuration.
const config = require('./index');

const base = {
  url: config.databaseUrl,
  dialect: 'postgres',
  logging: false,
  define: {
    underscored: false,
    freezeTableName: false,
  },
  migrationStorageTableName: 'SequelizeMeta',
  seederStorage: 'sequelize',
  seederStorageTableName: 'SequelizeData',
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
};

if (config.dbSsl) {
  base.dialectOptions = { ssl: { require: true, rejectUnauthorized: false } };
}

module.exports = {
  development: { ...base },
  test: { ...base },
  production: { ...base },
};
