import { randomUUID } from 'node:crypto';
import { Counter, Gauge, Histogram } from 'prom-client';
import type { Profissional } from '../models/Profissional';
import type { FabricaProjeto } from '../factory/FabricaProjeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { FabricaDocumentario } from '../factory/FabricaDocumentario';
import { FabricaAnimacao } from '../factory/FabricaAnimacao';
import { FabricaPublicitario } from '../factory/FabricaPublicitario';
import { RecomendadorPorGenero } from '../strategy/RecomendadorPorGenero';
import { SimilaridadeCosseno } from '../strategy/SimilaridadeCosseno';
import { FiltragemColaborativa } from '../strategy/FiltragemColaborativa';
import { RegrasOrcamento } from '../strategy/RegrasOrcamento';
import { CacheDecorator } from '../decorator/CacheDecorator';
import { MedicaoDecorator } from '../decorator/MedicaoDecorator';
import { SistemaRecomendacao } from '../observer/SistemaRecomendacao';
import { AuditoriaRecomendacao } from '../observer/AuditoriaRecomendacao';
import { AdaptadorLocal } from '../adapter/AdaptadorLocal';
import { AdaptadorPagSeguro } from '../adapter/AdaptadorPagSeguro';
import { AdaptadorInterno } from '../adapter/AdaptadorInterno';
import { perfilParaProfissional } from '../adapter/AdaptadorProfissional';
import { log } from './log';
import { conectarRabbit, ouvirGovernanca, publicar, FILA_CONSULTA_PROFISSIONAIS, FILA_REGISTRO_PROJETOS } from './rabbit';
import { criarServidor, lerJson, responder, responderSaude } from './http';
import { criarBanco } from './banco';

const PORTA = Number(process.env.PORTA ?? 3000);
const TEMPO_LIMITE_EM_MS = 10_000;

const duracaoRecomendacao = new Histogram({
  name: 'cinebridge_recomendacao_duracao_segundos',
  help: 'Tempo de execucao de cada algoritmo de recomendacao',
  labelNames: ['algoritmo'],
  buckets: [0.0005, 0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5],
});

const formacaoEquipe = new Histogram({
  name: 'cinebridge_formacao_equipe_segundos',
  help: 'Tempo para formar uma equipe, da consulta dos profissionais ate o registro do projeto',
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
});

const recomendacoesGeradas = new Counter({
  name: 'cinebridge_recomendacoes_total',
  help: 'Recomendacoes de equipe geradas',
  labelNames: ['genero', 'estrategia'],
});

const algoritmos = new Map<string, RecomendacaoStrategy>([
  ['genero', new RecomendadorPorGenero()],
  ['cosseno', new SimilaridadeCosseno()],
  ['colaborativa', new FiltragemColaborativa()],
  ['orcamento', new RegrasOrcamento()],
]);

const caches: CacheDecorator[] = [];
const estrategias = new Map<string, RecomendacaoStrategy>();
for (const [nome, algoritmo] of algoritmos) {
  const cache = new CacheDecorator(algoritmo);
  caches.push(cache);
  estrategias.set(nome, new MedicaoDecorator(cache, (segundos) => duracaoRecomendacao.observe({ algoritmo: nome }, segundos)));
}

let estrategiaPadrao = 'genero';

new Counter({
  name: 'cinebridge_cache_acertos_total',
  help: 'Recomendacoes respondidas pelo cache',
  collect() {
    this.reset();
    this.inc(caches.reduce((soma, cache) => soma + cache.acertos, 0));
  },
});

new Counter({
  name: 'cinebridge_cache_falhas_total',
  help: 'Recomendacoes que precisaram rodar o algoritmo',
  collect() {
    this.reset();
    this.inc(caches.reduce((soma, cache) => soma + cache.falhas, 0));
  },
});

new Gauge({
  name: 'cinebridge_cache_validade_segundos',
  help: 'Tempo de expiracao atual do cache de recomendacoes',
  collect() {
    this.set((caches[0]?.validadeEmMs ?? 0) / 1000);
  },
});

new Gauge({
  name: 'cinebridge_estrategia_padrao',
  help: 'Estrategia usada quando o pedido nao escolhe uma (1 = em uso)',
  labelNames: ['estrategia'],
  collect() {
    for (const nome of algoritmos.keys()) {
      this.set({ estrategia: nome }, nome === estrategiaPadrao ? 1 : 0);
    }
  },
});

const fabricas = new Map<string, FabricaProjeto>([
  ['documentario', new FabricaDocumentario()],
  ['animacao', new FabricaAnimacao()],
  ['publicitario', new FabricaPublicitario()],
]);

