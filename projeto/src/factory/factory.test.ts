import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Papel } from '../models/Papel';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';
import { Projeto } from '../models/Projeto';
import { ProjetoDocumentario } from '../models/ProjetoDocumentario';
import { ProjetoAnimacao } from '../models/ProjetoAnimacao';
import { ProjetoPublicitario } from '../models/ProjetoPublicitario';
import { ValidadorDocumentario } from '../visitor/ValidadorDocumentario';
import { ValidadorAnimacao } from '../visitor/ValidadorAnimacao';
import { ValidadorPublicitario } from '../visitor/ValidadorPublicitario';
import { RecomendadorDocumentario } from '../strategy/RecomendadorDocumentario';
import { RecomendadorAnimacao } from '../strategy/RecomendadorAnimacao';
import { RecomendadorPublicitario } from '../strategy/RecomendadorPublicitario';
import { NotificadorDocumentario } from '../observer/NotificadorDocumentario';
import { NotificadorAnimacao } from '../observer/NotificadorAnimacao';
import { NotificadorPublicitario } from '../observer/NotificadorPublicitario';
import { SistemaRecomendacao } from '../observer/SistemaRecomendacao';
import { rankingParaOsPapeisDoProjeto } from '../strategy/RecomendacaoStrategy';
import { ServicoAtomico } from '../composite/ServicoAtomico';
import { AdaptadorLocal } from '../adapter/AdaptadorLocal';
import { AdaptadorPagSeguro } from '../adapter/AdaptadorPagSeguro';
import { AdaptadorInterno } from '../adapter/AdaptadorInterno';
import type { FabricaProjeto } from './FabricaProjeto';
import { FabricaDocumentario } from './FabricaDocumentario';
import { FabricaAnimacao } from './FabricaAnimacao';
import { FabricaPublicitario } from './FabricaPublicitario';

const disponibilidade = { inicio: new Date('2026-01-01'), fim: new Date('2026-12-31') };
const fotografa = new Profissional('fotografa', 'Ana', [new Competencia('fotografia', 5)], disponibilidade, 3000);
const modelador = new Profissional('modelador', 'Diego', [new Competencia('modelagem 3d', 5)], disponibilidade, 2500);
const editora = new Profissional('editora', 'Carla', [new Competencia('edicao', 5)], disponibilidade, 1800);
const profissionais = [fotografa, modelador, editora];

function criarSistema(): SistemaRecomendacao {
  const sistema = new SistemaRecomendacao(
    new Map<string, FabricaProjeto>([
      ['documentario', new FabricaDocumentario()],
      ['animacao', new FabricaAnimacao()],
      ['publicitario', new FabricaPublicitario()],
    ]),
  );
  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));
  return sistema;
}

test('a fabrica de documentario cria apenas objetos de documentario', () => {
  const fabrica = new FabricaDocumentario();

  assert.ok(fabrica.criarProjeto({ id: 'p1' }) instanceof ProjetoDocumentario);
  assert.ok(fabrica.criarValidador() instanceof ValidadorDocumentario);
  assert.ok(fabrica.criarRecomendador() instanceof RecomendadorDocumentario);
  assert.ok(fabrica.criarNotificador() instanceof NotificadorDocumentario);
});

test('a fabrica de animacao cria apenas objetos de animacao', () => {
  const fabrica = new FabricaAnimacao();

  assert.ok(fabrica.criarProjeto({ id: 'p1' }) instanceof ProjetoAnimacao);
  assert.ok(fabrica.criarValidador() instanceof ValidadorAnimacao);
  assert.ok(fabrica.criarRecomendador() instanceof RecomendadorAnimacao);
  assert.ok(fabrica.criarNotificador() instanceof NotificadorAnimacao);
});

test('a fabrica de publicitario cria apenas objetos de publicitario', () => {
  const fabrica = new FabricaPublicitario();

  assert.ok(fabrica.criarProjeto({ id: 'p1' }) instanceof ProjetoPublicitario);
  assert.ok(fabrica.criarValidador() instanceof ValidadorPublicitario);
  assert.ok(fabrica.criarRecomendador() instanceof RecomendadorPublicitario);
  assert.ok(fabrica.criarNotificador() instanceof NotificadorPublicitario);
});

