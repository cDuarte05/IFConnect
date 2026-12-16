import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import api from '../api/client';
import FundingBar from '../components/FundingBar';
import { useAuth } from '../context/AuthContext';
import { TEMA_ROTULOS } from '../constants';
import CommentsSection from '../components/CommentsSection';

export default function CampaignDetail() {
  const { id } = useParams();
  const [campanha, setCampanha] = useState(null);
  const [anonimo, setAnonimo] = useState(false);
  const [valor, setValor] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [status, setStatus] = useState('');
  const { usuario } = useAuth();

  const [params] = useSearchParams();
  const retorno = params.get('apoio');
  const [recibo, setRecibo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const tentativa = useRef({});
  const [erro, setErro] = useState('');

  function carregar() {
    api.get(`/campanhas/${id}`).then((r) => setCampanha(r.data)).catch(() => setErro('Projeto não encontrado.'));
  }

  useEffect(() => { carregar(); }, [id]);

  useEffect(() => {
    if (!retorno || !usuario) return;
    let ativo = true;
    let timer;
    async function consultar() {
      try {
        const { data } = await api.get('/doacoes/status/' + encodeURIComponent(retorno));
        if (!ativo) return;
        if (data.credited > 0) {
          setRecibo('Pagamento confirmado. Apoio registrado de ' + (data.credited / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + '.');
          carregar();
        } else if (['refunded', 'charged_back', 'cancelled', 'rejected'].includes(data.status)) {
          setRecibo('Este pagamento foi encerrado sem crédito para o projeto.');
        } else {
          setRecibo('Aguardando a confirmação do pagamento.');
          timer = setTimeout(consultar, 10000);
        }
      } catch {
        if (ativo) setRecibo('Não foi possível consultar o pagamento. Atualize a página para tentar novamente.');
      }
    }
    consultar();
    return () => { ativo = false; clearTimeout(timer); };
  }, [retorno, usuario, id]);

  async function apoiar(e) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setStatus('');
    try {
      const dados = { valor: Number(valor), mensagemApoio: mensagem, anonimo, modo: campanha.pagamento };
      const chave = JSON.stringify([id, dados]);
      if (campanha.pagamento !== 'simbolico' && tentativa.current.chave !== chave) {
        tentativa.current = { chave, requestId: crypto.randomUUID() };
      }
      const { data } = await api.post(`/doacoes/${id}`, { ...dados, requestId: tentativa.current.requestId });
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }
      setValor('');
      setMensagem('');
      setStatus('sucesso');
      carregar();
    } catch (err) {
      setStatus(err.response?.data?.mensagem || 'Não foi possível iniciar o apoio.');
    } finally {
      setEnviando(false);
    }
  }

  if (erro) return <div className="container" style={{ padding: '2.5rem 1.5rem' }}><p className="erro-msg">{erro}</p></div>;
  if (!campanha) return <div className="container" style={{ padding: '2.5rem 1.5rem' }}><p className="rotulo-mono">Carregando...</p></div>;

  const podeEditar = usuario && usuario.id === campanha.autorId && campanha.status === 'em_analise';

  return (
    <div className="container" style={{ padding: '2.5rem 1.5rem', maxWidth: 760 }}>
      <Link to="/vitrine" className="rotulo-mono">← voltar à vitrine</Link>
      {campanha.imagemCapaUrl && (
        <img
          src={campanha.imagemCapaUrl}
          alt={`Imagem de capa do projeto "${campanha.titulo}"`}
          style={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 'var(--raio)', margin: '1rem 0' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      )}
      {(campanha.categoria || campanha.tema || campanha.status === 'financiada') && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', margin: '1rem 0' }}>
          {campanha.categoria && <span className="selo selo-projeto">{campanha.categoria.nome}</span>}
          {campanha.tema && <span className={`selo selo-tema-${campanha.tema}`}>{TEMA_ROTULOS[campanha.tema] || campanha.tema}</span>}
          {campanha.status === 'financiada' && <span className="selo selo-financiada">Meta atingida</span>}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
        <h1>{campanha.titulo}</h1>
        {podeEditar && <Link to={`/vitrine/${id}/editar`} className="botao botao-secundario" style={{ flexShrink: 0 }}>Editar</Link>}
      </div>
      <p className="rotulo-mono">{campanha.autor?.nome} {campanha.autor?.instituicao ? `· ${campanha.autor.instituicao}` : ''}</p>
      <FundingBar arrecadado={campanha.valorArrecadado} meta={campanha.metaFinanceira} />
      <p style={{ fontSize: '1.05rem', lineHeight: 1.7, marginTop: '1.5rem' }}>{campanha.descricao}</p>
      {campanha.palavrasChave && (
        <p className="rotulo-mono" style={{ marginTop: '0.75rem' }}>Palavras-chave: {campanha.palavrasChave}</p>
      )}
      {campanha.prazoFinal && (
        <p className="rotulo-mono" style={{ marginTop: '0.5rem' }}>
          Prazo final: {new Date(campanha.prazoFinal).toLocaleDateString('pt-BR')}
        </p>
      )}

      <div className="cartao" style={{ padding: '1.5rem', marginTop: '2rem' }}>
        <h3>Apoiar este projeto</h3>
        {retorno && <p role="status">{usuario ? recibo : 'Entre para consultar o pagamento.'}</p>}
        {!usuario ? (
          <p>Você precisa <Link to="/entrar">entrar</Link> para apoiar um projeto.</p>
        ) : campanha.status !== 'ativa' ? (
          <p>
            {campanha.status === 'financiada'
              ? 'Meta atingida — obrigado a todos que apoiaram este projeto!'
              : 'Este projeto não está aceitando apoios no momento.'}
          </p>
        ) : (
          <form onSubmit={apoiar}>
            <p>{campanha.pagamento === 'simbolico' ? 'O apoio é simbólico. Nenhum valor será cobrado.'
              : campanha.checkoutTeste ? 'Checkout de teste. Use uma conta de teste para simular o pagamento.'
              : 'Você concluirá o pagamento no checkout seguro. O apoio aparece após a confirmação.'}</p>
            <label><input type="checkbox" checked={anonimo} onChange={(e) => setAnonimo(e.target.checked)} /> Ocultar meu nome na lista pública</label>
            <label htmlFor="valor">Valor (R$)</label>
            <input id="valor" type="number" min="1" step="0.01" required value={valor} onChange={(e) => setValor(e.target.value)} />
            <label htmlFor="mensagem">Mensagem de apoio (opcional)</label>
            <input id="mensagem" maxLength={280} value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
            {status === 'sucesso' && <p className="sucesso-msg">Apoio registrado — obrigado!</p>}
            {status && status !== 'sucesso' && <p className="erro-msg">{status}</p>}
            <button type="submit" disabled={enviando} className="botao-primario" style={{ marginTop: '1rem' }}>{enviando ? 'Aguarde…' : campanha.pagamento === 'simbolico' ? 'Registrar apoio simbólico' : 'Continuar para pagamento'}</button>
          </form>
        )}
      </div>

      {campanha.doacoes?.length > 0 && (
        <div style={{ marginTop: '2rem' }}>
          <h3>Quem já apoiou</h3>
          {campanha.doacoes.map((d) => (
            <div key={d.id} style={{ borderBottom: '1px solid var(--cor-borda)', padding: '0.6rem 0' }}>
              <strong>{d.anonimo ? 'Apoiador anônimo' : d.apoiador?.nome}</strong> — R$ {Number(d.valor).toFixed(2)}
              {d.mensagemApoio && <p style={{ margin: '0.2rem 0 0', color: 'var(--cor-tinta-suave)' }}>“{d.mensagemApoio}”</p>}
            </div>
          ))}
        </div>
      )}

      <CommentsSection tipo="campanha" itemId={id} autorPostId={campanha.autorId} />
    </div>
  );
}
