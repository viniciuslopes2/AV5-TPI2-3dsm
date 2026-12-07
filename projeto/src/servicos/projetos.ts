import { Gauge } from 'prom-client';
import { criarBanco } from './banco';
import { log } from './log';
import { conectarRabbit, consumir, ouvirGovernanca, publicar, FILA_REGISTRO_PROJETOS, FILA_EVENTOS_PROJETOS } from './rabbit';
import { criarServidor, lerJson, responder, responderSaude } from './http';

const PORTA = Number(process.env.PORTA ?? 3002);

const banco = criarBanco();
await banco.query(`
  create table if not exists projetos (
    id text primary key,
    genero text not null,
    duracao double precision not null,
    orcamento double precision not null,
    prazo date not null,
    status text not null,
    equipe jsonb,
    atualizado_em timestamp not null default now()
  )
`);
await banco.query(`
  create table if not exists convites (
    projeto_id text not null references projetos (id),
    profissional text not null,
    aceito boolean not null,
    respondido_em timestamp not null default now(),
    primary key (projeto_id, profissional)
  )
`);

async function definirPorConsulta(medidor: Gauge, consulta: string, rotulo: string): Promise<void> {
  try {
    const { rows } = await banco.query(consulta);
    medidor.reset();
    for (const linha of rows) medidor.set({ [rotulo]: linha[rotulo] }, Number(linha.total));
  } catch (erro) {
    log.warn(`nao foi possivel atualizar as metricas de projetos: ${(erro as Error).message}`);
  }
}

new Gauge({
  name: 'cinebridge_projetos_ativos',
  help: 'Projetos ainda nao finalizados, por genero',
  labelNames: ['genero'],
  collect() {
    return definirPorConsulta(
      this,
      `select genero, count(*) as total from projetos where status <> 'FINALIZADO' group by genero`,
      'genero',
    );
  },
});

new Gauge({
  name: 'cinebridge_projetos_total',
  help: 'Todos os projetos registrados, por genero',
  labelNames: ['genero'],
  collect() {
    return definirPorConsulta(this, 'select genero, count(*) as total from projetos group by genero', 'genero');
  },
});

new Gauge({
  name: 'cinebridge_receita_potencial_reais',
  help: 'Soma dos orcamentos dos projetos que receberam equipe pela plataforma',
  labelNames: ['genero'],
  collect() {
    return definirPorConsulta(this, 'select genero, sum(orcamento) as total from projetos group by genero', 'genero');
  },
});

new Gauge({
  name: 'cinebridge_convites',
  help: 'Convites respondidos pelos profissionais, por resposta',
  labelNames: ['resposta'],
  collect() {
    return definirPorConsulta(
      this,
      `select case when aceito then 'aceito' else 'recusado' end as resposta, count(*) as total from convites group by 1`,
      'resposta',
    );
  },
});

const canal = await conectarRabbit();
await ouvirGovernanca(canal);

async function publicarEvento(tipo: string, projetoId: string): Promise<void> {
  await publicar(canal, FILA_EVENTOS_PROJETOS, { tipo, projetoId, origem: 'cinebridge-projetos' });
  log.info({ projetoId, tipo }, `evento ${tipo} publicado para o projeto ${projetoId}`);
}

await consumir(canal, FILA_REGISTRO_PROJETOS, async (mensagem) => {
  try {
    const projeto = JSON.parse(mensagem.content.toString());
    const valores = [projeto.id, projeto.genero, projeto.duracao, projeto.orcamento, projeto.prazo, JSON.stringify(projeto.membros)];
    const existente = await banco.query('select id from projetos where id = $1', [projeto.id]);

    if (existente.rowCount) {
      await banco.query(
        `update projetos set genero = $2, duracao = $3, orcamento = $4, prazo = $5, status = 'EQUIPE_RECOMENDADA',
         equipe = $6, atualizado_em = now() where id = $1`,
        valores,
      );
      await publicarEvento('PROJETO_ATUALIZADO', projeto.id);
    } else {
      await banco.query(
        `insert into projetos (id, genero, duracao, orcamento, prazo, status, equipe)
         values ($1, $2, $3, $4, $5, 'EQUIPE_RECOMENDADA', $6)`,
        valores,
      );
      await publicarEvento('PROJETO_CRIADO', projeto.id);
    }
    canal.ack(mensagem);
  } catch (erro) {
    log.error(`erro ao registrar o projeto: ${(erro as Error).message}`);
    canal.nack(mensagem, false, false);
  }
});

async function responderConvite(id: string, dados: any): Promise<[number, unknown]> {
  if (typeof dados?.profissional !== 'string' || typeof dados.aceito !== 'boolean') {
    return [400, { erro: 'informe o profissional e se o convite foi aceito, ex.: {"profissional":"Ana Souza","aceito":true}' }];
  }

  const membro = JSON.stringify([{ profissional: dados.profissional }]);
  const projeto = await banco.query('select id from projetos where id = $1 and equipe @> $2::jsonb', [id, membro]);
  if (!projeto.rowCount) {
    return [404, { erro: `${dados.profissional} nao faz parte da equipe do projeto ${id}` }];
  }

  await banco.query(
    `insert into convites (projeto_id, profissional, aceito) values ($1, $2, $3)
     on conflict (projeto_id, profissional) do update set aceito = $3, respondido_em = now()`,
    [id, dados.profissional, dados.aceito],
  );
  log.info({ projetoId: id, profissional: dados.profissional, aceito: dados.aceito }, `convite do projeto ${id} respondido`);
  return [200, { projetoId: id, profissional: dados.profissional, aceito: dados.aceito }];
}

const servidor = criarServidor(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    await responderSaude(res, banco, canal);
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/projetos') {
      const { rows } = await banco.query('select * from projetos order by atualizado_em desc');
      responder(res, 200, rows);
      return;
    }

    const finalizar = req.url?.match(/^\/projetos\/([^/]+)\/finalizar$/);
    if (req.method === 'POST' && finalizar?.[1]) {
      const id = decodeURIComponent(finalizar[1]);
      const resultado = await banco.query(
        `update projetos set status = 'FINALIZADO', atualizado_em = now() where id = $1`,
        [id],
      );
      if (!resultado.rowCount) {
        responder(res, 404, { erro: `projeto ${id} nao encontrado` });
        return;
      }
      await publicarEvento('PROJETO_FINALIZADO', id);
      responder(res, 200, { id, status: 'FINALIZADO' });
      return;
    }

    const convite = req.url?.match(/^\/projetos\/([^/]+)\/convites$/);
    if (req.method === 'POST' && convite?.[1]) {
      const dados = await lerJson(req).catch(() => undefined);
      const [status, corpo] = await responderConvite(decodeURIComponent(convite[1]), dados);
      responder(res, status, corpo);
      return;
    }

    responder(res, 404, { erro: 'use GET /projetos, POST /projetos/:id/finalizar ou POST /projetos/:id/convites' });
  } catch (erro) {
    log.error(`erro na requisicao: ${(erro as Error).message}`);
    responder(res, 500, { erro: (erro as Error).message });
  }
});

servidor.listen(PORTA, () => log.info(`cinebridge-projetos em http://localhost:${PORTA}`));
