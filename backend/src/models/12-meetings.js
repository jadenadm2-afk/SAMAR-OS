'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Meeting = sequelize.define(
    'Meeting',
    {
      ...h.pk(),
      title: h.reqStr(250),
      type: h.en('meetingType', 'management'),
      scheduledAt: h.datetime(false),
      durationMinutes: h.int(60),
      location: h.str(200),
      isOnline: h.bool(false),
      link: h.str(400),
      organizerId: h.fk(),
      officeId: h.fk(),
      participants: h.json([]),
      externalParticipants: h.text(),
      agenda: h.text(),
      minutes: h.text(),
      status: h.en('meetingStatus', 'scheduled'),
      createdById: h.fk(),
    },
    { tableName: 'Meetings', paranoid: true, indexes: [{ fields: ['scheduledAt'] }] }
  );

  const Decision = sequelize.define(
    'Decision',
    {
      ...h.pk(),
      meetingId: h.fk(),
      number: h.str(30),
      type: h.en('decisionType', 'decision'),
      title: h.reqStr(300),
      description: h.text(),
      responsibleId: h.fk(),
      dueDate: h.date(),
      status: h.en('decisionStatus', 'pending'),
      followUpNotes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Decisions', paranoid: true }
  );

  Meeting.associate = (m) => {
    Meeting.belongsTo(m.User, { foreignKey: 'organizerId', as: 'organizer' });
    Meeting.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Meeting.hasMany(m.Decision, { foreignKey: 'meetingId', as: 'decisions' });
  };
  Decision.associate = (m) => {
    Decision.belongsTo(m.Meeting, { foreignKey: 'meetingId', as: 'meeting', onDelete: 'CASCADE' });
    Decision.belongsTo(m.User, { foreignKey: 'responsibleId', as: 'responsible' });
  };

  return { Meeting, Decision };
};
