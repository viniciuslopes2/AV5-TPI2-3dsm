import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import { nivelNaCompetencia, rankingParaOsPapeisDoProjeto, type RecomendacaoStrategy } from './RecomendacaoStrategy';

export class RecomendadorDocumentario implements RecomendacaoStrategy {
  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const ranking = [...profissionais].sort(
      (a, b) => nivelNaCompetencia(b, 'fotografia') - nivelNaCompetencia(a, 'fotografia'),
    );
    return rankingParaOsPapeisDoProjeto(projeto, ranking);
  }
}
