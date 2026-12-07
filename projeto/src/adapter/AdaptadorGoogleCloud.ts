import type { AdaptadorArmazenamento } from './AdaptadorArmazenamento';
import { ArmazenamentoExterno } from './ArmazenamentoExterno';
import { File } from './File';

export class AdaptadorGoogleCloud implements AdaptadorArmazenamento {
  constructor(
    private bucket: string = 'cinebridge',
    private googleCloud: ArmazenamentoExterno = new ArmazenamentoExterno('gcs'),
  ) {}

  salvarArquivo(conteudo: Buffer, metadados: any): string {
    const arquivo = new File(`${this.bucket}/${metadados.nome}`, conteudo.toString('base64'));
    return this.googleCloud.upload(arquivo);
  }

  recuperarArquivo(id: string): Buffer {
    return Buffer.from(this.googleCloud.download(id).conteudoBase64, 'base64');
  }

  listarArquivos(prefixo: string): string[] {
    return this.googleCloud.listar(`${this.bucket}/${prefixo}`);
  }
}
