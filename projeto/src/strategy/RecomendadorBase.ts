import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import { rankingParaOsPapeisDoProjeto, type RecomendacaoStrategy } from './RecomendacaoStrategy';
import { calcularSimilaridade } from './SimilaridadeCosseno';

export class RecomendadorBase implements RecomendacaoStrategy {
  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const ranking = [...profissionais].sort(
      (a, b) => calcularSimilaridade(b) - calcularSimilaridade(a),
    );
    return rankingParaOsPapeisDoProjeto(projeto, ranking);
  }
}
