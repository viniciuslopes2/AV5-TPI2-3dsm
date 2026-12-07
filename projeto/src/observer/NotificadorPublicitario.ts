import type { EventoRecomendacao } from './EventoRecomendacao';
import type { Observador } from './Observador';

export class NotificadorPublicitario implements Observador {
  atualizar(evento: EventoRecomendacao): void {
    console.log(`[publicitario] equipe pronta para a campanha do cliente (${evento.tipo})`);
  }
}
