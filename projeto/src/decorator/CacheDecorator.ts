import type { Papel } from '../models/Papel';
import type { Profissional } from '../models/Profissional';
import type { Projeto } from '../models/Projeto';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { RecomendacaoDecorator } from './RecomendacaoDecorator';

interface ItemCache {
  resultado: Map<Papel, Profissional[]>;
  criadoEm: number;
}

export class CacheDecorator extends RecomendacaoDecorator {
  private itens = new Map<string, ItemCache>();
  private _acertos = 0;
  private _falhas = 0;

  constructor(
    recomendador: RecomendacaoStrategy,
    private _validadeEmMs: number = 60_000,
  ) {
    super(recomendador);
  }

  get acertos(): number {
    return this._acertos;
  }

  get falhas(): number {
    return this._falhas;
  }

  get validadeEmMs(): number {
    return this._validadeEmMs;
  }

  alterarValidade(validadeEmMs: number): void {
    this._validadeEmMs = validadeEmMs;
  }

  recomendar(projeto: Projeto, profissionais: Profissional[]): Map<Papel, Profissional[]> {
    const chave = `${projeto.id}:${profissionais.map((p) => p.id).join(',')}`;
    const item = this.itens.get(chave);
    if (item && Date.now() - item.criadoEm < this._validadeEmMs) {
      this._acertos += 1;
      return item.resultado;
    }

    this._falhas += 1;
    const resultado = this.recomendador.recomendar(projeto, profissionais);
    this.itens.set(chave, { resultado, criadoEm: Date.now() });
    return resultado;
  }
}
