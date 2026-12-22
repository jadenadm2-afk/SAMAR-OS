'use strict';
/** Auto-generated initial schema snapshot for domain: hr. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Employees', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeNumber: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      fullNameAr: { type: Sequelize.STRING(150), allowNull: false },
      fullNameEn: { type: Sequelize.STRING(150), allowNull: true },
      gender: { type: Sequelize.ENUM('male', 'female'), allowNull: true },
      dateOfBirth: { type: Sequelize.DATEONLY, allowNull: true },
      nationalId: { type: Sequelize.STRING(50), allowNull: true },
      nationality: { type: Sequelize.STRING(60), allowNull: true },
      maritalStatus: { type: Sequelize.ENUM('single', 'married', 'divorced', 'widowed'), allowNull: true },
      email: { type: Sequelize.STRING(150), allowNull: true },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      emergencyContact: { type: Sequelize.STRING(255), allowNull: true },
      jobTitle: { type: Sequelize.STRING(150), allowNull: true },
      grade: { type: Sequelize.STRING(30), allowNull: true },
      departmentId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      supervisorId: { type: Sequelize.UUID, allowNull: true },
      userId: { type: Sequelize.UUID, allowNull: true, unique: true },
      hireDate: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.ENUM('active', 'on_leave', 'suspended', 'terminated'), allowNull: false, defaultValue: "active" },
      terminationDate: { type: Sequelize.DATEONLY, allowNull: true },
      terminationReason: { type: Sequelize.TEXT, allowNull: true },
      qualifications: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      experience: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      basicSalary: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      allowances: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      salaryCurrency: { type: Sequelize.STRING(3), allowNull: true },
      bankName: { type: Sequelize.STRING(120), allowNull: true },
      bankAccount: { type: Sequelize.STRING(60), allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Employees', ['officeId'], { name: 'employees_officeid_idx' });
    await queryInterface.addIndex('Employees', ['departmentId'], { name: 'employees_departmentid_idx' });
    await queryInterface.createTable('EmploymentContracts', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      contractNumber: { type: Sequelize.STRING(50), allowNull: false },
      type: { type: Sequelize.ENUM('permanent', 'fixed_term', 'consultancy', 'volunteer', 'daily'), allowNull: false, defaultValue: "fixed_term" },
      startDate: { type: Sequelize.DATEONLY, allowNull: false },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      salary: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      projectId: { type: Sequelize.UUID, allowNull: true },
      status: { type: Sequelize.ENUM('draft', 'active', 'expired', 'terminated'), allowNull: false, defaultValue: "draft" },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('LeaveRequests', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      officeId: { type: Sequelize.UUID, allowNull: true },
      type: { type: Sequelize.ENUM('annual', 'sick', 'maternity', 'paternity', 'unpaid', 'emergency', 'other'), allowNull: false, defaultValue: "annual" },
      startDate: { type: Sequelize.DATEONLY, allowNull: false },
      endDate: { type: Sequelize.DATEONLY, allowNull: false },
      days: { type: Sequelize.DECIMAL(5, 1), allowNull: false, defaultValue: 1 },
      reason: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('pending', 'approved', 'rejected', 'cancelled'), allowNull: false, defaultValue: "pending" },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      decidedAt: { type: Sequelize.DATE, allowNull: true },
      decisionNote: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Attendance', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      officeId: { type: Sequelize.UUID, allowNull: true },
      date: { type: Sequelize.DATEONLY, allowNull: false },
      checkIn: { type: Sequelize.DATE, allowNull: true },
      checkOut: { type: Sequelize.DATE, allowNull: true },
      status: { type: Sequelize.ENUM('present', 'absent', 'late', 'leave', 'remote', 'holiday'), allowNull: false, defaultValue: "present" },
      notes: { type: Sequelize.STRING(255), allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('Attendance', ['employeeId', 'date'], { name: 'attendance_employeeid_date_uq', unique: true });
    await queryInterface.createTable('PerformanceReviews', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      reviewerId: { type: Sequelize.UUID, allowNull: true },
      period: { type: Sequelize.STRING(50), allowNull: false },
      reviewDate: { type: Sequelize.DATEONLY, allowNull: true },
      score: { type: Sequelize.DECIMAL(5, 2), allowNull: true },
      rating: { type: Sequelize.ENUM('outstanding', 'exceeds', 'meets', 'needs_improvement', 'unsatisfactory'), allowNull: true },
      strengths: { type: Sequelize.TEXT, allowNull: true },
      improvements: { type: Sequelize.TEXT, allowNull: true },
      goals: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('draft', 'submitted', 'acknowledged'), allowNull: false, defaultValue: "draft" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Trainings', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      provider: { type: Sequelize.STRING(150), allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      hours: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      cost: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      status: { type: Sequelize.ENUM('planned', 'ongoing', 'completed', 'cancelled'), allowNull: false, defaultValue: "planned" },
      certificate: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Trainings');
    await queryInterface.dropTable('PerformanceReviews');
    await queryInterface.dropTable('Attendance');
    await queryInterface.dropTable('LeaveRequests');
    await queryInterface.dropTable('EmploymentContracts');
    await queryInterface.dropTable('Employees');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Employees_gender";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Employees_maritalStatus";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Employees_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_EmploymentContracts_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_EmploymentContracts_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_LeaveRequests_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_LeaveRequests_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Attendance_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_PerformanceReviews_rating";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_PerformanceReviews_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Trainings_status";');
  },
};
