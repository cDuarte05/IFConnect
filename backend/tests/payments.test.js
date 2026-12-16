const request = require('supertest');
const { createHmac, randomUUID } = require('node:crypto');
require('./setup');
const app = require('../src/app');
const { Campaign, Donation } = require('../src/models');
const { criarProfessor } = require('./helpers');

test('checkout, autenticação do webhook, saldo idempotente e estornos', async () => {
  Object.assign(process.env, {
    PAYMENT_PROVIDER: 'mercadopago', MP_ENV: 'sandbox', MP_ACCESS_TOKEN: 'teste',
    MP_WEBHOOK_SECRET: 'chave-local-de-teste', MP_COLLECTOR_ID: '42', PAYMENT_PUBLIC_URL: 'https://portal.example.org',
  });
  const { usuario, token } = await criarProfessor({});
  const campanha = await Campaign.create({ titulo: 'Projeto de Física', descricao: 'Estudo', metaFinanceira: 20, autorId: usuario.id, status: 'ativa' });
  const fetchSpy = jest.spyOn(global, 'fetch');
  const checkoutUrl = 'https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=teste';
  const dados = { valor: 20, anonimo: true, requestId: randomUUID() };
  const iniciar = () => request(app).post('/api/doacoes/' + campanha.id).set('Authorization', 'Bearer ' + token).send(dados);
  fetchSpy.mockResolvedValueOnce({ ok: true, json: async () => ({ sandbox_init_point: checkoutUrl }) });
  const { body } = await iniciar().expect(201);
  expect(body.checkoutUrl).toBe(checkoutUrl);
  expect(JSON.parse(fetchSpy.mock.calls[0][1].body).external_reference).toBe(body.id);
  expect((await iniciar().expect(201)).body.id).toBe(body.id);
  expect(fetchSpy).toHaveBeenCalledTimes(1);
  expect(await Donation.count()).toBe(0);

  const webhook = () => request(app).post('/api/doacoes/webhook/mercadopago?data.id=123');
  await webhook().expect(401);
  const assinatura = createHmac('sha256', process.env.MP_WEBHOOK_SECRET).update('id:123;request-id:r;ts:100;').digest('hex');
  let instante = Date.now();
  async function notificar(status, estorno, extras = {}, esperado = 200) {
    const payment = { id: 123, external_reference: body.id, transaction_amount: 20, transaction_amount_refunded: estorno,
      collector_id: 42, currency_id: 'BRL', live_mode: false, status, date_last_updated: new Date(++instante).toISOString(), ...extras };
    fetchSpy.mockResolvedValueOnce({ ok: true, json: async () => payment });
    await webhook().set('x-request-id', 'r').set('x-signature', 'ts=100,v1=' + assinatura).expect(esperado);
  }
  await notificar('approved', 0, { transaction_amount: 19 }, 500);
  expect(await Donation.count()).toBe(0);
  await notificar('approved', 0);
  await notificar('approved', 0);
  expect(await Donation.count()).toBe(1);
  expect(Number((await campanha.reload()).valorArrecadado)).toBe(20);
  expect(campanha.status).toBe('financiada');
  const statusUrl = '/api/doacoes/status/' + body.id;
  await request(app).get(statusUrl).expect(401);
  const outro = await criarProfessor({});
  await request(app).get(statusUrl).set('Authorization', 'Bearer ' + outro.token).expect(404);
  await request(app).get(statusUrl).set('Authorization', 'Bearer ' + token).expect(200, { status: 'approved', credited: 2000 });
  await notificar('approved', 5);
  expect(Number((await campanha.reload()).valorArrecadado)).toBe(15);
  expect(campanha.status).toBe('ativa');
  await notificar('refunded', 20);
  await notificar('approved', 0, { date_last_updated: new Date(instante - 1000).toISOString() });
  expect(await Donation.count()).toBe(0);
  expect(Number((await campanha.reload()).valorArrecadado)).toBe(0);
  fetchSpy.mockRestore();
});
