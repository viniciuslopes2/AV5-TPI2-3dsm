import type { Projeto } from '../models/Projeto';
import type { VisitanteProjeto } from '../visitor/VisitanteProjeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import type { Observador } from '../observer/Observador';

export interface FabricaProjeto {
  criarProjeto(dados: any): Projeto;
  criarValidador(): VisitanteProjeto;
  criarRecomendador(): RecomendacaoStrategy;
  criarNotificador(): Observador;
}
