import { collectDefaultMetrics, register, Counter, Gauge, Histogram } from 'prom-client';
import { obterAmostragem } from './rastreamento';

collectDefaultMetrics();

export const requisicoesHttp = new Counter({
  name: 'cinebridge_http_requisicoes_total',
  help: 'Requisicoes HTTP recebidas, por rota e status',
  labelNames: ['metodo', 'rota', 'status'],
});

export const duracaoHttp = new Histogram({
  name: 'cinebridge_http_duracao_segundos',
  help: 'Tempo de resposta das requisicoes HTTP, por rota',
  labelNames: ['metodo', 'rota'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
});

export const payloadHttp = new Histogram({
  name: 'cinebridge_http_payload_bytes',
  help: 'Tamanho do corpo das respostas HTTP',
  labelNames: ['rota'],
  buckets: [64, 256, 1024, 4096, 16384, 65536],
});

new Gauge({
  name: 'cinebridge_amostragem_traces',
  help: 'Fracao das requisicoes que geram rastreamento',
  collect() {
    this.set(obterAmostragem());
  },
});

export { register };