const sistema = new SistemaRecomendacao(fabricas);
sistema.adicionarObservador(new AuditoriaRecomendacao());

const banco = criarBanco();
await banco.query(`
  create table if not exists recomendacoes (
    id serial primary key,
    projeto_id text not null,
    equipe_id text not null,
    estrategia text not null,
    membros jsonb not null,
    criada_em timestamp not null default now()
  )
`);

const canal = await conectarRabbit();

await ouvirGovernanca(canal, (ordem) => {
  if (ordem.tipo === 'ESTRATEGIA' && estrategias.has(ordem.estrategia)) {
    log.info({ auditoria: true, ordem }, `estrategia padrao trocada de ${estrategiaPadrao} para ${ordem.estrategia}`);
    estrategiaPadrao = ordem.estrategia;
  }
  if (ordem.tipo === 'CACHE' && ordem.validadeEmSegundos > 0) {
    for (const cache of caches) cache.alterarValidade(ordem.validadeEmSegundos * 1000);
    log.info({ auditoria: true, ordem }, `validade do cache ajustada para ${ordem.validadeEmSegundos} segundos`);
  }
});

async function consultarProfissionais(projetoId: string): Promise<Profissional[]> {
  const idConsulta = randomUUID();
  const filaResposta = `resposta-${idConsulta}`;
  await canal.assertQueue(filaResposta, { durable: true, exclusive: true });

  const resposta = new Promise<any[]>((resolve, reject) => {
    const limite = setTimeout(() => reject(new Error('o servico de profissionais nao respondeu a tempo')), TEMPO_LIMITE_EM_MS);
    canal
      .consume(filaResposta, (mensagem) => {
        if (!mensagem) return;
        clearTimeout(limite);
        canal.ack(mensagem);
        resolve(JSON.parse(mensagem.content.toString()));
      })
      .catch(reject);
  });

  await publicar(canal, FILA_CONSULTA_PROFISSIONAIS, { projetoId }, { replyTo: filaResposta, correlationId: idConsulta });
  try {
    const perfis = await resposta;
    return perfis.map(perfilParaProfissional);
  } finally {
    await canal.deleteQueue(filaResposta);
  }
}

function validarSolicitacao(dados: any): string | undefined {
  if (typeof dados?.id !== 'string') return 'informe o id do projeto';
  if (typeof dados.genero !== 'string') return 'informe o genero do projeto';
  if (typeof dados.duracao !== 'number' || typeof dados.orcamento !== 'number') {
    return 'duracao e orcamento devem ser numeros';
  }
  if (Number.isNaN(new Date(dados.prazo).getTime())) return 'prazo deve ser uma data valida, ex.: 2026-06-01';
  return undefined;
}

const servidor = criarServidor(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    await responderSaude(res, banco, canal);
    return;
  }

  if (req.method !== 'POST' || req.url !== '/recomendar') {
    responder(res, 404, { erro: 'use POST /recomendar' });
    return;
  }

  try {
    const dados = await lerJson(req);
    const erro = validarSolicitacao(dados);
    if (erro) {
      responder(res, 400, { erro });
      return;
    }

    const pararCronometro = formacaoEquipe.startTimer();
    const nomeEstrategia = estrategias.has(dados.estrategia) ? dados.estrategia : estrategiaPadrao;
    const profissionais = await consultarProfissionais(dados.id);
    sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));
    sistema.definirEstrategia(estrategias.get(nomeEstrategia));

    const equipe = sistema.solicitarRecomendacao(dados);
    const membros = equipe.membros.map((m) => ({ papel: m.papel, profissional: m.profissional.nome }));

    await banco.query(
      'insert into recomendacoes (projeto_id, equipe_id, estrategia, membros) values ($1, $2, $3, $4)',
      [dados.id, equipe.id, nomeEstrategia, JSON.stringify(membros)],
    );
    await publicar(canal, FILA_REGISTRO_PROJETOS, {
      id: dados.id,
      genero: dados.genero,
      duracao: dados.duracao,
      orcamento: dados.orcamento,
      prazo: dados.prazo,
      membros,
    });
    pararCronometro();
    recomendacoesGeradas.inc({ genero: dados.genero, estrategia: nomeEstrategia });
    log.info({ projetoId: dados.id, estrategia: nomeEstrategia, membros: membros.length }, `equipe ${equipe.id} recomendada`);

    responder(res, 200, { equipeId: equipe.id, estrategia: nomeEstrategia, membros });
  } catch (erro) {
    log.warn(`recomendacao recusada: ${(erro as Error).message}`);
    responder(res, 400, { erro: (erro as Error).message });
  }
});

servidor.listen(PORTA, () => log.info(`cinebridge-api em http://localhost:${PORTA}`));
