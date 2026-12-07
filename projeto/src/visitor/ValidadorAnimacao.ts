import type { Projeto } from '../models/Projeto';
import type { Profissional } from '../models/Profissional';
import { nivelNaCompetencia } from '../strategy/RecomendacaoStrategy';
import type { VisitanteProjeto } from './VisitanteProjeto';

export class ValidadorAnimacao implements VisitanteProjeto {
  visitarProjeto(projeto: Projeto): boolean {
    return projeto.orcamento >= 8000;
  }

  visitarProfissional(profissional: Profissional): boolean {
    return nivelNaCompetencia(profissional, 'modelagem 3d') > 0;
  }
}
