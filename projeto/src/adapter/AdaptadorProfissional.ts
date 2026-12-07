import { Avaliacao } from '../models/Avaliacao';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';

export interface AdaptadorProfissional {
  listarProfissionais(criterios: any): Profissional[];
  detalharProfissional(id: string): Profissional;
  registrarAvaliacao(id: string, avaliacao: any): void;
}

export function perfilParaProfissional(perfil: any): Profissional {
  const competencias = perfil.habilidades.map((h: any) => new Competencia(h.nome, h.nivel));
  const agenda = { inicio: new Date(perfil.agenda.de), fim: new Date(perfil.agenda.ate) };
  const profissional = new Profissional(perfil.id, perfil.nomeCompleto, competencias, agenda, perfil.valorMedio);

  for (const nota of perfil.notas) {
    profissional.receberAvaliacao(new Avaliacao(nota, '', new Date()));
  }
  return profissional;
}
