'use strict';
/**
 * Generates explicit, immutable Sequelize migration files from the current model
 * definitions (one migration per domain + a final foreign-key migration).
 *
 * This is used ONCE to snapshot the initial schema. After the initial release,
 * every schema change must be written as a NEW migration file
 * (npx sequelize-cli migration:generate --name <change>) and never by editing
 * existing migrations.
 *
 * Usage: node scripts/generate-migrations.js [--force]
 */
const fs = require('fs');
const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');

const MODELS_DIR = path.join(__dirname, '..', 'src', 'models');
const OUT_DIR = path.join(__dirname, '..', 'src', 'migrations');
const STAMP = '20261222';
const force = process.argv.includes('--force');

const existing = fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.js')) : [];
if (existing.length && !force) {
  console.error('Migrations already exist. Refusing to overwrite (use --force only before first deployment).');
  process.exit(1);
}
fs.mkdirSync(OUT_DIR, { recursive: true });
if (force) existing.forEach((f) => fs.unlinkSync(path.join(OUT_DIR, f)));

// Build all models on a throwaway instance (no DB connection is made).
const sequelize = new Sequelize('postgres://x:x@localhost:5432/x', { dialect: 'postgres', logging: false });
const domains = [];
const all = {};
fs.readdirSync(MODELS_DIR)
  .filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_'))
  .sort()
  .forEach((file) => {
    const defined = require(path.join(MODELS_DIR, file))(sequelize, DataTypes);
    domains.push({ name: file.replace(/^\d+-/, '').replace('.js', ''), models: Object.values(defined) });
    Object.assign(all, defined);
  });
Object.values(all).forEach((m) => m.associate && m.associate(all));

const q = (s) => `'${String(s).replace(/'/g, "\\'")}'`;

function typeToCode(type) {
  const key = type.key || type.constructor.key;
  switch (key) {
    case 'STRING':
      return `Sequelize.STRING(${type._length || 255})`;
    case 'TEXT':
      return 'Sequelize.TEXT';
    case 'INTEGER':
      return 'Sequelize.INTEGER';
    case 'BIGINT':
      return 'Sequelize.BIGINT';
    case 'DECIMAL':
      return `Sequelize.DECIMAL(${type._precision}, ${type._scale})`;
    case 'BOOLEAN':
      return 'Sequelize.BOOLEAN';
    case 'DATE':
      return 'Sequelize.DATE';
    case 'DATEONLY':
      return 'Sequelize.DATEONLY';
    case 'UUID':
      return 'Sequelize.UUID';
    case 'JSONB':
      return 'Sequelize.JSONB';
    case 'ENUM':
      return `Sequelize.ENUM(${type.values.map(q).join(', ')})`;
    default:
      throw new Error(`Unsupported type ${key}`);
  }
}

function defaultToCode(def) {
  if (def === undefined) return null;
  if (def instanceof DataTypes.UUIDV4 || def === DataTypes.UUIDV4) return "Sequelize.literal('gen_random_uuid()')";
  if (def instanceof DataTypes.NOW || def === DataTypes.NOW) return "Sequelize.fn('now')";
  return JSON.stringify(def);
}

function columnCode(name, attr) {
  const parts = [`type: ${typeToCode(attr.type)}`];
  parts.push(`allowNull: ${attr.primaryKey ? false : attr.allowNull !== false}`);
  if (attr.primaryKey) parts.push('primaryKey: true');
  if (attr.unique === true) parts.push('unique: true');
  const d = defaultToCode(attr.defaultValue);
  if (d !== null) parts.push(`defaultValue: ${d}`);
  return `      ${name}: { ${parts.join(', ')} },`;
}

const fkList = [];

function domainMigration(domain) {
  const up = [];
  const down = [];
  const enumDrops = [];
  domain.models.forEach((model) => {
    const table = model.getTableName();
    const compositeUniques = {};
    const cols = Object.entries(model.rawAttributes).map(([name, attr]) => {
      if (typeof attr.unique === 'string') (compositeUniques[attr.unique] = compositeUniques[attr.unique] || []).push(name);
      if (attr.references) {
        const refTable = typeof attr.references.model === 'string' ? attr.references.model : attr.references.model.tableName;
        fkList.push({
          table,
          column: name,
          refTable,
          refKey: attr.references.key || 'id',
          onDelete: attr.onDelete || 'SET NULL',
          onUpdate: attr.onUpdate || 'CASCADE',
        });
      }
      if ((attr.type.key || attr.type.constructor.key) === 'ENUM') enumDrops.push(`enum_${table}_${name}`);
      return columnCode(name, attr);
    });
    up.push(`    await queryInterface.createTable(${q(table)}, {\n${cols.join('\n')}\n    });`);
    const declared = (model.options.indexes || []).map((i) => i.fields.map((f) => (typeof f === 'string' ? f : f.name)).sort().join(','));
    Object.values(compositeUniques).forEach((fields) => {
      if (declared.includes([...fields].sort().join(','))) return; // already declared as an index
      const name = `${table}_${fields.join('_')}_uq`.toLowerCase().slice(0, 63);
      up.push(`    await queryInterface.addIndex(${q(table)}, [${fields.map(q).join(', ')}], { name: ${q(name)}, unique: true });`);
    });
    (model.options.indexes || []).forEach((idx) => {
      const fields = idx.fields.map((f) => (typeof f === 'string' ? f : f.name));
      const name = `${table}_${fields.join('_')}${idx.unique ? '_uq' : '_idx'}`.toLowerCase().slice(0, 63);
      up.push(
        `    await queryInterface.addIndex(${q(table)}, [${fields.map(q).join(', ')}], { name: ${q(name)}${idx.unique ? ', unique: true' : ''} });`
      );
    });
    down.unshift(`    await queryInterface.dropTable(${q(table)});`);
  });
  enumDrops.forEach((e) => down.push(`    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "${e}";');`));
  return `'use strict';
/** Auto-generated initial schema snapshot for domain: ${domain.name}. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
${up.join('\n')}
  },

  async down(queryInterface) {
${down.join('\n')}
  },
};
`;
}

domains.forEach((domain, i) => {
  const file = `${STAMP}${String(i + 1).padStart(6, '0')}-create-${domain.name}.js`;
  fs.writeFileSync(path.join(OUT_DIR, file), domainMigration(domain));
  console.log('created', file);
});

// Foreign keys are added after all tables exist (handles circular references).
const fkUp = fkList.map((fk) => {
  const name = `fk_${fk.table}_${fk.column}`.toLowerCase().slice(0, 63);
  return `    await queryInterface.addConstraint(${q(fk.table)}, { fields: [${q(fk.column)}], type: 'foreign key', name: ${q(name)}, references: { table: ${q(fk.refTable)}, field: ${q(fk.refKey)} }, onDelete: ${q(fk.onDelete)}, onUpdate: ${q(fk.onUpdate)} });`;
});
const fkDown = fkList
  .map((fk) => `    await queryInterface.removeConstraint(${q(fk.table)}, ${q(`fk_${fk.table}_${fk.column}`.toLowerCase().slice(0, 63))});`)
  .reverse();
const fkFile = `${STAMP}${String(99).padStart(6, '0')}-add-foreign-keys.js`;
fs.writeFileSync(
  path.join(OUT_DIR, fkFile),
  `'use strict';
/** Auto-generated foreign key constraints for the initial schema. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
${fkUp.join('\n')}
  },

  async down(queryInterface) {
${fkDown.join('\n')}
  },
};
`
);
console.log('created', fkFile, `(${fkList.length} constraints)`);
