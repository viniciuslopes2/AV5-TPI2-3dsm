import pino from 'pino';
import { trace } from '@opentelemetry/api';

export const NOME_SERVICO = process.env.SERVICO ?? 'cinebridge';

export const log = pino({
  base: { servico: NOME_SERVICO },
  messageKey: 'mensagem',
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level: (nivel) => ({ nivel }),
  },
  mixin: () => {
    const span = trace.getActiveSpan();
    return span ? { correlacaoId: span.spanContext().traceId } : {};
  },
});

console.log = (...partes: unknown[]) => log.info(partes.join(' '));
