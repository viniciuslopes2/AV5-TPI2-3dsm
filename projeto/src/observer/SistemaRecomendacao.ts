import type { Projeto } from '../models/Projeto';
import type { Equipe } from '../models/Equipe';
import type { RecomendacaoStrategy } from '../strategy/RecomendacaoStrategy';
import type { FabricaProjeto } from '../factory/FabricaProjeto';
import type { AdaptadorArmazenamento } from '../adapter/AdaptadorArmazenamento';
import type { AdaptadorPagamento } from '../adapter/AdaptadorPagamento';
import type { AdaptadorProfissional } from '../adapter/AdaptadorProfissional';
import { OrquestradorPadrao } from '../template/OrquestradorPadrao';
import { GeradorRelatorio } from '../visitor/GeradorRelatorio';
import { EventoRecomendacao } from './EventoRecomendacao';
import type { Observador } from './Observador';

const PERCENTUAL_SINAL_DA_EQUIPE = 0.1;

export class SistemaRecomendacao {
  private observadores: Observador[] = [];
  private estrategiaAtual: RecomendacaoStrategy | undefined;
  private adaptadorArmazenamento: AdaptadorArmazenamento | undefined;
  private adaptadorPagamento: AdaptadorPagamento | undefined;
  private adaptadorProfissional: AdaptadorProfissional | undefined;

  constructor(private fabricas: Map<string, FabricaProjeto>) {}

  configurarAdaptadores(
    armazenamento: AdaptadorArmazenamento,
    pagamento: AdaptadorPagamento,
    profissional: AdaptadorProfissional,
  ): void {
    this.adaptadorArmazenamento = armazenamento;
    this.adaptadorPagamento = pagamento;
    this.adaptadorProfissional = profissional;
  }

  definirEstrategia(estrategia: RecomendacaoStrategy | undefined): void {
    this.estrategiaAtual = estrategia;
  }

  solicitarRecomendacao(dados: any): Equipe {
    const projeto = this.selecionarFabrica(dados.genero).criarProjeto(dados);
    return this.executarRecomendacao(projeto);
  }

  executarRecomendacao(projeto: Projeto): Equipe {
    if (!this.adaptadorArmazenamento || !this.adaptadorPagamento || !this.adaptadorProfissional) {
      throw new Error('Configure os adaptadores antes de executar a recomendacao');
    }

    const fabrica = projeto.fabrica ?? this.selecionarFabrica(projeto.genero);
    const profissionais = this.adaptadorProfissional.listarProfissionais({});
    const orquestrador = new OrquestradorPadrao(fabrica, profissionais);
    const equipe = orquestrador.orquestrar(projeto, this.estrategiaAtual);

    const relatorio = projeto.aceitar(new GeradorRelatorio());
    this.adaptadorArmazenamento.salvarArquivo(Buffer.from(relatorio), { nome: `relatorios/${projeto.id}.txt` });
    const sinal = projeto.calcularCustoTotal() * PERCENTUAL_SINAL_DA_EQUIPE;
    this.adaptadorPagamento.efetuarPagamento(sinal, projeto.id, equipe.id);

    const dados = new Map<string, unknown>([
      ['projetoId', projeto.id],
      ['equipeId', equipe.id],
    ]);
    const evento = new EventoRecomendacao('RECOMENDACAO_GERADA', dados, 'SistemaRecomendacao');
    fabrica.criarNotificador().atualizar(evento);
    this.notificarObservadores(evento);

    return equipe;
  }

  adicionarObservador(observador: Observador): void {
    this.observadores.push(observador);
  }

  notificarObservadores(evento: EventoRecomendacao): void {
    for (const observador of this.observadores) {
      observador.atualizar(evento);
    }
  }

  private selecionarFabrica(genero: string): FabricaProjeto {
    const fabrica = this.fabricas.get(genero);
    if (!fabrica) {
      throw new Error(`Nenhuma fabrica cadastrada para o genero ${genero}`);
    }
    return fabrica;
  }
}
