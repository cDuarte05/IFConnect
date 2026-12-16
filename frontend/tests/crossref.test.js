import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarReferencia } from '../src/api/crossref.js';

test('importa DOI como referência editável com ano e autoria', async () => {
  const referencia = await buscarReferencia('https://doi.org/10.1234/abc', async url => {
    assert.equal(url, 'https://api.crossref.org/works/10.1234%2Fabc');
    return { ok: true, json: async () => ({message: { title: ['Pesquisa'], author: [{name:'Equipe'}], issued: {'date-parts': [[2025]]} }}) };
  });
  assert.equal(referencia, 'Equipe. Pesquisa. 2025. https://doi.org/10.1234/abc');
});
test('rejeita entradas sem DOI', async () => {
  await assert.rejects(buscarReferencia('invalido'), /DOI válido/);
});
