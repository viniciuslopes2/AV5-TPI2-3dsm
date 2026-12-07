import { hostname } from 'node:os';
import { SpanKind } from '@opentelemetry/api';
import { connect, type ConfirmChannel, type ConsumeMessage, type Options } from 'amqplib';
import { log, NOME_SERVICO } from './log';
import { ajustarAmostragem, executarComSpan, extrairContexto, injetarContexto } from './rastreamento';

export const FILA_CONSULTA_PROFISSIONAIS = 'consulta-profissionais';
export const FILA_REGISTRO_PROJETOS = 'registro-projetos';
export const FILA_EVENTOS_PROJETOS = 'eventos-projetos';
export const TROCA_GOVERNANCA = 'governanca';

export async function conectarRabbit(): Promise<ConfirmChannel> {
  const conexao = await connect(process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672');
  conexao.on('close', () => {
    log.error('conexao com o RabbitMQ perdida, encerrando o servico');
    process.exit(1);
  });

  const canal = await conexao.createConfirmChannel();
  for (const fila of [FILA_CONSULTA_PROFISSIONAIS, FILA_REGISTRO_PROJETOS, FILA_EVENTOS_PROJETOS]) {
    await canal.assertQueue(fila, { durable: true });
  }
  await canal.assertExchange(TROCA_GOVERNANCA, 'direct', { durable: true });
  return canal;
}

export async function publicar(canal: ConfirmChannel, fila: string, dados: unknown, opcoes: Options.Publish = {}): Promise<void> {
  const headers = injetarContexto({ ...opcoes.headers });
  canal.sendToQueue(fila, Buffer.from(JSON.stringify(dados)), { persistent: true, ...opcoes, headers });
  await canal.waitForConfirms();
}

export async function consumir(canal: ConfirmChannel, fila: string, tratar: (mensagem: ConsumeMessage) => Promise<void>): Promise<void> {
  await canal.consume(fila, (mensagem) => {
    if (!mensagem) return;
    const pai = extrairContexto(mensagem.properties.headers);
    executarComSpan(`consumir ${fila}`, SpanKind.CONSUMER, pai, () => tratar(mensagem)).catch((erro) =>
      log.error({ fila }, `erro ao consumir a mensagem: ${(erro as Error).message}`),
    );
  });
}

export async function publicarOrdem(canal: ConfirmChannel, servico: string, ordem: unknown): Promise<void> {
  const headers = injetarContexto({});
  canal.publish(TROCA_GOVERNANCA, servico, Buffer.from(JSON.stringify(ordem)), { persistent: true, headers });
  await canal.waitForConfirms();
}

export async function ouvirGovernanca(canal: ConfirmChannel, tratar: (ordem: any) => void = () => {}): Promise<void> {
  const { queue } = await canal.assertQueue(`governanca-${NOME_SERVICO}-${hostname()}`, { exclusive: true, autoDelete: true });
  await canal.bindQueue(queue, TROCA_GOVERNANCA, NOME_SERVICO);

  await consumir(canal, queue, async (mensagem) => {
    canal.ack(mensagem);
    const ordem = JSON.parse(mensagem.content.toString());
    if (ordem.tipo === 'AMOSTRAGEM') {
      ajustarAmostragem(ordem.taxa);
      log.info({ auditoria: true, ordem }, `amostragem de traces ajustada para ${ordem.taxa}`);
      return;
    }
    tratar(ordem);
  });
}
