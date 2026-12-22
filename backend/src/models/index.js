'use strict';
const fs = require('fs');
const path = require('path');
const pg = require('pg');
const { Sequelize, DataTypes } = require('sequelize');
const dbConfig = require('../config/database');
const appConfig = require('../config');

// Return NUMERIC/DECIMAL columns as JS numbers instead of strings.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
// Return INT8 (count(*)) as numbers.
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
// Sequelize registers its own parser for DECIMAL (returns strings) - override it too.
DataTypes.postgres.DECIMAL.parse = (v) => (v === null ? null : parseFloat(v));

const cfg = dbConfig[appConfig.env] || dbConfig.development;
const sequelize = new Sequelize(cfg.url, cfg);

const db = {};

// Each domain file exports (sequelize, DataTypes) => ({ ModelA, ModelB, ... })
fs.readdirSync(__dirname)
  .filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'))
  .sort()
  .forEach((file) => {
    const defined = require(path.join(__dirname, file))(sequelize, DataTypes);
    Object.entries(defined).forEach(([name, model]) => {
      if (db[name]) throw new Error(`Duplicate model name ${name}`);
      db[name] = model;
    });
  });

Object.values(db).forEach((model) => {
  if (typeof model.associate === 'function') model.associate(db);
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
