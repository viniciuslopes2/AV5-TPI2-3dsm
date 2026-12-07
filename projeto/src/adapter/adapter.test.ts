import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Avaliacao } from '../models/Avaliacao';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';
import { ProjetoDocumentario } from '../models/ProjetoDocumentario';
import { FabricaDocumentario } from '../factory/FabricaDocumentario';
import { SistemaRecomendacao } from '../observer/SistemaRecomendacao';
import type { AdaptadorArmazenamento } from './AdaptadorArmazenamento';
import type { AdaptadorPagamento } from './AdaptadorPagamento';
import { AdaptadorS3 } from './AdaptadorS3';
import { AdaptadorGoogleCloud } from './AdaptadorGoogleCloud';
import { AdaptadorLocal } from './AdaptadorLocal';
import { AdaptadorStripe } from './AdaptadorStripe';
import { AdaptadorPagSeguro } from './AdaptadorPagSeguro';
import { AdaptadorPayPal } from './AdaptadorPayPal';
import { AdaptadorInterno } from './AdaptadorInterno';
import { AdaptadorLinkedIn } from './AdaptadorLinkedIn';
import { AdaptadorIndeed } from './AdaptadorIndeed';
import { ApiProfissionalExterna } from './ApiProfissionalExterna';
import { GatewayPagamento } from './GatewayPagamento';

const disponibilidade = { inicio: new Date('2026-01-01'), fim: new Date('2026-12-31') };
const ana = new Profissional('ana', 'Ana', [new Competencia('fotografia', 5)], disponibilidade, 3000);

function criarProjeto(): ProjetoDocumentario {
  return new ProjetoDocumentario('doc-1', 40, 5000, new Date('2026-06-01'), 'rios urbanos', []);
}

function criarPerfil(id: string, nome: string): any {
  return {
    id,
    nomeCompleto: nome,
    habilidades: [{ nome: 'fotografia', nivel: 4 }],
    valorMedio: 2000,
    agenda: { de: '2026-01-01', ate: '2026-12-31' },
    notas: [4],
  };
}

test('trocar o provedor de armazenamento nao muda a logica do sistema', (t) => {
  t.mock.method(console, 'log', () => {});
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));
  const provedores: AdaptadorArmazenamento[] = [new AdaptadorS3(), new AdaptadorGoogleCloud(), new AdaptadorLocal()];

  for (const armazenamento of provedores) {
    sistema.configurarAdaptadores(armazenamento, new AdaptadorPagSeguro(), new AdaptadorInterno([ana]));

    const equipe = sistema.executarRecomendacao(criarProjeto());

    const arquivos = armazenamento.listarArquivos('relatorios/');
    assert.equal(arquivos.length, 1);
    assert.match(armazenamento.recuperarArquivo(arquivos[0] ?? '').toString(), /Projeto doc-1/);
    assert.equal(equipe.membros[0]?.profissional.id, 'ana');
  }
});

test('trocar o gateway de pagamento nao muda a logica do sistema', (t) => {
  t.mock.method(console, 'log', () => {});
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));
  const gateways: [AdaptadorPagamento, string][] = [
    [new AdaptadorStripe(), 'stripe-1'],
    [new AdaptadorPagSeguro(), 'pagseguro-1'],
    [new AdaptadorPayPal(), 'paypal-1'],
  ];

  for (const [pagamento, codigoEsperado] of gateways) {
    sistema.configurarAdaptadores(new AdaptadorLocal(), pagamento, new AdaptadorInterno([ana]));

    sistema.executarRecomendacao(criarProjeto());

    assert.equal(pagamento.verificarPagamento(codigoEsperado), 'APROVADO');
  }
});

test('trocar a fonte de profissionais muda quem e recomendado, nao o sistema', (t) => {
  t.mock.method(console, 'log', () => {});
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));
  const linkedIn = new AdaptadorLinkedIn(new ApiProfissionalExterna([criarPerfil('li-1', 'Bia')]));
  const indeed = new AdaptadorIndeed(new ApiProfissionalExterna([criarPerfil('in-1', 'Caio')]));

  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorStripe(), linkedIn);
  const equipeLinkedIn = sistema.executarRecomendacao(criarProjeto());
  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorStripe(), indeed);
  const equipeIndeed = sistema.executarRecomendacao(criarProjeto());

  assert.equal(equipeLinkedIn.membros[0]?.profissional.nome, 'Bia');
  assert.equal(equipeIndeed.membros[0]?.profissional.nome, 'Caio');
});

test('o sistema avisa quando os adaptadores nao foram configurados', () => {
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));

  assert.throws(() => sistema.executarRecomendacao(criarProjeto()), /Configure os adaptadores/);
});

test('os adaptadores de armazenamento traduzem Buffer para o formato do provedor e de volta', () => {
  const conteudo = Buffer.from('roteiro do episodio 1');

  for (const armazenamento of [new AdaptadorS3(), new AdaptadorGoogleCloud(), new AdaptadorLocal()]) {
    const id = armazenamento.salvarArquivo(conteudo, { nome: 'roteiros/ep1.txt' });

    assert.deepEqual(armazenamento.recuperarArquivo(id), conteudo);
    assert.deepEqual(armazenamento.listarArquivos('roteiros/'), [id]);
  }
});

test('os adaptadores de pagamento traduzem efetuar, cancelar e verificar para o gateway', () => {
  const stripe = new AdaptadorStripe(new GatewayPagamento('stripe'));

  const codigo = stripe.efetuarPagamento(150.5, 'produtor', 'equipe');

  assert.equal(codigo, 'stripe-1');
  assert.equal(stripe.verificarPagamento(codigo), 'APROVADO');
  assert.equal(stripe.cancelarPagamento(codigo), true);
  assert.equal(stripe.verificarPagamento(codigo), 'ESTORNADO');
  assert.equal(stripe.cancelarPagamento(codigo), false);
});

test('os adaptadores de profissionais devolvem Profissional e registram avaliacoes', () => {
  const api = new ApiProfissionalExterna([criarPerfil('li-1', 'Bia')]);
  const linkedIn = new AdaptadorLinkedIn(api);
  const interno = new AdaptadorInterno([ana]);

  const bia = linkedIn.detalharProfissional('li-1');
  linkedIn.registrarAvaliacao('li-1', new Avaliacao(2, 'atrasou', new Date()));
  interno.registrarAvaliacao('ana', new Avaliacao(5, 'otima', new Date()));

  assert.ok(bia instanceof Profissional);
  assert.equal(bia.competencias[0]?.nome, 'fotografia');
  assert.deepEqual(api.obterPerfil('li-1').notas, [4, 2]);
  assert.equal(linkedIn.listarProfissionais({ competencia: 'edicao' }).length, 0);
  assert.equal(interno.detalharProfissional('ana').avaliacoes.length, 1);
});
