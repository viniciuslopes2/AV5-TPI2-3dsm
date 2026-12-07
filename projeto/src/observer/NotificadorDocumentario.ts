import type { EventoRecomendacao } from './EventoRecomendacao';
import type { Observador } from './Observador';

export class NotificadorDocumentario implements Observador {
  atualizar(evento: EventoRecomendacao): void {
    console.log(`[documentario] equipe pronta para as gravacoes e entrevistas (${evento.tipo})`);
  }
}
