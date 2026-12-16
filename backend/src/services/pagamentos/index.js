const providers = new Map([['mercadopago', require('./mercadopago')]]);

function active() {
  const name = process.env.PAYMENT_PROVIDER || 'simbolico';
  if (name !== 'simbolico' && !providers.has(name)) throw new Error('Provedor de pagamento desconhecido.');
  return name;
}

module.exports = { active, providers };
