// Executar somente contra o banco descartável da integração contínua.
const assert = require('node:assert/strict');
const request = require('supertest');
const { randomUUID, randomBytes } = require('node:crypto');
process.env.JWT_SECRET = randomBytes(32).toString('hex');
const app = require('../../src/app');
const { Campaign, Donation, sequelize } = require('../../src/models');
const { criarProfessor } = require('../helpers');

async function verificar() {
  assert.equal(sequelize.getDatabaseName(), 'ifconnect_ci');
  assert.equal(sequelize.getDialect(), 'postgres');
  await sequelize.sync();
  const { token, usuario } = await criarProfessor({ email: randomUUID() + '@example.org' });
  const campanha = await Campaign.create({ titulo: 'Teste simultâneo', descricao: 'CI', status: 'ativa', metaFinanceira: 100, autorId: usuario.id });
  const respostas = await Promise.all([40, 60].map(valor =>
    request(app).post('/api/doacoes/' + campanha.id).set('Authorization', 'Bearer ' + token).send({ valor })
  ));
  assert.deepEqual(respostas.map(r => r.status), [201, 201]);
  await campanha.reload();
  assert.equal(Number(campanha.valorArrecadado), 100);
  assert.equal(campanha.status, 'financiada');
  assert.equal(await Donation.count({where: {campaignId: campanha.id}}), 2);
}
verificar().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => sequelize.close());
