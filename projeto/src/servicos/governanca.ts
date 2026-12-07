import { context, SpanKind } from '@opentelemetry/api';
import { Counter } from 'prom-client';
import { log } from './log';
import { ajustarAmostragem, executarComSpan } from './rastreamento';
import { conectarRabbit, publicarOrdem, TROCA_GOVERNANCA } from './rabbit';
import { criarServidor, requisitarJson, responder } from './http';
import { criarReplica, listarReplicas, removerReplica } from './docker';

function configuracao(nome: string, padrao: number): number {
  return Number(process.env[nome] ?? padrao);
}

const PORTA = configuracao('PORTA', 3004);
const PROMETHEUS_URL = process.env.PROMETHEUS_URL ?? 'http://localhost:9090';
const LOKI_URL = process.env.LOKI_URL ?? 'http://localhost:3100';
const INTERVALO_EM_MS = configuracao('INTERVALO_SEGUNDOS', 60) * 1000;

const LIMITE_LATENCIA_SEGUNDOS = configuracao('LIMITE_LATENCIA_SEGUNDOS', 2);
const JANELA_LATENCIA_MINUTOS = configuracao('JANELA_LATENCIA_MINUTOS', 5);
const CACHE_ACERTO_MINIMO = configuracao('CACHE_ACERTO_MINIMO', 0.3);
const CACHE_ACERTO_MAXIMO = configuracao('CACHE_ACERTO_MAXIMO', 0.8);
const LIMITE_CPU_ALTO = configuracao('LIMITE_CPU_ALTO', 0.7);
const LIMITE_CPU_BAIXO = configuracao('LIMITE_CPU_BAIXO', 0.3);
const JANELA_CPU_MINUTOS = configuracao('JANELA_CPU_MINUTOS', 10);
const MAXIMO_REPLICAS = configuracao('MAXIMO_REPLICAS', 2);
const LIMITE_LOGS_MB_POR_HORA = configuracao('LIMITE_LOGS_MB_POR_HORA', 50);
const RETENCAO_LOGS_HORAS = configuracao('RETENCAO_LOGS_HORAS', 24);
const LIMITE_SPANS_POR_HORA = configuracao('LIMITE_SPANS_POR_HORA', 50_000);

const RETENCAO_DO_LOKI_EM_SEGUNDOS = 168 * 3600;
const VALIDADE_MINIMA_CACHE = 15;
const VALIDADE_MAXIMA_CACHE = 600;
const AMOSTRAGEM_MINIMA = 0.1;
const SERVICOS = ['cinebridge-api', 'cinebridge-profissionais', 'cinebridge-projetos', 'cinebridge-notificacoes'];

const acoes = new Counter({
  name: 'cinebridge_governanca_acoes_total',
  help: 'Acoes autonomas tomadas pela governanca',
  labelNames: ['acao', 'servico'],
});

const canal = await conectarRabbit();

const condicoesAtivasDesde = new Map<string, number>();
const ultimasExecucoes = new Map<string, number>();

function sustentadaPor(chave: string, ativa: boolean, minutos: number): boolean {
  if (!ativa) {
    condicoesAtivasDesde.delete(chave);
    return false;
  }
  const desde = condicoesAtivasDesde.get(chave) ?? Date.now();
  condicoesAtivasDesde.set(chave, desde);
  return Date.now() - desde >= minutos * 60_000;
}

function podeExecutar(chave: string, minutos: number): boolean {
  return Date.now() - (ultimasExecucoes.get(chave) ?? 0) >= minutos * 60_000;
}

function registrarAcao(acao: string, servico: string, motivo: string, detalhes: object = {}): void {
  ultimasExecucoes.set(acao, Date.now());
  acoes.inc({ acao, servico });
  log.info({ auditoria: true, acao, servicoAlvo: servico, ...detalhes }, motivo);
}

