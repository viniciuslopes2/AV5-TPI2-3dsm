import type { Projeto } from '../models/Projeto';
import { ProjetoAnimacao } from '../models/ProjetoAnimacao';
import type { VisitanteProjeto } from '../visitor/VisitanteProjeto';
import { ValidadorAnimacao } from '../visitor/ValidadorAnimacao';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { RecomendadorAnimacao } from '../strategy/RecomendadorAnimacao';
import type { Observador } from '../observer/Observador';
import { NotificadorAnimacao } from '../observer/NotificadorAnimacao';
import type { FabricaProjeto } from './FabricaProjeto';

export class FabricaAnimacao implements FabricaProjeto {
  private prototipo = new ProjetoAnimacao('modelo-animacao', 10, 0, new Date(), '3D', ['Blender']);

  criarProjeto(dados: any): Projeto {
    const projeto = this.prototipo.clonar();
    projeto.ajustar(dados);
    projeto.definirFabrica(this);
    return projeto;
  }

  criarValidador(): VisitanteProjeto {
    return new ValidadorAnimacao();
  }

  criarRecomendador(): RecomendacaoStrategy {
    return new RecomendadorAnimacao();
  }

  criarNotificador(): Observador {
    return new NotificadorAnimacao();
  }
}