test('criarProjeto parte do prototipo e cada projeto criado e independente', () => {
  const fabrica = new FabricaDocumentario();

  const primeiro = fabrica.criarProjeto({ id: 'doc-1', entrevistados: ['Maria'] }) as ProjetoDocumentario;
  const segundo = fabrica.criarProjeto({ id: 'doc-2' }) as ProjetoDocumentario;
  primeiro.entrevistados.push('Joao');

  assert.equal(primeiro.id, 'doc-1');
  assert.equal(primeiro.fabrica, fabrica);
  assert.equal(segundo.id, 'doc-2');
  assert.equal(segundo.duracao, 60);
  assert.deepEqual(segundo.entrevistados, []);
});

test('alternar a fabrica muda recomendacao e notificacao conforme o tipo do projeto', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const sistema = criarSistema();
  const prazo = '2026-06-01';

  const documentario = sistema.solicitarRecomendacao({ id: 'doc', genero: 'documentario', duracao: 40, orcamento: 5000, prazo });
  const animacao = sistema.solicitarRecomendacao({ id: 'ani', genero: 'animacao', duracao: 12, orcamento: 15000, prazo });
  const publicitario = sistema.solicitarRecomendacao({ id: 'pub', genero: 'publicitario', duracao: 1, orcamento: 8000, prazo });

  assert.equal(documentario.membros[0]?.profissional.id, 'fotografa');
  assert.equal(animacao.membros[0]?.profissional.id, 'modelador');
  assert.equal(publicitario.membros[0]?.profissional.id, 'editora');

  const mensagens = log.mock.calls.map((chamada) => String(chamada.arguments[0]));
  assert.match(mensagens[0] ?? '', /^\[documentario\]/);
  assert.match(mensagens[1] ?? '', /^\[animacao\]/);
  assert.match(mensagens[2] ?? '', /^\[publicitario\]/);
});

test('a mesma solicitacao passa na validacao de um tipo e falha na de outro', (t) => {
  t.mock.method(console, 'log', () => {});
  const sistema = criarSistema();
  const dados = { id: 'p1', duracao: 40, orcamento: 5000, prazo: '2026-06-01' };

  assert.doesNotThrow(() => sistema.solicitarRecomendacao({ ...dados, genero: 'documentario' }));
  assert.throws(() => sistema.solicitarRecomendacao({ ...dados, genero: 'animacao' }), /restricoes/);
  assert.throws(() => sistema.solicitarRecomendacao({ ...dados, genero: 'publicitario' }), /restricoes/);
});

test('genero sem fabrica cadastrada e recusado', () => {
  assert.throws(() => criarSistema().solicitarRecomendacao({ id: 'p1', genero: 'ficcao' }), /Nenhuma fabrica/);
});

test('um novo tipo de projeto precisa apenas de uma nova fabrica, sem mudar o orquestrador', () => {
  const notificacoes: string[] = [];
  const fabricaRealidadeVirtual: FabricaProjeto = {
    criarProjeto: (dados) =>
      new Projeto(dados.id, 'realidade virtual', dados.duracao, dados.orcamento, new Date(dados.prazo), new ServicoAtomico('direcao', Papel.DIRETOR, 2000, 15)),
    criarValidador: () => ({ visitarProjeto: () => true, visitarProfissional: () => true }),
    criarRecomendador: () => ({ recomendar: (projeto, candidatos) => rankingParaOsPapeisDoProjeto(projeto, candidatos) }),
    criarNotificador: () => ({ atualizar: (evento) => notificacoes.push(evento.tipo) }),
  };
  const sistema = new SistemaRecomendacao(new Map([['realidade virtual', fabricaRealidadeVirtual]]));
  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));

  const equipe = sistema.solicitarRecomendacao({ id: 'vr-1', genero: 'realidade virtual', duracao: 15, orcamento: 9000, prazo: '2026-06-01' });

  assert.equal(equipe.membros[0]?.profissional.id, 'fotografa');
  assert.deepEqual(notificacoes, ['RECOMENDACAO_GERADA']);
});
