import type { Projeto } from '../models/Projeto';
import { ProjetoDocumentario } from '../models/ProjetoDocumentario';
import type { VisitanteProjeto } from '../visitor/VisitanteProjeto';
import { ValidadorDocumentario } from '../visitor/ValidadorDocumentario';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { RecomendadorDocumentario } from '../strategy/RecomendadorDocumentario';
import type { Observador } from '../observer/Observador';
import { NotificadorDocumentario } from '../observer/NotificadorDocumentario';
import type { FabricaProjeto } from './FabricaProjeto';

export class FabricaDocumentario implements FabricaProjeto {
  private prototipo = new ProjetoDocumentario('modelo-documentario', 60, 0, new Date(), 'tema livre', []);

  criarProjeto(dados: any): Projeto {
    const projeto = this.prototipo.clonar();
    projeto.ajustar(dados);
    projeto.definirFabrica(this);
    return projeto;
  }

  criarValidador(): VisitanteProjeto {
    return new ValidadorDocumentario();
  }

  criarRecomendador(): RecomendacaoStrategy {
    return new RecomendadorDocumentario();
  }

  criarNotificador(): Observador {
    return new NotificadorDocumentario();
  }
}
