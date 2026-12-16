const { createHmac, timingSafeEqual } = require('node:crypto');

function config() {
  const { MP_ACCESS_TOKEN: token, MP_WEBHOOK_SECRET: secret, MP_COLLECTOR_ID: collector,
    PAYMENT_PUBLIC_URL: base, MP_ENV: mode } = process.env;
  if (!token || !secret || !/^\d+$/.test(collector || '') || !['sandbox', 'live'].includes(mode) ||
      !base || new URL(base).protocol !== 'https:') throw new Error('Configuração do Mercado Pago incompleta.');
  return { token, secret, collector, base: new URL(base).origin, live: mode === 'live' };
}

async function api(path, options = {}) {
  const response = await fetch('https://api.mercadopago.com' + path, {
    ...options, signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + config().token, 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) throw Object.assign(new Error('Mercado Pago indisponível. Tente novamente.'), { status: 502 });
  return response.json();
}

async function checkout(payment, title) {
  const { base, live } = config();
  const retorno = base + '/vitrine/' + payment.campaignId + '?apoio=' + payment.id;
  const preference = await api('/checkout/preferences', {
    method: 'POST', headers: { 'X-Idempotency-Key': payment.id },
    body: JSON.stringify({
      external_reference: payment.id,
      items: [{ id: payment.campaignId, title, quantity: 1, unit_price: Number(payment.cents) / 100, currency_id: 'BRL' }],
      notification_url: base + '/api/doacoes/webhook/mercadopago?source_news=webhooks',
      back_urls: { success: retorno, pending: retorno, failure: retorno },
      auto_return: 'approved',
    }),
  });
  const url = new URL(live ? preference.init_point : preference.sandbox_init_point);
  if (url.protocol !== 'https:' || !['www.mercadopago.com.br', 'sandbox.mercadopago.com.br'].includes(url.hostname)) {
    throw new Error('Endereço de checkout inesperado.');
  }
  return url.href;
}

function notificationId(req) {
  const id = req.query['data.id'];
  const requestId = req.get('x-request-id');
  const signature = Object.fromEntries((req.get('x-signature') || '').split(',').map(part => part.trim().split('=')));
  if (!/^\d+$/.test(id || '') || !requestId || !/^\d+$/.test(signature.ts || '') || !/^[a-f\d]{64}$/i.test(signature.v1 || '')) return null;
  const manifest = 'id:' + id + ';request-id:' + requestId + ';ts:' + signature.ts + ';';
  const expected = createHmac('sha256', config().secret).update(manifest).digest();
  return timingSafeEqual(expected, Buffer.from(signature.v1, 'hex')) ? String(id) : null;
}

async function lookup(id) {
  const p = await api('/v1/payments/' + encodeURIComponent(id));
  const { collector, live } = config();
  if (String(p.id) !== id || String(p.collector_id) !== collector || p.currency_id !== 'BRL' || p.live_mode !== live) {
    throw new Error('Dados de pagamento incompatíveis com a conta configurada.');
  }
  const cents = Math.round(p.transaction_amount * 100);
  const refunded = Math.round((p.transaction_amount_refunded ?? 0) * 100);
  if (!Number.isSafeInteger(refunded) || refunded < 0 || refunded > cents) throw new Error('Estorno inválido.');
  return { id, reference: p.external_reference, cents, credited: p.status === 'approved' ? cents - refunded : 0,
    status: p.status, updated: new Date(p.date_last_updated) };
}

module.exports = { checkout, notificationId, lookup, sandbox: () => config().live === false };
