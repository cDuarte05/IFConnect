# Pagamentos por instalação

O portal funciona com SQLite e apoios simbólicos ao ser clonado. Para receber pagamentos em BRL, a instalação pode usar uma conta do Mercado Pago e o checkout hospedado. O navegador recebe o endereço do checkout e a API mantém as credenciais no servidor.

## Configurar Mercado Pago

1. Configure uma aplicação no painel do Mercado Pago. Comece com as credenciais e usuários de teste indicados pelo provedor para Checkout Pro. Identifique o ID da conta vendedora.
2. Publique frontend e API na mesma origem HTTPS, com `/api` acessível externamente. Em Webhooks, habilite eventos de **Pagamentos** para `https://SEU-DOMINIO/api/doacoes/webhook/mercadopago` e copie a assinatura secreta do ambiente correspondente.
3. Nas variáveis do backend defina `PAYMENT_PROVIDER=mercadopago`, `MP_ENV=sandbox`, `PAYMENT_PUBLIC_URL` com a origem do portal, `MP_COLLECTOR_ID` com o ID do vendedor, `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET`. Provisione os dois segredos pelo gerenciador da hospedagem.
4. Execute `npm run db:init` no backend para criar a tabela privada `payments`. No Supabase, mantenha a Data API desativada e aplique [o SQL de RLS](banco/rls.sql) após criar a tabela. O histórico de apoios simbólicos fica preservado. Para campanhas de arrecadação real, crie campanhas próprias com saldo inicial zero.
5. Faça um apoio de teste e confira o status ao retornar, o anonimato e o saldo. Reenvie a notificação pelo painel e faça um estorno de teste. Para ativar cobranças reais use `MP_ENV=live`, a conta, credenciais e assinatura do ambiente de produção. Informe aos apoiadores quem recebe os valores e como solicitar atendimento.

A API verifica a assinatura e consulta o pagamento diretamente no provedor. Confere conta, ambiente, moeda, valor e referência. Notificações repetidas representam o mesmo crédito. Um estorno parcial reduz o apoio pelo valor estornado, e um estorno integral remove o apoio da vitrine. A contestação ou devolução é iniciada pelo painel do provedor. Um segundo pagamento efetivo para o mesmo pedido exige conciliação pelo operador.

## Implementar outro provedor

O contrato está em `backend/src/services/pagamentos`. Registre o adaptador no mapa `providers` e use o nome como `PAYMENT_PROVIDER`. Cada adaptador implementa três operações:

| Operação | Responsabilidade |
| --- | --- |
| `checkout(payment, title)` | Criar ou recuperar o checkout usando o ID local como referência estável e devolver a URL HTTPS do provedor. |
| `notificationId(req)` | Autenticar a notificação e devolver o ID externo ou `null`. |
| `lookup(id)` | Consultar a conta credenciada, validar vendedor, ambiente e moeda e devolver `id`, `reference`, `cents`, `credited`, `status` e `updated`. Valores são inteiros em centavos e `updated` é um Date. |

Opcionalmente exponha `sandbox()` para identificar a simulação na tela de apoio.

O controlador cuida do saldo, do histórico, da privacidade e da página de retorno. O callback usa `/api/doacoes/webhook/NOME`. Registre testes de duplicidade, confirmação e estorno para o novo adaptador.
