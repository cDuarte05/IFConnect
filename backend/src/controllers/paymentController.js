const { Payment, Campaign, Donation, sequelize } = require('../models');
const { active, providers } = require('../services/pagamentos');
const asyncHandler = require('../utils/asyncHandler');

function transaction(work) {
  return sequelize.transaction(sequelize.getDialect() === 'sqlite' ? { type: 'IMMEDIATE' } : {}, work);
}

exports.start = async function start(req, res) {
  const provider = active();
  const { valor, anonimo = false, mensagemApoio = '', requestId } = req.body;
  if (typeof requestId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId)) {
    return res.status(400).json({ mensagem: 'Identificador de checkout inválido.' });
  }
  const campaign = await Campaign.findByPk(req.params.campaignId);
  if (!campaign || campaign.status !== 'ativa') return res.status(409).json({ mensagem: 'Projeto indisponível para apoio.' });
  const cents = Math.round(Number(valor) * 100);
  const [payment] = await Payment.findOrCreate({
    where: { apoiadorId: req.usuario.id, requestId },
    defaults: { campaignId: campaign.id, cents, anonimo, mensagemApoio, provider },
  });
  if (payment.campaignId !== campaign.id || Number(payment.cents) !== cents || payment.provider !== provider ||
      payment.anonimo !== anonimo || payment.mensagemApoio !== mensagemApoio) {
    return res.status(409).json({ mensagem: 'Este identificador pertence a outro apoio.' });
  }
  const url = await transaction(async t => {
    await payment.reload({ transaction: t, lock: t.LOCK.UPDATE });
    if (!payment.checkoutUrl) {
      payment.checkoutUrl = await providers.get(provider).checkout(payment, campaign.titulo);
      await payment.save({ transaction: t });
    }
    return payment.checkoutUrl;
  });
  res.status(201).json({ checkoutUrl: url, id: payment.id });
};

exports.status = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ where: { id: req.params.id, apoiadorId: req.usuario.id } });
  if (!payment) return res.sendStatus(404);
  res.json({ status: payment.status, credited: Number(payment.credited) });
});

exports.webhook = asyncHandler(async (req, res) => {
  const provider = providers.get(req.params.provider);
  if (!provider) return res.sendStatus(404);
  const id = provider.notificationId(req);
  if (!id) return res.sendStatus(401);
  const event = await provider.lookup(id);
  if (!event.reference || !/^[0-9a-f-]{36}$/i.test(event.reference)) return res.sendStatus(200);
  await transaction(async t => {
    const options = { transaction: t, lock: t.LOCK.UPDATE };
    const payment = await Payment.findByPk(event.reference, options);
    if (!payment) return;
    if (payment.provider !== req.params.provider || event.cents !== Number(payment.cents) ||
        !Number.isSafeInteger(event.credited) || event.credited < 0 || event.credited > event.cents ||
        !Number.isFinite(event.updated.getTime())) throw new Error('Confirmação incompatível com o apoio.');
    if (payment.externalId && payment.externalId !== id) {
      if (event.credited > 0) throw new Error('Segundo pagamento para o mesmo apoio. Necessária conciliação.');
      return;
    }
    if (payment.updatedByProvider && payment.updatedByProvider > event.updated) return;
    const delta = event.credited - Number(payment.credited);
    if (delta) {
      const campaign = await Campaign.findByPk(payment.campaignId, options);
      const total = Math.round(Number(campaign.valorArrecadado) * 100) + delta;
      campaign.valorArrecadado = total / 100;
      if (['ativa', 'financiada'].includes(campaign.status)) {
        campaign.status = total >= Math.round(Number(campaign.metaFinanceira) * 100) ? 'financiada' : 'ativa';
      }
      await campaign.save({ transaction: t });
      if (!event.credited) await Donation.destroy({ where: { id: payment.id }, transaction: t });
      else await Donation.upsert({ id: payment.id, valor: event.credited / 100, anonimo: payment.anonimo,
        campaignId: campaign.id, apoiadorId: payment.apoiadorId, mensagemApoio: payment.mensagemApoio }, { transaction: t });
    }
    // Uma tentativa recusada permite que o mesmo checkout seja pago novamente.
    if (event.credited || ['charged_back', 'refunded'].includes(event.status)) payment.externalId = id;
    payment.updatedByProvider = event.updated;
    payment.status = event.status;
    payment.credited = event.credited;
    await payment.save({ transaction: t });
  });
  res.sendStatus(200);
});
