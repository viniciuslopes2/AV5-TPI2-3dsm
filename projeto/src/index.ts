import { Competencia } from './models/Competencia';
import { Avaliacao } from './models/Avaliacao';
import { Profissional } from './models/Profissional';
import { ProjetoDocumentario } from './models/ProjetoDocumentario';
import type { FabricaProjeto } from './factory/FabricaProjeto';
import { FabricaDocumentario } from './factory/FabricaDocumentario';
import { FabricaAnimacao } from './factory/FabricaAnimacao';
import { FabricaPublicitario } from './factory/FabricaPublicitario';
import { SimilaridadeCosseno } from './strategy/SimilaridadeCosseno';
import { FiltragemColaborativa } from './strategy/FiltragemColaborativa';
import { RegrasOrcamento } from './strategy/RegrasOrcamento';
import { SistemaRecomendacao } from './observer/SistemaRecomendacao';
import { NotificadorEmail } from './observer/NotificadorEmail';
import { NotificadorInterno } from './observer/NotificadorInterno';
import { AuditoriaRecomendacao } from './observer/AuditoriaRecomendacao';
import { ValidadorConsistencia } from './visitor/ValidadorConsistencia';
import { CalculadorCompatibilidade } from './visitor/CalculadorCompatibilidade';
import { GeradorRelatorio } from './visitor/GeradorRelatorio';
import { Papel } from './models/Papel';
import { Projeto } from './models/Projeto';
import { AdaptadorLocal } from './adapter/AdaptadorLocal';
import { AdaptadorS3 } from './adapter/AdaptadorS3';
import { AdaptadorGoogleCloud } from './adapter/AdaptadorGoogleCloud';
import { AdaptadorPagSeguro } from './adapter/AdaptadorPagSeguro';
import { AdaptadorStripe } from './adapter/AdaptadorStripe';
import { AdaptadorPayPal } from './adapter/AdaptadorPayPal';
import { AdaptadorInterno } from './adapter/AdaptadorInterno';
import { AdaptadorLinkedIn } from './adapter/AdaptadorLinkedIn';
import { ApiProfissionalExterna } from './adapter/ApiProfissionalExterna';
import { ServicoAtomico } from './composite/ServicoAtomico';
import { PacoteServico } from './composite/PacoteServico';
import { RecomendadorBase } from './strategy/RecomendadorBase';
import { CacheDecorator } from './decorator/CacheDecorator';
import { AuditoriaDecorator } from './decorator/AuditoriaDecorator';
import { CompressaoDecorator } from './decorator/CompressaoDecorator';
import { montarRecomendador } from './decorator/montarRecomendador';

const disponibilidadeAnual = {
  inicio: new Date('2026-01-01'),
  fim: new Date('2026-12-31'),
};

const ana = new Profissional(
  'prof-1',
  'Ana Souza',
  [new Competencia('fotografia', 5), new Competencia('edicao', 4)],
  disponibilidadeAnual,
  3000,
);
ana.receberAvaliacao(new Avaliacao(5, 'excelente', new Date('2025-01-01')));

const bruno = new Profissional(
  'prof-2',
  'Bruno Lima',
  [new Competencia('fotografia', 2), new Competencia('edicao', 2)],
  disponibilidadeAnual,
  1200,
);
bruno.receberAvaliacao(new Avaliacao(3, 'regular', new Date('2025-01-01')));

const carla = new Profissional(
  'prof-3',
  'Carla Reis',
  [new Competencia('fotografia', 4), new Competencia('edicao', 5)],
  disponibilidadeAnual,
  1800,
);
carla.receberAvaliacao(new Avaliacao(4, 'boa', new Date('2025-01-01')));

const diego = new Profissional(
  'prof-4',
  'Diego Alves',
  [new Competencia('modelagem 3d', 5), new Competencia('edicao', 3)],
  disponibilidadeAnual,
  2500,
);
diego.receberAvaliacao(new Avaliacao(4, 'bom', new Date('2025-01-01')));

const profissionais = [ana, bruno, carla, diego];
const fabricas = new Map<string, FabricaProjeto>([
  ['documentario', new FabricaDocumentario()],
  ['animacao', new FabricaAnimacao()],
  ['publicitario', new FabricaPublicitario()],
]);

const sistema = new SistemaRecomendacao(fabricas);
sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));
sistema.adicionarObservador(new NotificadorEmail());
sistema.adicionarObservador(new NotificadorInterno());
const auditoria = new AuditoriaRecomendacao();
sistema.adicionarObservador(auditoria);

const projeto = new ProjetoDocumentario('proj-1', 40, 5000, new Date('2026-06-01'), 'rios urbanos', ['Maria', 'Joao']);

console.log('--- estrategia: similaridade de cosseno ---');
sistema.definirEstrategia(new SimilaridadeCosseno());
const equipeCosseno = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeCosseno.membros[0]?.profissional.nome);

console.log('--- estrategia: filtragem colaborativa ---');
sistema.definirEstrategia(new FiltragemColaborativa());
const equipeColaborativa = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeColaborativa.membros[0]?.profissional.nome);

console.log('--- estrategia: regras de orcamento ---');
sistema.definirEstrategia(new RegrasOrcamento());
const equipeOrcamento = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeOrcamento.membros[0]?.profissional.nome);

console.log('--- auditoria acumulada ---');
console.log('total de eventos registrados:', auditoria.registros.length);

