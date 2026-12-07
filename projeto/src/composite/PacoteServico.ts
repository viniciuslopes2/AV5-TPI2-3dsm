import type { ServicoProjeto } from './ServicoProjeto';

export class PacoteServico implements ServicoProjeto {
  private servicos: ServicoProjeto[] = [];

  constructor(private _nome: string) {}

  get nome(): string {
    return this._nome;
  }

  adicionar(servico: ServicoProjeto): void {
    this.servicos.push(servico);
  }

  remover(servico: ServicoProjeto): void {
    const posicao = this.servicos.indexOf(servico);
    if (posicao >= 0) {
      this.servicos.splice(posicao, 1);
    }
  }

  calcularCusto(): number {
    return this.servicos.reduce((total, servico) => total + servico.calcularCusto(), 0);
  }

  listarSubservicos(): ServicoProjeto[] {
    return [...this.servicos];
  }

  obterPrazo(): number {
    return this.servicos.reduce((total, servico) => total + servico.obterPrazo(), 0);
  }

  validar(): boolean {
    return this.servicos.length > 0 && this.servicos.every((servico) => servico.validar());
  }

  clonar(): PacoteServico {
    const copia = new PacoteServico(this._nome);
    for (const servico of this.servicos) {
      copia.adicionar(servico.clonar());
    }
    return copia;
  }
}
