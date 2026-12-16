const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function FundingBar({ arrecadado, meta }) {
  const percentual = Number(meta) > 0 ? Math.round((Number(arrecadado) / Number(meta)) * 100) : 0;
  const largura = Math.max(0, Math.min(100, percentual));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
        <strong style={{ fontSize: '1.2rem' }}>{moeda.format(arrecadado)}</strong>
        <span>de {moeda.format(meta)}</span>
        <span className="rotulo-mono" style={{ marginLeft: 'auto' }}>{percentual}%</span>
      </div>
      <div role="progressbar" aria-label="Progresso da meta de apoio" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={largura} aria-valuetext={moeda.format(arrecadado) + ' de ' + moeda.format(meta)}
        style={{ height: 8, borderRadius: 4, background: 'var(--cor-papel-alt)', overflow: 'hidden', border: '1px solid var(--cor-borda)' }}>
        <div style={{ width: `${largura}%`, height: '100%', background: 'var(--cor-teal)' }} />
      </div>
    </div>
  );
}
