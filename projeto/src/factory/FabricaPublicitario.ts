import type { Projeto } from '../models/Projeto';
import { ProjetoPublicitario } from '../models/ProjetoPublicitario';
import type { VisitanteProjeto } from '../visitor/VisitanteProjeto';
import { ValidadorPublicitario } from '../visitor/ValidadorPublicitario';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { RecomendadorPublicitario } from '../strategy/RecomendadorPublicitario';
import type { Observador } from '../observer/Observador';
import { NotificadorPublicitario } from '../observer/NotificadorPublicitario';
import type { FabricaProjeto } from './FabricaProjeto';

export class FabricaPublicitario implements FabricaProjeto {
  private prototipo = new ProjetoPublicitario('modelo-publicitario', 1, 0, new Date(), 'cliente a definir', ['tv', 'internet']);

  criarProjeto(dados: any): Projeto {
    const projeto = this.prototipo.clonar();
    projeto.ajustar(dados);
    projeto.definirFabrica(this);
    return projeto;
  }

  criarValidador(): VisitanteProjeto {
    return new ValidadorPublicitario();
  }

  criarRecomendador(): RecomendacaoStrategy {
    return new RecomendadorPublicitario();
  }

  criarNotificador(): Observador {
    return new NotificadorPublicitario();
  }
}
