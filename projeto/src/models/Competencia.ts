export class Competencia {
  constructor(
    private _nome: string,
    private _nivel: number,
  ) {}

  get nome(): string {
    return this._nome;
  }

  get nivel(): number {
    return this._nivel;
  }
}
