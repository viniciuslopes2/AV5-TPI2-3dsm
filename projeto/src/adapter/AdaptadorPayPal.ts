import type { AdaptadorPagamento } from './AdaptadorPagamento';
import { GatewayPagamento } from './GatewayPagamento';

export class AdaptadorPayPal implements AdaptadorPagamento {
  constructor(private payPal: GatewayPagamento = new GatewayPagamento('paypal')) {}

  efetuarPagamento(valor: number, origem: string, destino: string): string {
    return this.payPal.processarPagamento(valor, { remetente: origem, destinatario: destino }).codigo;
  }

  cancelarPagamento(id: string): boolean {
    return this.payPal.estornarPagamento(id);
  }

  verificarPagamento(id: string): string {
    return this.payPal.consultarStatus(id);
  }
}
