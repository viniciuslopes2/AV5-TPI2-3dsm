import type { AdaptadorPagamento } from './AdaptadorPagamento';
import { GatewayPagamento } from './GatewayPagamento';

export class AdaptadorStripe implements AdaptadorPagamento {
  constructor(private stripe: GatewayPagamento = new GatewayPagamento('stripe')) {}

  efetuarPagamento(valor: number, origem: string, destino: string): string {
    const valorEmCentavos = Math.round(valor * 100);
    return this.stripe.processarPagamento(valorEmCentavos, { cliente: origem, contaDestino: destino }).codigo;
  }

  cancelarPagamento(id: string): boolean {
    return this.stripe.estornarPagamento(id);
  }

  verificarPagamento(id: string): string {
    return this.stripe.consultarStatus(id);
  }
}
