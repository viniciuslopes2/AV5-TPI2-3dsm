import { Papel } from './Papel';
import { Projeto, pacotePadrao } from './Projeto';
import type { ServicoProjeto } from '../composite/ServicoProjeto';

export class ProjetoDocumentario extends Projeto {
  constructor(
    id: string,
    duracao: number,
    orcamento: number,
    prazo: Date,
    private _tema: string,
    private _entrevistados: string[],
    servicoPrincipal: ServicoProjeto = pacotePadrao('documentario', [
      Papel.DIRETOR,
      Papel.DIRETOR_FOTOGRAFIA,
      Papel.SONOPLASTA,
      Papel.EDITOR,
      Papel.ROTEIRISTA,
    ]),
  ) {
    super(id, 'documentario', duracao, orcamento, prazo, servicoPrincipal);
  }

  get tema(): string {
    return this._tema;
  }

  get entrevistados(): string[] {
    return this._entrevistados;
  }

  ajustar(dados: any): void {
    super.ajustar(dados);
    this._tema = dados.tema ?? this._tema;
    this._entrevistados = dados.entrevistados ? [...dados.entrevistados] : this._entrevistados;
  }

  clonar(): ProjetoDocumentario {
    const copia = new ProjetoDocumentario(
      this.id,
      this.duracao,
      this.orcamento,
      new Date(this.prazo),
      this._tema,
      [...this._entrevistados],
      this.servicoPrincipal.clonar(),
    );
    this.copiarAgregados(copia);
    return copia;
  }
}
