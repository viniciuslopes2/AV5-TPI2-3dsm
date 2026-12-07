import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Competencia } from '../models/Competencia';
import { Profissional } from '../models/Profissional';
import { Projeto } from '../models/Projeto';
import { FabricaDocumentario } from '../factory/FabricaDocumentario';
import { AdaptadorLocal } from '../adapter/AdaptadorLocal';
import { AdaptadorPagSeguro } from '../adapter/AdaptadorPagSeguro';
import { AdaptadorInterno } from '../adapter/AdaptadorInterno';
import { AuditoriaRecomendacao } from './AuditoriaRecomendacao';
import { SistemaRecomendacao } from './SistemaRecomendacao';
import { CentralNotificacoes } from './CentralNotificacoes';
import { EventoRecomendacao } from './EventoRecomendacao';
import { NotificadorEmail } from './NotificadorEmail';
import { NotificadorInterno } from './NotificadorInterno';

test('observadores reagem de forma independente ao mesmo evento', (t) => {
  t.mock.method(console, 'log', () => {});
  const disponibilidade = { inicio: new Date('2026-01-01'), fim: new Date('2026-12-31') };
  const profissional = new Profissional('prof-1', 'Ana', [new Competencia('fotografia', 4)], disponibilidade, 2000);
  const projeto = new Projeto('p1', 'documentario', 30, 5000, new Date('2026-06-01'));
  const sistema = new SistemaRecomendacao(new Map([['documentario', new FabricaDocumentario()]]));
  sistema.configurarAdaptadores(new AdaptadorLocal(), new AdaptadorPagSeguro(), new AdaptadorInterno([profissional]));

  const auditoria = new AuditoriaRecomendacao();
  let notificacoesRecebidas = 0;
  sistema.adicionarObservador(auditoria);
  sistema.adicionarObservador({
    atualizar: () => {
      notificacoesRecebidas += 1;
    },
  });

  sistema.executarRecomendacao(projeto);

  assert.equal(auditoria.registros.length, 1);
  assert.equal(notificacoesRecebidas, 1);
});

test('a central de notificacoes repassa o evento vindo da fila para todos os observadores', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  const central = new CentralNotificacoes();
  const auditoria = new AuditoriaRecomendacao();
  central.adicionarObservador(new NotificadorEmail());
  central.adicionarObservador(new NotificadorInterno());
  central.adicionarObservador(auditoria);

  const evento = new EventoRecomendacao('PROJETO_CRIADO', new Map([['projetoId', 'doc-1']]), 'cinebridge-projetos');
  central.notificarObservadores(evento);

  const mensagens = log.mock.calls.map((chamada) => String(chamada.arguments[0]));
  assert.deepEqual(mensagens, [
    '[email] evento PROJETO_CRIADO recebido de cinebridge-projetos',
    '[mensagem interna] evento PROJETO_CRIADO recebido de cinebridge-projetos',
  ]);
  assert.equal(auditoria.registros[0], evento);
});