async function consultar(expressao: string): Promise<{ rotulos: Record<string, string>; valor: number }[]> {
  const resposta = await requisitarJson(`${PROMETHEUS_URL}/api/v1/query?query=${encodeURIComponent(expressao)}`);
  return resposta.data.result
    .map((serie: any) => ({ rotulos: serie.metric, valor: Number(serie.value[1]) }))
    .filter((serie: { valor: number }) => Number.isFinite(serie.valor));
}

async function consultarValor(expressao: string): Promise<number | undefined> {
  return (await consultar(expressao))[0]?.valor;
}

async function regraEstrategia(): Promise<void> {
  const principalEmUso = await consultarValor('max(cinebridge_estrategia_padrao{estrategia="genero"})');
  const latencia = await consultarValor(
    'sum(rate(cinebridge_recomendacao_duracao_segundos_sum{algoritmo="genero"}[1m]))'
      + ' / sum(rate(cinebridge_recomendacao_duracao_segundos_count{algoritmo="genero"}[1m]))',
  );

  const lenta = principalEmUso === 1 && latencia !== undefined && latencia > LIMITE_LATENCIA_SEGUNDOS;
  if (!sustentadaPor('latencia', lenta, JANELA_LATENCIA_MINUTOS)) return;

  await publicarOrdem(canal, 'cinebridge-api', { tipo: 'ESTRATEGIA', estrategia: 'orcamento' });
  condicoesAtivasDesde.delete('latencia');
  registrarAcao(
    'trocar-estrategia',
    'cinebridge-api',
    `recomendador principal acima de ${LIMITE_LATENCIA_SEGUNDOS}s por ${JANELA_LATENCIA_MINUTOS} minutos, trocando para regras de orcamento`,
    { latencia, de: 'genero', para: 'orcamento' },
  );
}

async function regraCache(): Promise<void> {
  if (!podeExecutar('ajustar-cache', 5)) return;

  const acertos = 'sum(rate(cinebridge_cache_acertos_total[5m]))';
  const falhas = 'sum(rate(cinebridge_cache_falhas_total[5m]))';
  const taxa = await consultarValor(`${acertos} / (${acertos} + ${falhas})`);
  const validade = await consultarValor('max(cinebridge_cache_validade_segundos)');
  if (taxa === undefined || validade === undefined) return;

  let novaValidade = validade;
  if (taxa < CACHE_ACERTO_MINIMO) novaValidade = Math.min(validade * 2, VALIDADE_MAXIMA_CACHE);
  if (taxa > CACHE_ACERTO_MAXIMO) novaValidade = Math.max(validade / 2, VALIDADE_MINIMA_CACHE);
  if (novaValidade === validade) return;

  await publicarOrdem(canal, 'cinebridge-api', { tipo: 'CACHE', validadeEmSegundos: novaValidade });
  registrarAcao(
    'ajustar-cache',
    'cinebridge-api',
    `taxa de acerto do cache em ${(taxa * 100).toFixed(0)}%, validade de ${validade}s para ${novaValidade}s`,
    { taxa, de: validade, para: novaValidade },
  );
}

async function regraEscalonamento(): Promise<void> {
  const usos = await consultar(
    `avg by (job) (rate(process_cpu_seconds_total{job=~"${SERVICOS.join('|')}"}[1m]))`,
  );

  for (const { rotulos, valor } of usos) {
    const servico = rotulos.job ?? '';
    const replicas = await listarReplicas(servico);
    const sobrecarregado = sustentadaPor(`cpu-${servico}`, valor > LIMITE_CPU_ALTO, JANELA_CPU_MINUTOS);

    if (sobrecarregado && replicas.length < MAXIMO_REPLICAS) {
      const nome = await criarReplica(servico, replicas.length + 1);
      condicoesAtivasDesde.delete(`cpu-${servico}`);
      registrarAcao(
        'escalonar',
        servico,
        `CPU de ${servico} acima de ${LIMITE_CPU_ALTO * 100}% por ${JANELA_CPU_MINUTOS} minutos, container ${nome} criado`,
        { cpu: valor, replicas: replicas.length + 1 },
      );
    } else if (valor < LIMITE_CPU_BAIXO && replicas.length > 0) {
      for (const id of replicas) await removerReplica(id);
      registrarAcao(
        'reduzir',
        servico,
        `CPU de ${servico} abaixo de ${LIMITE_CPU_BAIXO * 100}%, ${replicas.length} container(s) extra(s) encerrado(s)`,
        { cpu: valor, replicas: 0 },
      );
    }
  }
}

