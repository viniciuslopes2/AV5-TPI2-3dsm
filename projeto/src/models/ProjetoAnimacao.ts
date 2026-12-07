import { Papel } from './Papel';
import { Projeto, pacotePadrao } from './Projeto';
import type { ServicoProjeto } from '../composite/ServicoProjeto';

export class ProjetoAnimacao extends Projeto {
  constructor(
    id: string,
    duracao: number,
    orcamento: number,
    prazo: Date,
    private _tecnica: string,
    private _softwares: string[],
    servicoPrincipal: ServicoProjeto = pacotePadrao('animacao', [
      Papel.DIRETOR,
      Papel.ROTEIRISTA,
      Papel.EFEITOS_VISUAIS,
      Papel.SONOPLASTA,
      Papel.EDITOR,
    ]),
  ) {
    super(id, 'animacao', duracao, orcamento, prazo, servicoPrincipal);
  }

  get tecnica(): string {
    return this._tecnica;
  }

  get softwares(): string[] {
    return this._softwares;
  }

  ajustar(dados: any): void {
    super.ajustar(dados);
    this._tecnica = dados.tecnica ?? this._tecnica;
    this._softwares = dados.softwares ? [...dados.softwares] : this._softwares;
  }

  clonar(): ProjetoAnimacao {
    const copia = new ProjetoAnimacao(
      this.id,
      this.duracao,
      this.orcamento,
      new Date(this.prazo),
      this._tecnica,
      [...this._softwares],
      this.servicoPrincipal.clonar(),
    );
    this.copiarAgregados(copia);
    return copia;
  }
}
