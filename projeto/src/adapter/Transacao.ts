export class Transacao {
  constructor(
    readonly codigo: string,
    readonly valor: number,
    readonly dados: any,
    public status: string,
  ) {}
}
