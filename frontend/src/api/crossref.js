export async function buscarReferencia(entrada, consultar = fetch) {
  const doi = entrada.trim().replace(/^https?:\/\/doi\.org\//i, '');
  if (!/^10\.\d{4,9}\/\S+$/i.test(doi)) throw new Error('Informe um DOI válido.');
  const resposta = await consultar('https://api.crossref.org/works/' + encodeURIComponent(doi), {
    signal: AbortSignal.timeout(10000),
  });
  if (!resposta.ok) throw new Error('Não foi possível localizar a referência no Crossref.');
  const { message } = await resposta.json();
  if (!message?.title?.[0]) throw new Error('A referência não possui título.');
  const autores = (message.author || []).map(a => a.name || [a.given, a.family].filter(Boolean).join(' ')).filter(Boolean);
  return [autores.join(', '), message.title[0], message.issued?.['date-parts']?.[0]?.[0], 'https://doi.org/' + doi].filter(Boolean).join('. ');
}
