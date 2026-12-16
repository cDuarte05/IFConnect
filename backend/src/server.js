const app = require('./app');
const { sequelize, ambiente } = require('./models');
const { iniciarReconciliacao } = require('./services/agente/ingest/reconciliador');

const PORT = process.env.API_PORT || process.env.PORT || 4000;

async function iniciar() {
  try {
    if (process.env.NODE_ENV === 'production') {
      const segredo = process.env.JWT_SECRET || '';
      if (segredo.length < 32 || segredo === 'troque-por-um-segredo-forte-em-producao') {
        throw new Error('Configure JWT_SECRET com uma chave privada de pelo menos 32 caracteres.');
      }
    }
    await sequelize.authenticate();
    await sequelize.sync(); // cria tabelas ausentes, não altera existentes
    console.log(`Banco: ${ambiente.dialect} @ ${ambiente.hostMascarado}`);
    app.listen(PORT, () => {
      console.log(`API do IFConnect rodando na porta ${PORT}`);
      iniciarReconciliacao();
    });
  } catch (err) {
    console.error(`Falha ao iniciar a API (${ambiente?.dialect} @ ${ambiente?.hostMascarado}): ${err.message}`);
    process.exit(1);
  }
}

iniciar();
