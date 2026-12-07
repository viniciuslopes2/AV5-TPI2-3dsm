import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import { nivelNaCompetencia, rankingParaOsPapeisDoProjeto, type RecomendacaoStrategy } from './RecomendacaoStrategy';

export class RecomendadorAnimacao implements RecomendacaoStrategy {
  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const ranking = [...profissionais].sort(
      (a, b) => nivelNaCompetencia(b, 'modelagem 3d') - nivelNaCompetencia(a, 'modelagem 3d'),
    );
    return rankingParaOsPapeisDoProjeto(projeto, ranking);
  }
}
