import { Papel } from '../models/Papel';
import type { ServicoProjeto } from './ServicoProjeto';

export class ServicoAtomico implements ServicoProjeto {
  constructor(
    private _nome: string,
    private _papel: Papel,
    private custo: number,
    private prazoEmDias: number,
  ) {}

  get nome(): string {
    return this._nome;
  }

  get papel(): Papel {
    return this._papel;
  }

  calcularCusto(): number {
    return this.custo;
  }

  listarSubservicos(): ServicoProjeto[] {
    return [];
  }

  obterPrazo(): number {
    return this.prazoEmDias;
  }

  validar(): boolean {
    const papelValido = Object.values(Papel).includes(this._papel);
    return papelValido && this.custo >= 0 && this.prazoEmDias > 0;
  }

  clonar(): ServicoAtomico {
    return new ServicoAtomico(this._nome, this._papel, this.custo, this.prazoEmDias);
  }
}
