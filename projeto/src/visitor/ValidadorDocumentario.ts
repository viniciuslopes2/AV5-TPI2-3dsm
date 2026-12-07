import type { Projeto } from '../models/Projeto';
import type { Profissional } from '../models/Profissional';
import { nivelNaCompetencia } from '../strategy/RecomendacaoStrategy';
import type { VisitanteProjeto } from './VisitanteProjeto';

export class ValidadorDocumentario implements VisitanteProjeto {
  visitarProjeto(projeto: Projeto): boolean {
    return projeto.duracao >= 20;
  }

  visitarProfissional(profissional: Profissional): boolean {
    return nivelNaCompetencia(profissional, 'fotografia') > 0;
  }
}
