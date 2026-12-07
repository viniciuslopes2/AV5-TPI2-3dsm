import { Pool } from 'pg';
import { log } from './log';

export function criarBanco(): Pool {
  const banco = new Pool();
  banco.on('error', (erro) => log.error(`erro no banco de dados: ${erro.message}`));
  return banco;
}
