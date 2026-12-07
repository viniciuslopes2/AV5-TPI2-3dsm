import { context, propagation, trace, SpanKind, SpanStatusCode, type Context, type Span } from '@opentelemetry/api';
import {
  BatchSpanProcessor,
  NodeTracerProvider,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
  type Sampler,
} from '@opentelemetry/sdk-trace-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NOME_SERVICO } from './log';

let taxaAmostragem = 1;

const amostrador: Sampler = {
  shouldSample: (contexto, traceId) => new TraceIdRatioBasedSampler(taxaAmostragem).shouldSample(contexto, traceId),
  toString: () => `amostragem de ${taxaAmostragem}`,
};

const provedor = new NodeTracerProvider({
  resource: resourceFromAttributes({ 'service.name': NOME_SERVICO }),
  sampler: new ParentBasedSampler({ root: amostrador }),
  spanProcessors: [new BatchSpanProcessor(new OTLPTraceExporter())],
});
provedor.register();

const tracer = trace.getTracer(NOME_SERVICO);

export function obterAmostragem(): number {
  return taxaAmostragem;
}

export function ajustarAmostragem(taxa: number): void {
  taxaAmostragem = Math.min(Math.max(taxa, 0), 1);
}

export function executarComSpan<T>(nome: string, tipo: SpanKind, pai: Context, acao: (span: Span) => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(nome, { kind: tipo }, pai, async (span) => {
    try {
      return await acao(span);
    } catch (erro) {
      span.recordException(erro as Error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: (erro as Error).message });
      throw erro;
    } finally {
      span.end();
    }
  });
}

export function extrairContexto(cabecalhos: object | undefined): Context {
  return propagation.extract(context.active(), cabecalhos ?? {});
}

export function injetarContexto(cabecalhos: Record<string, any> = {}): Record<string, any> {
  propagation.inject(context.active(), cabecalhos);
  return cabecalhos;
}
