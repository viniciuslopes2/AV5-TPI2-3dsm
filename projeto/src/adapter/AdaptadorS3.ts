import type { AdaptadorArmazenamento } from './AdaptadorArmazenamento';
import { ArmazenamentoExterno } from './ArmazenamentoExterno';
import { File } from './File';

export class AdaptadorS3 implements AdaptadorArmazenamento {
  constructor(private s3: ArmazenamentoExterno = new ArmazenamentoExterno('s3')) {}

  salvarArquivo(conteudo: Buffer, metadados: any): string {
    const arquivo = new File(metadados.nome, conteudo.toString('base64'));
    return this.s3.upload(arquivo);
  }

  recuperarArquivo(id: string): Buffer {
    return Buffer.from(this.s3.download(id).conteudoBase64, 'base64');
  }

  listarArquivos(prefixo: string): string[] {
    return this.s3.listar(prefixo);
  }
}
