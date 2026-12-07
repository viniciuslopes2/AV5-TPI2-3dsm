import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Papel } from '../models/Papel';
import { Projeto } from '../models/Projeto';
import { ProjetoDocumentario } from '../models/ProjetoDocumentario';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';
import { OrquestradorPadrao } from '../template/OrquestradorPadrao';
import { FabricaDocumentario } from '../factory/FabricaDocumentario';
import { RegrasOrcamento } from '../strategy/RegrasOrcamento';
import { ServicoAtomico } from './ServicoAtomico';
import { PacoteServico } from './PacoteServico';

const prazo = new Date('2026-06-01');
const disponibilidade = { inicio: new Date('2026-01-01'), fim: new Date('2026-12-31') };

test('um servico atomico sozinho informa o proprio custo e prazo', () => {
  const edicao = new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10);

  assert.equal(edicao.calcularCusto(), 2000);
  assert.equal(edicao.obterPrazo(), 10);
  assert.deepEqual(edicao.listarSubservicos(), []);
  assert.equal(edicao.validar(), true);
});

test('um pacote de um nivel soma custos e prazos dos servicos', () => {
  const posProducao = new PacoteServico('pos-producao');
  posProducao.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
  posProducao.adicionar(new ServicoAtomico('mixagem', Papel.SONOPLASTA, 1200, 5));

  assert.equal(posProducao.calcularCusto(), 3200);
  assert.equal(posProducao.obterPrazo(), 15);
  assert.equal(posProducao.listarSubservicos().length, 2);
});

test('pacotes dentro de pacotes sao calculados de forma recursiva', () => {
  const audio = new PacoteServico('audio');
  audio.adicionar(new ServicoAtomico('captacao', Papel.SONOPLASTA, 800, 3));
  audio.adicionar(new ServicoAtomico('mixagem', Papel.SONOPLASTA, 1200, 5));

  const posProducao = new PacoteServico('pos-producao');
  posProducao.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
  posProducao.adicionar(audio);

  const completo = new PacoteServico('completo');
  completo.adicionar(new ServicoAtomico('direcao', Papel.DIRETOR, 4000, 30));
  completo.adicionar(posProducao);

  assert.equal(audio.calcularCusto(), 2000);
  assert.equal(posProducao.calcularCusto(), 4000);
  assert.equal(completo.calcularCusto(), 8000);
  assert.equal(completo.obterPrazo(), 48);
  assert.equal(completo.validar(), true);
});

test('remover um servico do pacote atualiza o custo', () => {
  const coloracao = new ServicoAtomico('coloracao', Papel.EDITOR, 1500, 4);
  const pacote = new PacoteServico('customizado');
  pacote.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
  pacote.adicionar(coloracao);

  pacote.remover(coloracao);

  assert.equal(pacote.calcularCusto(), 2000);
});

test('a validacao encontra o erro mesmo no nivel mais fundo', () => {
  const semPrazo = new ServicoAtomico('efeitos', Papel.EFEITOS_VISUAIS, 3000, 0);
  const papelInvalido = new ServicoAtomico('maquiagem', 'MAQUIADOR' as Papel, 500, 2);

  const interno = new PacoteServico('interno');
  interno.adicionar(semPrazo);
  const externo = new PacoteServico('externo');
  externo.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
  externo.adicionar(interno);

  assert.equal(externo.validar(), false);
  assert.equal(papelInvalido.validar(), false);
  assert.equal(new PacoteServico('vazio').validar(), false);
});

test('o projeto delega custo, validacao e papeis para o servico principal', () => {
  const pacote = new PacoteServico('curta');
  pacote.adicionar(new ServicoAtomico('direcao', Papel.DIRETOR, 4000, 30));
  pacote.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
  pacote.adicionar(new ServicoAtomico('coloracao', Papel.EDITOR, 1500, 4));
  const projeto = new Projeto('curta-1', 'ficcao', 15, 20000, prazo, pacote);

  assert.equal(projeto.calcularCustoTotal(), 7500);
  assert.equal(projeto.validarEstrutura(), true);
  assert.deepEqual(projeto.papeis, [Papel.DIRETOR, Papel.EDITOR]);
});

test('o servico principal pode ser um unico servico atomico', () => {
  const projeto = new Projeto('clipe-1', 'clipe', 4, 3000, prazo, new ServicoAtomico('edicao', Papel.EDITOR, 2500, 7));

  assert.equal(projeto.calcularCustoTotal(), 2500);
  assert.deepEqual(projeto.papeis, [Papel.EDITOR]);
});

test('clonar um pacote copia todos os niveis da arvore', () => {
  const audio = new PacoteServico('audio');
  audio.adicionar(new ServicoAtomico('mixagem', Papel.SONOPLASTA, 1200, 5));
  const original = new PacoteServico('pos-producao');
  original.adicionar(audio);

  const copia = original.clonar();
  (copia.listarSubservicos()[0] as PacoteServico).adicionar(new ServicoAtomico('captacao', Papel.SONOPLASTA, 800, 3));

  assert.equal(copia.calcularCusto(), 2000);
  assert.equal(original.calcularCusto(), 1200);
});

test('o orquestrador recusa um projeto com a estrutura de servicos invalida', () => {
  const ana = new Profissional('ana', 'Ana', [new Competencia('fotografia', 5)], disponibilidade, 3000);
  const orquestrador = new OrquestradorPadrao(new FabricaDocumentario(), [ana]);
  const valido = new Projeto('p1', 'documentario', 30, 5000, prazo, new ServicoAtomico('direcao', Papel.DIRETOR, 3000, 20));
  const invalido = new Projeto('p2', 'documentario', 30, 5000, prazo, new PacoteServico('vazio'));

  assert.equal(orquestrador.orquestrar(valido, new RegrasOrcamento()).membros.length, 1);
  assert.throws(() => orquestrador.orquestrar(invalido, new RegrasOrcamento()), /restricoes/);
});

test('os tipos de projeto ja nascem com um pacote padrao de servicos', () => {
  const documentario = new ProjetoDocumentario('doc-1', 40, 5000, prazo, 'rios urbanos', []);

  assert.equal(documentario.servicoPrincipal.listarSubservicos().length, 5);
  assert.equal(documentario.calcularCustoTotal(), 5000);
  assert.equal(documentario.validarEstrutura(), true);
});
