import { gzipSync } from 'node:zlib';
import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import { RecomendacaoDecorator } from './RecomendacaoDecorator';

export class CompressaoDecorator extends RecomendacaoDecorator {
  private _dadosComprimidos = Buffer.alloc(0);
  private _tamanhoOriginal = 0;

  get dadosComprimidos(): Buffer {
    return this._dadosComprimidos;
  }

  get tamanhoOriginal(): number {
    return this._tamanhoOriginal;
  }

  get tamanhoComprimido(): number {
    return this._dadosComprimidos.length;
  }

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const resultado = this.recomendador.recomendar(projeto, profissionais);

    const dados = [...resultado].map(([papel, candidatos]) => ({
      papel,
      candidatos: candidatos.map((p) => ({ id: p.id, nome: p.nome, precoMedio: p.precoMedio })),
    }));
    const json = JSON.stringify(dados);

    this._tamanhoOriginal = Buffer.byteLength(json);
    this._dadosComprimidos = gzipSync(json);
    return resultado;
  }
}
