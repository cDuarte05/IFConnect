const { Donation, Campaign, sequelize } = require('../models');
const asyncHandler = require('../utils/asyncHandler');

const pagamentos = require('../services/pagamentos');
const checkout = require('./paymentController');
exports.apoiar = asyncHandler(async (req, res) => {
  if (req.body.modo && req.body.modo !== pagamentos.active()) {
    return res.status(409).json({ mensagem: 'A configuração de apoio mudou. Atualize a página.' });
  }
  if (pagamentos.active() !== 'simbolico') return checkout.start(req, res);
  const { valor, mensagemApoio, anonimo } = req.body;
  const options = sequelize.getDialect() === 'sqlite' ? { type: 'IMMEDIATE' } : {};
  const resultado = await sequelize.transaction(options, async (t) => {
    const campanha = await Campaign.findByPk(req.params.campaignId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!campanha) return { status: 404, mensagem: 'Campanha não encontrada' };
    if (campanha.status !== 'ativa') {
      return { status: 400, mensagem: 'Este projeto não está aceitando apoios no momento' };
    }
    const doacao = await Donation.create(
      { valor, mensagemApoio, anonimo: !!anonimo, campaignId: campanha.id, apoiadorId: req.usuario.id },
      { transaction: t }
    );
    campanha.valorArrecadado = Number(campanha.valorArrecadado) + Number(valor);
    if (campanha.valorArrecadado >= Number(campanha.metaFinanceira)) {
      campanha.status = 'financiada';
    }
    await campanha.save({ transaction: t });
    return doacao;
  });

  if (resultado.mensagem) return res.status(resultado.status).json({ erro: true, mensagem: resultado.mensagem });
  res.status(201).json(resultado);
});
