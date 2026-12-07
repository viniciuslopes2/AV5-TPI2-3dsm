import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import { CacheDecorator } from './CacheDecorator';
import { AuditoriaDecorator } from './AuditoriaDecorator';
import { CompressaoDecorator } from './CompressaoDecorator';

export function montarRecomendador(base: RecomendacaoStrategy, decoradores: string[]): RecomendacaoStrategy {
  let recomendador = base;

  for (const decorador of decoradores) {
    switch (decorador) {
      case 'cache':
        recomendador = new CacheDecorator(recomendador);
        break;
      case 'auditoria':
        recomendador = new AuditoriaDecorator(recomendador);
        break;
      case 'compressao':
        recomendador = new CompressaoDecorator(recomendador);
        break;
      default:
        throw new Error(`Decorador desconhecido: ${decorador}`);
    }
  }

  return recomendador;
}
