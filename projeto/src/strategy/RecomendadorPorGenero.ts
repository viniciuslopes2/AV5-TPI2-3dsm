import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import type { RecomendacaoStrategy } from './RecomendacaoStrategy';

export class RecomendadorPorGenero implements RecomendacaoStrategy {
  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    if (!projeto.fabrica) {
      throw new Error(`O projeto ${projeto.id} nao tem fabrica para escolher o recomendador do genero`);
    }
    return projeto.fabrica.criarRecomendador().recomendar(projeto, profissionais);
  }
}
