import type { EventoRecomendacao } from './EventoRecomendacao';
import type { Observador } from './Observador';

export class NotificadorAnimacao implements Observador {
  atualizar(evento: EventoRecomendacao): void {
    console.log(`[animacao] equipe pronta para modelagem e renderizacao (${evento.tipo})`);
  }
}
