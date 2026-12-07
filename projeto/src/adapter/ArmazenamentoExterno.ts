import type { File } from './File';

export class ArmazenamentoExterno {
  private arquivos = new Map<string, File>();

  constructor(private provedor: string) {}

  upload(arquivo: File): string {
    const id = `${this.provedor}-${this.arquivos.size + 1}`;
    this.arquivos.set(id, arquivo);
    return id;
  }

  download(id: string): File {
    const arquivo = this.arquivos.get(id);
    if (!arquivo) {
      throw new Error(`Arquivo ${id} nao encontrado no ${this.provedor}`);
    }
    return arquivo;
  }

  listar(pasta: string): string[] {
    return [...this.arquivos]
      .filter(([, arquivo]) => arquivo.nome.startsWith(pasta))
      .map(([id]) => id);
  }
}
