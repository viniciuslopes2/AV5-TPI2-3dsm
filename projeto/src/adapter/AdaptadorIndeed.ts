import type { Profissional } from '../models/Profissional';
import { perfilParaProfissional, type AdaptadorProfissional } from './AdaptadorProfissional';
import type { ApiProfissionalExterna } from './ApiProfissionalExterna';

export class AdaptadorIndeed implements AdaptadorProfissional {
  constructor(private indeed: ApiProfissionalExterna) {}

  listarProfissionais(criterios: any): Profissional[] {
    return this.indeed.buscarProfissionais({ habilidade: criterios?.competencia }).map(perfilParaProfissional);
  }

  detalharProfissional(id: string): Profissional {
    return perfilParaProfissional(this.indeed.obterPerfil(id));
  }

  registrarAvaliacao(id: string, avaliacao: any): void {
    this.indeed.avaliarProfissional(id, avaliacao.nota);
  }
}
