import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';

export abstract class RecomendacaoDecorator implements RecomendacaoStrategy {
  constructor(protected recomendador: RecomendacaoStrategy) {}

  abstract recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]>;
}
