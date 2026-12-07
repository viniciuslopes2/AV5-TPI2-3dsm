import { Gauge } from 'prom-client';
import { criarBanco } from './banco';
import { log } from './log';
import { conectarRabbit, consumir, ouvirGovernanca, publicar, FILA_CONSULTA_PROFISSIONAIS } from './rabbit';
import { criarServidor, responder, responderSaude } from './http';

const PORTA = Number(process.env.PORTA ?? 3001);

const banco = criarBanco();
await banco.query(`
  create table if not exists profissionais (
    id text primary key,
    nome text not null,
    competencias jsonb not null,
    disponivel_de date not null,
    disponivel_ate date not null,
    preco_medio double precision not null,
    notas jsonb not null
  )
`);
await banco.query(`
  insert into profissionais values
    ('prof-1', 'Ana Souza', '[{"nome":"fotografia","nivel":5},{"nome":"edicao","nivel":4}]', '2026-01-01', '2026-12-31', 3000, '[5]'),
    ('prof-2', 'Bruno Lima', '[{"nome":"fotografia","nivel":2},{"nome":"edicao","nivel":2}]', '2026-01-01', '2026-12-31', 1200, '[3]'),
    ('prof-3', 'Carla Reis', '[{"nome":"fotografia","nivel":4},{"nome":"edicao","nivel":5}]', '2026-01-01', '2026-12-31', 1800, '[4]'),
    ('prof-4', 'Diego Alves', '[{"nome":"modelagem 3d","nivel":5},{"nome":"edicao","nivel":3}]', '2026-01-01', '2026-12-31', 2500, '[4]')
  on conflict (id) do nothing
`);

new Gauge({
  name: 'cinebridge_profissionais_total',
  help: 'Profissionais cadastrados',
  async collect() {
    try {
      const { rows } = await banco.query('select count(*)::int as total from profissionais');
      this.set(rows[0].total);
    } catch (erro) {
      log.warn(`nao foi possivel contar os profissionais: ${(erro as Error).message}`);
    }
  },
});

new Gauge({
  name: 'cinebridge_profissionais_por_especialidade',
  help: 'Profissionais cadastrados em cada especialidade (competencia)',
  labelNames: ['especialidade'],
  async collect() {
    try {
      const { rows } = await banco.query(`
        select competencia->>'nome' as especialidade, count(*)::int as total
        from profissionais, jsonb_array_elements(competencias) as competencia
        group by 1
      `);
      this.reset();
      for (const linha of rows) this.set({ especialidade: linha.especialidade }, linha.total);
    } catch (erro) {
      log.warn(`nao foi possivel agrupar as especialidades: ${(erro as Error).message}`);
    }
  },
});

const canal = await conectarRabbit();
await ouvirGovernanca(canal);

await consumir(canal, FILA_CONSULTA_PROFISSIONAIS, async (mensagem) => {
  try {
    const { projetoId } = JSON.parse(mensagem.content.toString());
    const { rows } = await banco.query('select * from profissionais order by id');
    const perfis = rows.map((linha) => ({
      id: linha.id,
      nomeCompleto: linha.nome,
      habilidades: linha.competencias,
      valorMedio: linha.preco_medio,
      agenda: { de: linha.disponivel_de, ate: linha.disponivel_ate },
      notas: linha.notas,
    }));

    await publicar(canal, mensagem.properties.replyTo, perfis, { correlationId: mensagem.properties.correlationId });
    canal.ack(mensagem);
    log.info({ projetoId }, `consulta do projeto ${projetoId} respondida com ${perfis.length} profissionais`);
  } catch (erro) {
    log.error(`erro ao responder a consulta: ${(erro as Error).message}`);
    canal.nack(mensagem, false, false);
  }
});

const servidor = criarServidor(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    await responderSaude(res, banco, canal);
    return;
  }
  responder(res, 404, { erro: 'use GET /health' });
});

servidor.listen(PORTA, () => log.info(`cinebridge-profissionais em http://localhost:${PORTA}`));
