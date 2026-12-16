const router = require('express').Router();
const { body } = require('express-validator');
const controller = require('../controllers/donationController');
const { autenticar } = require('../middleware/auth');
const validar = require('../middleware/validate');
const { MENSAGEM_APOIO_MAX } = require('../config/limites');

const payment = require('../controllers/paymentController');
router.post('/webhook/:provider', payment.webhook);
router.get('/status/:id', autenticar, payment.status);

router.post(
  '/:campaignId',
  autenticar,
  [
    body('valor').matches(/^\d{1,8}(?:\.\d{1,2})?$/).isFloat({ gt: 0 }).withMessage('Valor de apoio deve ser maior que zero'),
    body('anonimo').optional().isBoolean().withMessage('Anonimato inválido').toBoolean(),
    body('mensagemApoio').optional().trim().isLength({ max: MENSAGEM_APOIO_MAX }).withMessage(`Mensagem deve ter no máximo ${MENSAGEM_APOIO_MAX} caracteres`)
  ],
  validar,
  controller.apoiar
);

module.exports = router;
