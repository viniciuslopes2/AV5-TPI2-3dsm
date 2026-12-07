import type { AdaptadorPagamento } from './AdaptadorPagamento';
import { GatewayPagamento } from './GatewayPagamento';

export class AdaptadorPagSeguro implements AdaptadorPagamento {
  constructor(private pagSeguro: GatewayPagamento = new GatewayPagamento('pagseguro')) {}

  efetuarPagamento(valor: number, origem: string, destino: string): string {
    return this.pagSeguro.processarPagamento(valor, { comprador: origem, vendedor: destino }).codigo;
  }

  cancelarPagamento(id: string): boolean {
    return this.pagSeguro.estornarPagamento(id);
  }

  verificarPagamento(id: string): string {
    return this.pagSeguro.consultarStatus(id);
  }
}
