import { Papel } from './Papel';
import { Projeto, pacotePadrao } from './Projeto';
import type { ServicoProjeto } from '../composite/ServicoProjeto';

export class ProjetoPublicitario extends Projeto {
  constructor(
    id: string,
    duracao: number,
    orcamento: number,
    prazo: Date,
    private _cliente: string,
    private _canais: string[],
    servicoPrincipal: ServicoProjeto = pacotePadrao('publicitario', [
      Papel.DIRETOR,
      Papel.DIRETOR_FOTOGRAFIA,
      Papel.EDITOR,
      Papel.EFEITOS_VISUAIS,
    ]),
  ) {
    super(id, 'publicitario', duracao, orcamento, prazo, servicoPrincipal);
  }

  get cliente(): string {
    return this._cliente;
  }

  get canais(): string[] {
    return this._canais;
  }

  ajustar(dados: any): void {
    super.ajustar(dados);
    this._cliente = dados.cliente ?? this._cliente;
    this._canais = dados.canais ? [...dados.canais] : this._canais;
  }

  clonar(): ProjetoPublicitario {
    const copia = new ProjetoPublicitario(
      this.id,
      this.duracao,
      this.orcamento,
      new Date(this.prazo),
      this._cliente,
      [...this._canais],
      this.servicoPrincipal.clonar(),
    );
    this.copiarAgregados(copia);
    return copia;
  }
}
