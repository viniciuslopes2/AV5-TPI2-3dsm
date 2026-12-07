import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { RecomendacaoDecorator } from './RecomendacaoDecorator';

export class MedicaoDecorator extends RecomendacaoDecorator {
  constructor(
    recomendador: RecomendacaoStrategy,
    private registrar: (segundos: number) => void,
  ) {
    super(recomendador);
  }

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const inicio = performance.now();
    try {
      return this.recomendador.recomendar(projeto, profissionais);
    } finally {
      this.registrar((performance.now() - inicio) / 1000);
    }
  }
}
