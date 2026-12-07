import type { EventoRecomendacao } from './EventoRecomendacao';
import type { Observador } from './Observador';

export class CentralNotificacoes {
  private observadores: Observador[] = [];

  adicionarObservador(observador: Observador): void {
    this.observadores.push(observador);
  }

  notificarObservadores(evento: EventoRecomendacao): void {
    for (const observador of this.observadores) {
      observador.atualizar(evento);
    }
  }
}