async function regraVolumeDeDados(): Promise<void> {
  const bytesDeLog = await consultarValor('sum(increase(loki_distributor_bytes_received_total[1h]))');
  if (bytesDeLog !== undefined && bytesDeLog > LIMITE_LOGS_MB_POR_HORA * 1024 * 1024 && podeExecutar('rotacionar-logs', 60)) {
    const agora = Math.floor(Date.now() / 1000);
    const inicio = agora - RETENCAO_DO_LOKI_EM_SEGUNDOS;
    const fim = agora - RETENCAO_LOGS_HORAS * 3600;
    const seletor = encodeURIComponent('{servico=~".+"}');
    await requisitarJson(`${LOKI_URL}/loki/api/v1/delete?query=${seletor}&start=${inicio}&end=${fim}`, 'POST');
    registrarAcao(
      'rotacionar-logs',
      'loki',
      `logs cresceram ${(bytesDeLog / 1024 / 1024).toFixed(1)} MB na ultima hora, apagando os logs com mais de ${RETENCAO_LOGS_HORAS} horas`,
      { bytesNaUltimaHora: bytesDeLog },
    );
  }

  const spans = await consultarValor('sum(increase(jaeger_collector_spans_saved_by_svc_total{svc=~"cinebridge-.*"}[1h]))');
  const amostragem = await consultarValor('min(cinebridge_amostragem_traces)');
  if (spans === undefined || amostragem === undefined || !podeExecutar('compactar-traces', 15)) return;

  let novaAmostragem = amostragem;
  if (spans > LIMITE_SPANS_POR_HORA) novaAmostragem = Math.max(amostragem / 2, AMOSTRAGEM_MINIMA);
  if (spans < LIMITE_SPANS_POR_HORA / 2) novaAmostragem = Math.min(amostragem * 2, 1);
  if (novaAmostragem === amostragem) return;

  for (const servico of SERVICOS) {
    await publicarOrdem(canal, servico, { tipo: 'AMOSTRAGEM', taxa: novaAmostragem });
  }
  ajustarAmostragem(novaAmostragem);
  registrarAcao(
    'compactar-traces',
    'jaeger',
    `${spans.toFixed(0)} spans na ultima hora, amostragem de traces de ${amostragem} para ${novaAmostragem}`,
    { spansNaUltimaHora: spans, de: amostragem, para: novaAmostragem },
  );
}

async function aplicarRegras(): Promise<void> {
  await executarComSpan('ciclo de governanca', SpanKind.INTERNAL, context.active(), async () => {
    for (const regra of [regraEstrategia, regraCache, regraEscalonamento, regraVolumeDeDados]) {
      try {
        await regra();
      } catch (erro) {
        log.error({ regra: regra.name }, `falha na regra ${regra.name}: ${(erro as Error).message}`);
      }
    }
  });
  setTimeout(aplicarRegras, INTERVALO_EM_MS);
}

const servidor = criarServidor(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    try {
      await canal.checkExchange(TROCA_GOVERNANCA);
      await requisitarJson(`${PROMETHEUS_URL}/-/ready`);
      responder(res, 200, { status: 'ok' });
    } catch {
      responder(res, 503, { status: 'indisponivel' });
    }
    return;
  }
  responder(res, 404, { erro: 'use GET /health' });
});

servidor.listen(PORTA, () => log.info(`cinebridge-governanca em http://localhost:${PORTA}`));
setTimeout(aplicarRegras, INTERVALO_EM_MS);
