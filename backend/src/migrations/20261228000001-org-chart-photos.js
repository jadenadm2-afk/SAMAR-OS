'use strict';
/** Org chart support: unit managers/offices, employee unit assignment and profile photos. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(qi, Sequelize) {
    await qi.addColumn('Employees', 'organizationUnitId', { type: Sequelize.UUID, allowNull: true });
    await qi.addColumn('Employees', 'photoPath', { type: Sequelize.STRING(255), allowNull: true });
    await qi.addColumn('Employees', 'photoMime', { type: Sequelize.STRING(50), allowNull: true });
    await qi.addColumn('Employees', 'photoUpdatedAt', { type: Sequelize.DATE, allowNull: true });
    await qi.addColumn('OrganizationUnits', 'managerEmployeeId', { type: Sequelize.UUID, allowNull: true });
    await qi.addColumn('OrganizationUnits', 'officeId', { type: Sequelize.UUID, allowNull: true });
    await qi.addColumn('OrganizationUnits', 'sortOrder', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
    await qi.addColumn('OrganizationUnits', 'isActive', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true });

    const fk = (table, field, name, refTable) =>
      qi.addConstraint(table, {
        fields: [field], type: 'foreign key', name,
        references: { table: refTable, field: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
      });
    await fk('Employees', 'organizationUnitId', 'fk_employees_organizationunitid', 'OrganizationUnits');
    await fk('OrganizationUnits', 'managerEmployeeId', 'fk_organizationunits_manageremployeeid', 'Employees');
    await fk('OrganizationUnits', 'officeId', 'fk_organizationunits_officeid', 'Offices');
    await qi.addIndex('Employees', ['organizationUnitId']);
  },

  async down(qi) {
    await qi.removeConstraint('Employees', 'fk_employees_organizationunitid');
    await qi.removeConstraint('OrganizationUnits', 'fk_organizationunits_manageremployeeid');
    await qi.removeConstraint('OrganizationUnits', 'fk_organizationunits_officeid');
    for (const c of ['organizationUnitId', 'photoPath', 'photoMime', 'photoUpdatedAt']) await qi.removeColumn('Employees', c);
    for (const c of ['managerEmployeeId', 'officeId', 'sortOrder', 'isActive']) await qi.removeColumn('OrganizationUnits', c);
  },
};
