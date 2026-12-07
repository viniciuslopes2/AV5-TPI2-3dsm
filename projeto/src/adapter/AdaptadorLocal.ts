import type { AdaptadorArmazenamento } from './AdaptadorArmazenamento';

export class AdaptadorLocal implements AdaptadorArmazenamento {
  private arquivos = new Map<string, Buffer>();

  salvarArquivo(conteudo: Buffer, metadados: any): string {
    this.arquivos.set(metadados.nome, conteudo);
    return metadados.nome;
  }

  recuperarArquivo(id: string): Buffer {
    const conteudo = this.arquivos.get(id);
    if (!conteudo) {
      throw new Error(`Arquivo ${id} nao encontrado no armazenamento local`);
    }
    return conteudo;
  }

  listarArquivos(prefixo: string): string[] {
    return [...this.arquivos.keys()].filter((nome) => nome.startsWith(prefixo));
  }
}
