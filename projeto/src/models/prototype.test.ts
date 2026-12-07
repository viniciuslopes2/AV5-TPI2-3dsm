import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Papel } from './Papel';
import { Profissional } from './Profissional';
import { Equipe } from './Equipe';
import { MembroEquipe } from './MembroEquipe';
import { ProjetoDocumentario } from './ProjetoDocumentario';
import { ProjetoAnimacao } from './ProjetoAnimacao';
import { ProjetoPublicitario } from './ProjetoPublicitario';
import { ServicoAtomico } from '../composite/ServicoAtomico';
import { PacoteServico } from '../composite/PacoteServico';

const prazo = new Date('2026-06-01');

test('clonar devolve uma copia profunda do documentario', () => {
  const original = new ProjetoDocumentario('doc-1', 40, 5000, prazo, 'rios urbanos', ['Maria', 'Joao']);

  const clone = original.clonar();
  clone.entrevistados.push('Pedro');
  clone.papeis.push(Papel.EFEITOS_VISUAIS);

  assert.ok(clone instanceof ProjetoDocumentario);
  assert.notEqual(clone, original);
  assert.equal(clone.tema, 'rios urbanos');
  assert.notEqual(clone.prazo, original.prazo);
  assert.equal(clone.prazo.getTime(), original.prazo.getTime());
  assert.deepEqual(original.entrevistados, ['Maria', 'Joao']);
  assert.ok(!original.papeis.includes(Papel.EFEITOS_VISUAIS));
});

test('clonar tambem copia a arvore de servicos do projeto', () => {
  const pacote = new PacoteServico('documentario');
  pacote.adicionar(new ServicoAtomico('direcao', Papel.DIRETOR, 3000, 20));
  const original = new ProjetoDocumentario('doc-1', 40, 5000, prazo, 'rios urbanos', [], pacote);

  const clone = original.clonar();
  (clone.servicoPrincipal as PacoteServico).adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));

  assert.notEqual(clone.servicoPrincipal, original.servicoPrincipal);
  assert.equal(clone.calcularCustoTotal(), 5000);
  assert.equal(original.calcularCustoTotal(), 3000);
  assert.deepEqual(original.papeis, [Papel.DIRETOR]);
});

test('cada subclasse clona mantendo o proprio tipo e atributos', () => {
  const animacao = new ProjetoAnimacao('ani-1', 10, 15000, prazo, '3D', ['Blender']);
  const publicitario = new ProjetoPublicitario('pub-1', 1, 8000, prazo, 'Loja X', ['tv']);

  const cloneAnimacao = animacao.clonar();
  const clonePublicitario = publicitario.clonar();
  cloneAnimacao.softwares.push('Maya');
  clonePublicitario.canais.push('radio');

  assert.ok(cloneAnimacao instanceof ProjetoAnimacao);
  assert.ok(clonePublicitario instanceof ProjetoPublicitario);
  assert.equal(cloneAnimacao.tecnica, '3D');
  assert.equal(clonePublicitario.cliente, 'Loja X');
  assert.deepEqual(animacao.softwares, ['Blender']);
  assert.deepEqual(publicitario.canais, ['tv']);
});

test('clonar tambem copia a equipe do projeto', () => {
  const ana = new Profissional('ana', 'Ana', [], { inicio: prazo, fim: prazo }, 1000);
  const bruno = new Profissional('bruno', 'Bruno', [], { inicio: prazo, fim: prazo }, 1000);
  const original = new ProjetoDocumentario('doc-1', 40, 5000, prazo, 'rios urbanos', []);
  const equipe = new Equipe('equipe-doc-1', prazo, 'formada');
  equipe.adicionarMembro(new MembroEquipe(Papel.DIRETOR, ana));
  original.definirEquipe(equipe);

  const clone = original.clonar();
  clone.substituirMembro(Papel.DIRETOR, bruno);

  assert.notEqual(clone.equipe, original.equipe);
  assert.equal(clone.equipe?.membros[0]?.profissional.id, 'bruno');
  assert.equal(original.equipe?.membros[0]?.profissional.id, 'ana');
});

test('clone pode receber ajustes finos sem alterar o original', () => {
  const modelo = new ProjetoDocumentario('modelo', 60, 0, prazo, 'tema livre', []);

  const projeto = modelo.clonar();
  projeto.ajustar({ id: 'doc-2', orcamento: 7000, tema: 'cultura caipira' });

  assert.equal(projeto.id, 'doc-2');
  assert.equal(projeto.orcamento, 7000);
  assert.equal(projeto.tema, 'cultura caipira');
  assert.equal(projeto.duracao, 60);
  assert.equal(modelo.id, 'modelo');
  assert.equal(modelo.tema, 'tema livre');
});
