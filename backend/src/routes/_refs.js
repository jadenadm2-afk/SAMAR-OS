'use strict';
/** Common attribute projections for associated records. */
module.exports = {
  PROJ: ['id', 'code', 'nameAr', 'nameEn'],
  USR: ['id', 'fullName', 'email'],
  OFF: ['id', 'code', 'nameAr', 'nameEn'],
  NAMED: ['id', 'nameAr', 'nameEn'],
  EMP: ['id', 'employeeNumber', 'fullNameAr', 'fullNameEn', 'officeId'],
  ORG: ['id', 'name', 'nameAr'],
};
