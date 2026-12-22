'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const User = sequelize.define(
    'User',
    {
      ...h.pk(),
      fullName: h.reqStr(150),
      email: { type: DataTypes.STRING(150), allowNull: false, unique: true, validate: { isEmail: true } },
      passwordHash: h.reqStr(255),
      phone: h.str(30),
      locale: h.en('locale', 'ar'),
      isActive: h.bool(true),
      officeId: h.fk(),
      departmentId: h.fk(),
      lastLoginAt: h.datetime(),
      failedLoginAttempts: h.int(0),
      lockedUntil: h.datetime(),
      mustChangePassword: h.bool(false),
      passwordChangedAt: h.datetime(),
    },
    {
      tableName: 'Users',
      paranoid: true,
      defaultScope: { attributes: { exclude: ['passwordHash'] } },
      scopes: { withPassword: { attributes: { include: ['passwordHash'] } } },
    }
  );

  const Role = sequelize.define(
    'Role',
    {
      ...h.pk(),
      key: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      nameAr: h.reqStr(120),
      nameEn: h.reqStr(120),
      description: h.text(),
      dataScope: h.en('dataScope', 'own'),
      clearanceLevel: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1, max: 4 } },
      isSystem: h.bool(false),
    },
    { tableName: 'Roles' }
  );

  const Permission = sequelize.define(
    'Permission',
    {
      ...h.pk(),
      key: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      module: h.reqStr(40),
      action: h.reqStr(40),
      descriptionAr: h.str(200),
      descriptionEn: h.str(200),
    },
    { tableName: 'Permissions' }
  );

  const RolePermission = sequelize.define(
    'RolePermission',
    { ...h.pk(), roleId: h.fk(false), permissionId: h.fk(false) },
    { tableName: 'RolePermissions', indexes: [{ unique: true, fields: ['roleId', 'permissionId'] }] }
  );

  const UserRole = sequelize.define(
    'UserRole',
    { ...h.pk(), userId: h.fk(false), roleId: h.fk(false) },
    { tableName: 'UserRoles', indexes: [{ unique: true, fields: ['userId', 'roleId'] }] }
  );

  const RefreshToken = sequelize.define(
    'RefreshToken',
    {
      ...h.pk(),
      userId: h.fk(false),
      tokenHash: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      expiresAt: h.datetime(false),
      revokedAt: h.datetime(),
      replacedByHash: h.str(128),
      ip: h.str(64),
      userAgent: h.str(300),
    },
    { tableName: 'RefreshTokens', indexes: [{ fields: ['userId'] }] }
  );

  const AuditLog = sequelize.define(
    'AuditLog',
    {
      ...h.pk(),
      userId: h.fk(),
      action: h.reqStr(60),
      entity: h.str(80),
      entityId: h.str(80),
      changes: h.json(),
      ip: h.str(64),
      userAgent: h.str(300),
      isSensitive: h.bool(false),
    },
    {
      tableName: 'AuditLogs',
      updatedAt: false,
      indexes: [{ fields: ['entity', 'entityId'] }, { fields: ['userId'] }, { fields: ['createdAt'] }],
    }
  );

  const Notification = sequelize.define(
    'Notification',
    {
      ...h.pk(),
      userId: h.fk(false),
      type: h.reqStr(60),
      titleAr: h.reqStr(250),
      titleEn: h.reqStr(250),
      body: h.text(),
      link: h.str(300),
      entity: h.str(80),
      entityId: h.str(80),
      isRead: h.bool(false),
      readAt: h.datetime(),
    },
    { tableName: 'Notifications', indexes: [{ fields: ['userId', 'isRead'] }] }
  );

  User.associate = (m) => {
    User.belongsToMany(m.Role, { through: m.UserRole, foreignKey: 'userId', otherKey: 'roleId', as: 'roles' });
    User.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    User.belongsTo(m.Department, { foreignKey: 'departmentId', as: 'department' });
    User.hasOne(m.Employee, { foreignKey: 'userId', as: 'employee' });
  };
  Role.associate = (m) => {
    Role.belongsToMany(m.Permission, { through: m.RolePermission, foreignKey: 'roleId', otherKey: 'permissionId', as: 'permissions' });
    Role.belongsToMany(m.User, { through: m.UserRole, foreignKey: 'roleId', otherKey: 'userId', as: 'users' });
  };
  Permission.associate = (m) => {
    Permission.belongsToMany(m.Role, { through: m.RolePermission, foreignKey: 'permissionId', otherKey: 'roleId', as: 'roles' });
  };
  RolePermission.associate = (m) => {
    RolePermission.belongsTo(m.Role, { foreignKey: 'roleId', onDelete: 'CASCADE' });
    RolePermission.belongsTo(m.Permission, { foreignKey: 'permissionId', onDelete: 'CASCADE' });
  };
  UserRole.associate = (m) => {
    UserRole.belongsTo(m.User, { foreignKey: 'userId', onDelete: 'CASCADE' });
    UserRole.belongsTo(m.Role, { foreignKey: 'roleId', onDelete: 'CASCADE' });
  };
  RefreshToken.associate = (m) => {
    RefreshToken.belongsTo(m.User, { foreignKey: 'userId', onDelete: 'CASCADE' });
  };
  AuditLog.associate = (m) => {
    AuditLog.belongsTo(m.User, { foreignKey: 'userId', as: 'user', onDelete: 'SET NULL' });
  };
  Notification.associate = (m) => {
    Notification.belongsTo(m.User, { foreignKey: 'userId', onDelete: 'CASCADE' });
  };

  return { User, Role, Permission, RolePermission, UserRole, RefreshToken, AuditLog, Notification };
};
