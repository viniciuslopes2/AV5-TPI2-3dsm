import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { Papel } from '../models/Papel';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';
import { Projeto } from '../models/Projeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { SimilaridadeCosseno } from '../strategy/SimilaridadeCosseno';
import { FabricaDocumentario } from '../factory/FabricaDocumentario';
import { SistemaRecomendacao } from '../observer/SistemaRecomendacao';
import { AdaptadorLocal } from '../adapter/AdaptadorLocal';
import { AdaptadorPagSeguro } from '../adapter/AdaptadorPagSeguro';
import { AdaptadorInterno } from '../adapter/AdaptadorInterno';
import { RecomendadorBase } from '../strategy/RecomendadorBase';
import { CacheDecorator } from './CacheDecorator';
import { AuditoriaDecorator } from './AuditoriaDecorator';
import { CompressaoDecorator } from './CompressaoDecorator';
import { montarRecomendador } from './montarRecomendador';
import { MedicaoDecorator } from './MedicaoDecorator';

const disponibilidade = { inicio: new Date('2026-01-01'), fim: new Date('2026-12-31') };
const ana = new Profissional('ana', 'Ana', [new Competencia('fotografia', 5), new Competencia('edicao', 4)], disponibilidade, 3000);
const bruno = new Profissional('bruno', 'Bruno', [new Competencia('fotografia', 2), new Competencia('edicao', 2)], disponibilidade, 1200);
const carla = new Profissional('carla', 'Carla', [new Competencia('fotografia', 4), new Competencia('edicao', 5)], disponibilidade, 1800);
const profissionais = [ana, bruno, carla];
const projeto = new Projeto('p1', 'documentario', 30, 5000, new Date('2026-06-01'));

class RecomendadorLento implements RecomendacaoStrategy {
  chamadas = 0;

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    this.chamadas += 1;
    const fimDoCalculoPesado = Date.now() + 50;
    while (Date.now() < fimDoCalculoPesado);
    return new RecomendadorBase().recomendar(projeto, profissionais);
  }
}

function medirTempo(acao: () => void): number {
  const inicio = performance.now();
  acao();
  return performance.now() - inicio;
}

test('o recomendador base mantem o resultado da similaridade de cosseno da ATV1', () => {
  const base = new RecomendadorBase().recomendar(projeto, profissionais);
  const cosseno = new SimilaridadeCosseno().recomendar(projeto, profissionais);

  assert.deepEqual(base, cosseno);
});

test('o cache reduz o tempo de resposta de uma requisicao repetida', () => {
  const lento = new RecomendadorLento();
  const comCache = new CacheDecorator(lento);

  const primeira = medirTempo(() => comCache.recomendar(projeto, profissionais));
  const segunda = medirTempo(() => comCache.recomendar(projeto, profissionais));

  assert.ok(segunda < primeira / 10, `primeira: ${primeira} ms, segunda: ${segunda} ms`);
  assert.equal(lento.chamadas, 1);
});

test('o cache expira e volta a chamar o recomendador interno', () => {
  const lento = new RecomendadorLento();
  const comCache = new CacheDecorator(lento, 0);

  comCache.recomendar(projeto, profissionais);
  comCache.recomendar(projeto, profissionais);

  assert.equal(lento.chamadas, 2);
});

test('a auditoria registra todas as chamadas com o tempo de resposta', (t) => {
  t.mock.method(console, 'log', () => {});
  const auditoria = new AuditoriaDecorator(new RecomendadorBase());

  auditoria.recomendar(projeto, profissionais);
  auditoria.recomendar(projeto, profissionais);
  auditoria.recomendar(projeto, profissionais);

  assert.equal(auditoria.registros.length, 3);
  assert.ok(auditoria.registros.every((registro) => registro.projetoId === 'p1' && registro.tempoEmMs >= 0));
});

test('a compressao reduz o tamanho dos dados sem mudar o resultado', () => {
  const compressao = new CompressaoDecorator(new RecomendadorBase());

  const resultado = compressao.recomendar(projeto, profissionais);
  const dados = JSON.parse(gunzipSync(compressao.dadosComprimidos).toString());

  assert.deepEqual(resultado, new RecomendadorBase().recomendar(projeto, profissionais));
  assert.ok(compressao.tamanhoComprimido < compressao.tamanhoOriginal);
  assert.equal(dados[0].candidatos.length, 3);
});

test('os decoradores combinam em ordens diferentes e o resultado continua o mesmo', (t) => {
  t.mock.method(console, 'log', () => {});
  const esperado = new RecomendadorBase().recomendar(projeto, profissionais);
  const ordens = [
    ['cache', 'auditoria', 'compressao'],
    ['compressao', 'auditoria', 'cache'],
    ['auditoria', 'cache'],
  ];

  for (const ordem of ordens) {
    const recomendador = montarRecomendador(new RecomendadorBase(), ordem);
    assert.deepEqual(recomendador.recomendar(projeto, profissionais), esperado);
  }
});

test('auditoria por fora do cache registra ate as respostas vindas do cache', (t) => {
  t.mock.method(console, 'log', () => {});
  const lento = new RecomendadorLento();
  const auditoria = new AuditoriaDecorator(new CacheDecorator(lento));

  auditoria.recomendar(projeto, profissionais);
  auditoria.recomendar(projeto, profissionais);

  assert.equal(auditoria.registros.length, 2);
  assert.equal(lento.chamadas, 1);
});

test('montarRecomendador recusa um decorador desconhecido', () => {
  assert.throws(() => montarRecomendador(new RecomendadorBase(), ['criptografia']), /Decorador desconhecido/);
});

test('o SistemaRecomendacao usa a pilha decorada sem precisar ser modificado', (t) => {
  t.mock.method(console, 'log', () => {});
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));
  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));
  const auditoria = new AuditoriaDecorator(new CacheDecorator(new RecomendadorBase()));
  const compressao = new CompressaoDecorator(auditoria);

  sistema.definirEstrategia(compressao);
  const equipe = sistema.executarRecomendacao(projeto);
  sistema.executarRecomendacao(projeto);

  assert.equal(equipe.membros[0]?.profissional.id, 'bruno');
  assert.equal(auditoria.registros.length, 2);
  assert.ok(compressao.tamanhoComprimido > 0);
});

test('o cache conta acertos e falhas e aceita uma nova validade', () => {
  const lento = new RecomendadorLento();
  const comCache = new CacheDecorator(lento, 60_000);

  comCache.recomendar(projeto, profissionais);
  comCache.recomendar(projeto, profissionais);
  comCache.alterarValidade(0);
  comCache.recomendar(projeto, profissionais);

  assert.equal(comCache.acertos, 1);
  assert.equal(comCache.falhas, 2);
  assert.equal(comCache.validadeEmMs, 0);
  assert.equal(lento.chamadas, 2);
});

test('a medicao registra o tempo de cada chamada sem mudar o resultado', () => {
  const tempos: number[] = [];
  const medido = new MedicaoDecorator(new RecomendadorLento(), (segundos) => tempos.push(segundos));

  const resultado = medido.recomendar(projeto, profissionais);

  assert.deepEqual(resultado, new RecomendadorBase().recomendar(projeto, profissionais));
  assert.equal(tempos.length, 1);
  assert.ok((tempos[0] ?? 0) >= 0.04, `tempo medido: ${tempos[0]} s`);
});