console.log('--- visitantes sobre a mesma estrutura de dados ---');
console.log('consistencia do projeto:', projeto.aceitar(new ValidadorConsistencia()));
console.log('compatibilidade da equipe:', projeto.aceitar(new CalculadorCompatibilidade()));
console.log(projeto.aceitar(new GeradorRelatorio()));
console.log(ana.aceitar(new GeradorRelatorio()));

console.log('--- prototype: clonando o projeto de documentario ---');
const continuacao = projeto.clonar();
continuacao.ajustar({ id: 'proj-2', tema: 'rios urbanos parte 2' });
continuacao.entrevistados.push('Pedro');
console.log(`original: ${projeto.id}, ${projeto.tema}, entrevistados: ${projeto.entrevistados.join(', ')}`);
console.log(`clone:    ${continuacao.id}, ${continuacao.tema}, entrevistados: ${continuacao.entrevistados.join(', ')}`);

console.log('--- abstract factory: cada tipo de projeto com a sua fabrica ---');
sistema.definirEstrategia(undefined);
const solicitacoes = [
  { id: 'doc-1', genero: 'documentario', duracao: 40, orcamento: 5000, prazo: '2026-06-01', tema: 'cultura caipira' },
  { id: 'ani-1', genero: 'animacao', duracao: 12, orcamento: 15000, prazo: '2026-06-01', tecnica: 'stop motion' },
  { id: 'pub-1', genero: 'publicitario', duracao: 1, orcamento: 8000, prazo: '2026-06-01', cliente: 'Padaria Central' },
];
for (const solicitacao of solicitacoes) {
  const equipe = sistema.solicitarRecomendacao(solicitacao);
  console.log(`${solicitacao.genero} -> vencedor: ${equipe.membros[0]?.profissional.nome}`);
}

console.log('--- adapter: S3 + Stripe + cadastro interno ---');
const s3 = new AdaptadorS3();
const stripe = new AdaptadorStripe();
sistema.configurarAdaptadores(s3, stripe, new AdaptadorInterno(profissionais));
const equipeInterna = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeInterna.membros[0]?.profissional.nome);
console.log('relatorios no S3:', s3.listarArquivos('relatorios/'));
console.log('sinal na Stripe:', stripe.verificarPagamento('stripe-1'));

console.log('--- adapter: Google Cloud + PayPal + LinkedIn, sem mudar o sistema ---');
const googleCloud = new AdaptadorGoogleCloud();
const payPal = new AdaptadorPayPal();
const apiLinkedIn = new ApiProfissionalExterna([
  {
    id: 'li-1',
    nomeCompleto: 'Helena Prado',
    habilidades: [{ nome: 'fotografia', nivel: 5 }, { nome: 'edicao', nivel: 5 }],
    valorMedio: 2800,
    agenda: { de: '2026-01-01', ate: '2026-12-31' },
    notas: [5],
  },
]);
sistema.configurarAdaptadores(googleCloud, payPal, new AdaptadorLinkedIn(apiLinkedIn));
const equipeLinkedIn = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeLinkedIn.membros[0]?.profissional.nome);
console.log('relatorios no Google Cloud:', googleCloud.listarArquivos('relatorios/'));
console.log('sinal no PayPal:', payPal.verificarPagamento('paypal-1'));

console.log('--- composite: pacote de servicos com subpacotes ---');
const audio = new PacoteServico('audio');
audio.adicionar(new ServicoAtomico('mixagem', Papel.SONOPLASTA, 1200, 5));

const posProducao = new PacoteServico('pos-producao');
posProducao.adicionar(new ServicoAtomico('edicao', Papel.EDITOR, 2000, 10));
posProducao.adicionar(new ServicoAtomico('efeitos visuais', Papel.EFEITOS_VISUAIS, 3000, 15));
posProducao.adicionar(audio);

const pacoteCompleto = new PacoteServico('curta completo');
pacoteCompleto.adicionar(new ServicoAtomico('direcao', Papel.DIRETOR, 4000, 30));
pacoteCompleto.adicionar(posProducao);

const curta = new Projeto('curta-1', 'ficcao', 15, 20000, new Date('2026-09-01'), pacoteCompleto);
console.log(`custo total: R$${curta.calcularCustoTotal()}`);
console.log(`prazo total: ${pacoteCompleto.obterPrazo()} dias`);
console.log('papeis:', curta.papeis.join(', '));
console.log('estrutura valida:', curta.validarEstrutura());

console.log('--- decorator: cache, depois auditoria, depois compressao ---');
sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno(profissionais));
const compressao = new CompressaoDecorator(new AuditoriaDecorator(new CacheDecorator(new RecomendadorBase())));
sistema.definirEstrategia(compressao);
sistema.executarRecomendacao(projeto);
sistema.executarRecomendacao(projeto);
console.log(`dados da recomendacao: ${compressao.tamanhoOriginal} bytes -> ${compressao.tamanhoComprimido} bytes comprimidos`);

console.log('--- decorator: pilha montada pelas preferencias do produtor ---');
const preferenciasDoProdutor = { decoradores: ['auditoria', 'cache'] };
sistema.definirEstrategia(montarRecomendador(new RecomendadorBase(), preferenciasDoProdutor.decoradores));
const equipeDecorada = sistema.executarRecomendacao(projeto);
console.log('vencedor:', equipeDecorada.membros[0]?.profissional.nome);
