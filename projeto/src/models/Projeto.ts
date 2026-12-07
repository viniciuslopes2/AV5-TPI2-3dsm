import { Papel } from './Papel';
import type { Profissional } from './Profissional';
import type { Equipe } from './Equipe';
import type { VisitanteProjeto } from '../visitor/VisitanteProjeto';
import type { FabricaProjeto } from '../factory/FabricaProjeto';
import type { ServicoProjeto } from '../composite/ServicoProjeto';
import { ServicoAtomico } from '../composite/ServicoAtomico';
import { PacoteServico } from '../composite/PacoteServico';

const CUSTO_PADRAO = 1000;
const PRAZO_PADRAO_EM_DIAS = 10;

export function pacotePadrao(nome: string, papeis: Papel[]): ServicoProjeto {
  const pacote = new PacoteServico(nome);
  for (const papel of papeis) {
    pacote.adicionar(new ServicoAtomico(papel.toLowerCase(), papel, CUSTO_PADRAO, PRAZO_PADRAO_EM_DIAS));
  }
  return pacote;
}

function papeisDoServico(servico: ServicoProjeto): Papel[] {
  if (servico instanceof ServicoAtomico) {
    return [servico.papel];
  }
  return servico.listarSubservicos().flatMap(papeisDoServico);
}

export class Projeto {
  private _equipe: Equipe | undefined;
  private _fabrica: FabricaProjeto | undefined;

  constructor(
    private _id: string,
    private _genero: string,
    private _duracao: number,
    private _orcamento: number,
    private _prazo: Date,
    private _servicoPrincipal: ServicoProjeto = pacotePadrao('servicos gerais', Object.values(Papel)),
  ) {}

  get id(): string {
    return this._id;
  }

  get genero(): string {
    return this._genero;
  }

  get duracao(): number {
    return this._duracao;
  }

  get orcamento(): number {
    return this._orcamento;
  }

  get prazo(): Date {
    return this._prazo;
  }

  get servicoPrincipal(): ServicoProjeto {
    return this._servicoPrincipal;
  }

  get papeis(): Papel[] {
    return [...new Set(papeisDoServico(this._servicoPrincipal))];
  }

  get equipe(): Equipe | undefined {
    return this._equipe;
  }

  get fabrica(): FabricaProjeto | undefined {
    return this._fabrica;
  }

  calcularCustoTotal(): number {
    return this._servicoPrincipal.calcularCusto();
  }

  validarEstrutura(): boolean {
    return this._servicoPrincipal.validar();
  }

  definirEquipe(equipe: Equipe): void {
    this._equipe = equipe;
  }

  definirFabrica(fabrica: FabricaProjeto): void {
    this._fabrica = fabrica;
  }

  aceitarRecomendacao(papel: Papel, profissional: Profissional): void {
    this._equipe?.membros.find((m) => m.papel === papel)?.confirmar();
  }

  substituirMembro(papel: Papel, profissional: Profissional): void {
    this._equipe?.membros.find((m) => m.papel === papel)?.trocarProfissional(profissional);
  }

  solicitarReavaliacao(): void {
    this._equipe = undefined;
  }

  aceitar(visitante: VisitanteProjeto): any {
    return visitante.visitarProjeto(this);
  }

  ajustar(dados: any): void {
    this._id = dados.id ?? this._id;
    this._duracao = dados.duracao ?? this._duracao;
    this._orcamento = dados.orcamento ?? this._orcamento;
    this._prazo = dados.prazo ? new Date(dados.prazo) : this._prazo;
    this._servicoPrincipal = dados.servicoPrincipal ?? this._servicoPrincipal;
  }

  clonar(): Projeto {
    const copia = new Projeto(this._id, this._genero, this._duracao, this._orcamento, new Date(this._prazo), this._servicoPrincipal.clonar());
    this.copiarAgregados(copia);
    return copia;
  }

  protected copiarAgregados(copia: Projeto): void {
    copia._equipe = this._equipe?.clonar();
    copia._fabrica = this._fabrica;
  }
}
