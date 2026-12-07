import { createServer, request, type IncomingMessage, type RequestOptions, type Server, type ServerResponse } from 'node:http';
import { SpanKind } from '@opentelemetry/api';
import type { ConfirmChannel } from 'amqplib';
import type { Pool } from 'pg';
import { FILA_EVENTOS_PROJETOS } from './rabbit';
import { log } from './log';
import { duracaoHttp, payloadHttp, register, requisicoesHttp } from './metricas';
import { executarComSpan, extrairContexto, injetarContexto } from './rastreamento';

type Rota = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

export async function lerJson(req: IncomingMessage): Promise<any> {
  req.setEncoding('utf8');
  let texto = '';
  for await (const parte of req) texto += parte;
  return JSON.parse(texto);
}

export function responder(res: ServerResponse, status: number, corpo: unknown): void {
  const texto = JSON.stringify(corpo);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Length', Buffer.byteLength(texto));
  res.end(texto);
}

export async function responderSaude(res: ServerResponse, banco: Pool, canal: ConfirmChannel): Promise<void> {
  try {
    await banco.query('select 1');
    await canal.checkQueue(FILA_EVENTOS_PROJETOS);
    responder(res, 200, { status: 'ok' });
  } catch {
    responder(res, 503, { status: 'indisponivel' });
  }
}

function normalizarRota(url: string): string {
  return (url.split('?')[0] ?? '/').replace(/^\/projetos\/[^/]+/, '/projetos/:id');
}

export function criarServidor(rotear: Rota): Server {
  return createServer(async (req, res) => {
    const metodo = req.method ?? 'GET';
    const rota = normalizarRota(req.url ?? '/');

    if (metodo === 'GET' && rota === '/metrics') {
      res.writeHead(200, { 'Content-Type': register.contentType });
      res.end(await register.metrics());
      return;
    }
    if (rota === '/health') {
      await rotear(req, res);
      return;
    }

    const pararCronometro = duracaoHttp.startTimer({ metodo, rota });
    res.on('finish', () => {
      pararCronometro();
      requisicoesHttp.inc({ metodo, rota, status: res.statusCode });
      payloadHttp.observe({ rota }, Number(res.getHeader('Content-Length') ?? 0));
    });

    try {
      await executarComSpan(`${metodo} ${rota}`, SpanKind.SERVER, extrairContexto(req.headers), async (span) => {
        span.setAttributes({ 'http.request.method': metodo, 'http.route': rota });
        await rotear(req, res);
        span.setAttribute('http.response.status_code', res.statusCode);
      });
    } catch (erro) {
      log.error({ rota }, `erro ao tratar a requisicao: ${(erro as Error).message}`);
      if (!res.headersSent) responder(res, 500, { erro: 'erro interno' });
    }
  });
}

export function requisitarJson(destino: string | RequestOptions, metodo = 'GET', corpo?: unknown): Promise<any> {
  const texto = corpo === undefined ? undefined : JSON.stringify(corpo);
  const opcoes: RequestOptions = { method: metodo, headers: injetarContexto({ 'Content-Type': 'application/json' }) };

  return new Promise((resolve, reject) => {
    const tratarResposta = (resposta: IncomingMessage) => {
      let dados = '';
      resposta.setEncoding('utf8');
      resposta.on('data', (parte) => (dados += parte));
      resposta.on('end', () => {
        if ((resposta.statusCode ?? 500) >= 400) {
          reject(new Error(`status ${resposta.statusCode}: ${dados}`));
          return;
        }
        try {
          resolve(dados ? JSON.parse(dados) : undefined);
        } catch {
          resolve(dados);
        }
      });
    };

    const pedido = typeof destino === 'string'
      ? request(destino, opcoes, tratarResposta)
      : request({ ...destino, ...opcoes }, tratarResposta);
    pedido.on('error', reject);
    pedido.end(texto);
  });
}
