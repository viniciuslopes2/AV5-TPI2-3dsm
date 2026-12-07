import type { Profissional } from '../models/Profissional';
import { nivelNaCompetencia } from '../strategy/RecomendacaoStrategy';
import type { AdaptadorProfissional } from './AdaptadorProfissional';

export class AdaptadorInterno implements AdaptadorProfissional {
  constructor(private profissionais: Profissional[]) {}

  listarProfissionais(criterios: any): Profissional[] {
    if (!criterios?.competencia) {
      return this.profissionais;
    }
    return this.profissionais.filter((p) => nivelNaCompetencia(p, criterios.competencia) > 0);
  }

  detalharProfissional(id: string): Profissional {
    const profissional = this.profissionais.find((p) => p.id === id);
    if (!profissional) {
      throw new Error(`Profissional ${id} nao encontrado no cadastro interno`);
    }
    return profissional;
  }

  registrarAvaliacao(id: string, avaliacao: any): void {
    this.detalharProfissional(id).receberAvaliacao(avaliacao);
  }
}
