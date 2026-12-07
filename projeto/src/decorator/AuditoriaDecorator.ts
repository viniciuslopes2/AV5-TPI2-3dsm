import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import { RecomendacaoDecorator } from './RecomendacaoDecorator';

export interface RegistroAuditoria {
  projetoId: string;
  data: Date;
  tempoEmMs: number;
}

export class AuditoriaDecorator extends RecomendacaoDecorator {
  readonly registros: RegistroAuditoria[] = [];

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const inicio = performance.now();
    const resultado = this.recomendador.recomendar(projeto, profissionais);
    const tempoEmMs = performance.now() - inicio;

    this.registros.push({ projetoId: projeto.id, data: new Date(), tempoEmMs });
    console.log(`[auditoria] recomendacao do projeto ${projeto.id} em ${tempoEmMs.toFixed(2)} ms`);
    return resultado;
  }
}
