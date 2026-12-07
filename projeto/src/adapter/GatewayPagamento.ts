import { Transacao } from './Transacao';

export class GatewayPagamento {
  private transacoes = new Map<string, Transacao>();

  constructor(private nome: string) {}

  processarPagamento(valor: number, dados: any): Transacao {
    const transacao = new Transacao(`${this.nome}-${this.transacoes.size + 1}`, valor, dados, 'APROVADO');
    this.transacoes.set(transacao.codigo, transacao);
    return transacao;
  }

  estornarPagamento(id: string): boolean {
    const transacao = this.transacoes.get(id);
    if (!transacao || transacao.status === 'ESTORNADO') {
      return false;
    }
    transacao.status = 'ESTORNADO';
    return true;
  }

  consultarStatus(id: string): string {
    return this.transacoes.get(id)?.status ?? 'NAO_ENCONTRADO';
  }
}
