const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// O checkout permanece privado. Donation representa apenas o apoio exibido na vitrine.
module.exports = sequelize.define('Payment', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  requestId: { type: DataTypes.UUID, allowNull: false },
  provider: { type: DataTypes.STRING, allowNull: false },
  campaignId: { type: DataTypes.UUID, allowNull: false, references: { model: 'campaigns', key: 'id' } },
  apoiadorId: { type: DataTypes.UUID, allowNull: false, references: { model: 'users', key: 'id' } },
  cents: { type: DataTypes.BIGINT, allowNull: false },
  credited: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
  anonimo: { type: DataTypes.BOOLEAN, defaultValue: false },
  mensagemApoio: DataTypes.STRING(280),
  checkoutUrl: DataTypes.TEXT,
  externalId: DataTypes.STRING,
  updatedByProvider: DataTypes.DATE,
  status: { type: DataTypes.STRING, defaultValue: 'pending' },
}, {
  tableName: 'payments',
  indexes: [{ unique: true, fields: ['apoiadorId', 'requestId'] }, { unique: true, fields: ['provider', 'externalId'] }],
});
