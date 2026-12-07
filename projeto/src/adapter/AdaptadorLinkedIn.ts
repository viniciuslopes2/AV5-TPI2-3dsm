import type { Profissional } from '../models/Profissional';
import { perfilParaProfissional, type AdaptadorProfissional } from './AdaptadorProfissional';
import type { ApiProfissionalExterna } from './ApiProfissionalExterna';

export class AdaptadorLinkedIn implements AdaptadorProfissional {
  constructor(private linkedIn: ApiProfissionalExterna) {}

  listarProfissionais(criterios: any): Profissional[] {
    return this.linkedIn.buscarProfissionais({ habilidade: criterios?.competencia }).map(perfilParaProfissional);
  }

  detalharProfissional(id: string): Profissional {
    return perfilParaProfissional(this.linkedIn.obterPerfil(id));
  }

  registrarAvaliacao(id: string, avaliacao: any): void {
    this.linkedIn.avaliarProfissional(id, avaliacao.nota);
  }
}
