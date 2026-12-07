import type { MembroEquipe } from './MembroEquipe';

export class Equipe {
  readonly membros: MembroEquipe[] = [];

  constructor(
    private _id: string,
    private dataFormacao: Date,
    private status: string,
  ) {}

  get id(): string {
    return this._id;
  }

  adicionarMembro(membro: MembroEquipe): void {
    this.membros.push(membro);
  }

  clonar(): Equipe {
    const copia = new Equipe(this._id, new Date(this.dataFormacao), this.status);
    for (const membro of this.membros) {
      copia.adicionarMembro(membro.clonar());
    }
    return copia;
  }
}
