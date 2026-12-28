'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Employee = sequelize.define(
    'Employee',
    {
      ...h.pk(),
      employeeNumber: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      fullNameAr: h.reqStr(150),
      fullNameEn: h.str(150),
      gender: h.enNullable('gender'),
      dateOfBirth: h.date(),
      nationalId: h.str(50),
      nationality: h.str(60),
      maritalStatus: h.enNullable('maritalStatus'),
      email: h.str(150),
      phone: h.str(30),
      address: h.str(255),
      emergencyContact: h.str(255),
      jobTitle: h.str(150),
      grade: h.str(30),
      departmentId: h.fk(),
      officeId: h.fk(),
      supervisorId: h.fk(),
      organizationUnitId: h.fk(),
      photoPath: h.str(255),
      photoMime: h.str(50),
      photoUpdatedAt: h.datetime(),
      userId: { type: DataTypes.UUID, allowNull: true, unique: true },
      hireDate: h.date(),
      status: h.en('employeeStatus', 'active'),
      terminationDate: h.date(),
      terminationReason: h.text(),
      qualifications: h.json([]),
      experience: h.json([]),
      // Payroll-sensitive fields (payroll:view / payroll:update)
      basicSalary: h.money(true),
      allowances: h.money(true),
      salaryCurrency: { type: DataTypes.STRING(3), allowNull: true },
      bankName: h.str(120),
      bankAccount: h.str(60),
      createdById: h.fk(),
    },
    { tableName: 'Employees', paranoid: true, indexes: [{ fields: ['officeId'] }, { fields: ['departmentId'] }] }
  );

  const EmploymentContract = sequelize.define(
    'EmploymentContract',
    {
      ...h.pk(),
      employeeId: h.fk(false),
      contractNumber: h.reqStr(50),
      type: h.en('contractType', 'fixed_term'),
      startDate: h.date(false),
      endDate: h.date(),
      salary: h.money(true),
      currency: h.currency(),
      projectId: h.fk(),
      status: h.en('contractStatus', 'draft'),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'EmploymentContracts', paranoid: true }
  );

  const LeaveRequest = sequelize.define(
    'LeaveRequest',
    {
      ...h.pk(),
      employeeId: h.fk(false),
      officeId: h.fk(),
      type: h.en('leaveType', 'annual'),
      startDate: h.date(false),
      endDate: h.date(false),
      days: { type: DataTypes.DECIMAL(5, 1), allowNull: false, defaultValue: 1 },
      reason: h.text(),
      status: h.en('leaveStatus', 'pending'),
      approvedById: h.fk(),
      decidedAt: h.datetime(),
      decisionNote: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'LeaveRequests', paranoid: true }
  );

  const Attendance = sequelize.define(
    'Attendance',
    {
      ...h.pk(),
      employeeId: h.fk(false),
      officeId: h.fk(),
      date: h.date(false),
      checkIn: h.datetime(),
      checkOut: h.datetime(),
      status: h.en('attendanceStatus', 'present'),
      notes: h.str(255),
      createdById: h.fk(),
    },
    { tableName: 'Attendance', indexes: [{ unique: true, fields: ['employeeId', 'date'] }] }
  );

  const PerformanceReview = sequelize.define(
    'PerformanceReview',
    {
      ...h.pk(),
      employeeId: h.fk(false),
      reviewerId: h.fk(),
      period: h.reqStr(50),
      reviewDate: h.date(),
      score: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
      rating: h.enNullable('reviewRating'),
      strengths: h.text(),
      improvements: h.text(),
      goals: h.text(),
      status: h.en('reviewStatus', 'draft'),
      createdById: h.fk(),
    },
    { tableName: 'PerformanceReviews', paranoid: true }
  );

  const Training = sequelize.define(
    'Training',
    {
      ...h.pk(),
      employeeId: h.fk(false),
      title: h.reqStr(200),
      provider: h.str(150),
      startDate: h.date(),
      endDate: h.date(),
      hours: h.int(),
      cost: h.money(true),
      status: h.en('trainingStatus', 'planned'),
      certificate: h.bool(false),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Trainings', paranoid: true }
  );

  Employee.associate = (m) => {
    Employee.belongsTo(m.Department, { foreignKey: 'departmentId', as: 'department' });
    Employee.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Employee.belongsTo(m.Employee, { foreignKey: 'supervisorId', as: 'supervisor' });
    Employee.belongsTo(m.User, { foreignKey: 'userId', as: 'user' });
    Employee.hasMany(m.EmploymentContract, { foreignKey: 'employeeId', as: 'contracts' });
  };
  EmploymentContract.associate = (m) => {
    EmploymentContract.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee', onDelete: 'CASCADE' });
    EmploymentContract.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
  };
  LeaveRequest.associate = (m) => {
    LeaveRequest.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee', onDelete: 'CASCADE' });
    LeaveRequest.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
  };
  Attendance.associate = (m) => {
    Attendance.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee', onDelete: 'CASCADE' });
  };
  PerformanceReview.associate = (m) => {
    PerformanceReview.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee', onDelete: 'CASCADE' });
    PerformanceReview.belongsTo(m.User, { foreignKey: 'reviewerId', as: 'reviewer' });
  };
  Training.associate = (m) => {
    Training.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee', onDelete: 'CASCADE' });
  };

  return { Employee, EmploymentContract, LeaveRequest, Attendance, PerformanceReview, Training };
};
