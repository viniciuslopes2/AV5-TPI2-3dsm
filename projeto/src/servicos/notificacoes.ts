import { Counter } from 'prom-client';
import { criarBanco } from './banco';
import { log } from './log';
import type { Observador } from '../observer/Observador';
import { CentralNotificacoes } from '../observer/CentralNotificacoes';
import { EventoRecomendacao } from '../observer/EventoRecomendacao';
import { NotificadorEmail } from '../observer/NotificadorEmail';
import { NotificadorInterno } from '../observer/NotificadorInterno';
import { conectarRabbit, consumir, ouvirGovernanca, FILA_EVENTOS_PROJETOS } from './rabbit';
import { criarServidor, responder, responderSaude } from './http';

const PORTA = Number(process.env.PORTA ?? 3003);

const notificacoesEnviadas = new Counter({
  name: 'cinebridge_notificacoes_total',
  help: 'Notificacoes enviadas por canal e resultado da entrega',
  labelNames: ['canal', 'resultado'],
});

function monitorar(canal: string, notificador: Observador): Observador {
  return {
    atualizar(evento) {
      try {
        notificador.atualizar(evento);
        notificacoesEnviadas.inc({ canal, resultado: 'entregue' });
      } catch (erro) {
        notificacoesEnviadas.inc({ canal, resultado: 'falhou' });
        log.error({ canal, tipo: evento.tipo }, `falha ao entregar pelo canal ${canal}: ${(erro as Error).message}`);
      }
    },
  };
}

const banco = criarBanco();
await banco.query(`
  create table if not exists notificacoes (
    id serial primary key,
    tipo text not null,
    projeto_id text not null,
    origem text not null,
    enviada_em timestamp not null default now()
  )
`);

const central = new CentralNotificacoes();
central.adicionarObservador(monitorar('email', new NotificadorEmail()));
central.adicionarObservador(monitorar('interno', new NotificadorInterno()));

const canal = await conectarRabbit();
await ouvirGovernanca(canal);

await consumir(canal, FILA_EVENTOS_PROJETOS, async (mensagem) => {
  try {
    const dados = JSON.parse(mensagem.content.toString());
    const evento = new EventoRecomendacao(dados.tipo, new Map([['projetoId', dados.projetoId]]), dados.origem);
    central.notificarObservadores(evento);

    await banco.query(
      'insert into notificacoes (tipo, projeto_id, origem) values ($1, $2, $3)',
      [dados.tipo, dados.projetoId, dados.origem],
    );
    canal.ack(mensagem);
  } catch (erro) {
    log.error(`erro ao tratar o evento: ${(erro as Error).message}`);
    canal.nack(mensagem, false, false);
  }
});

const servidor = criarServidor(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    await responderSaude(res, banco, canal);
    return;
  }
  responder(res, 404, { erro: 'use GET /health' });
});

servidor.listen(PORTA, () => log.info(`cinebridge-notificacoes em http://localhost:${PORTA}`));
