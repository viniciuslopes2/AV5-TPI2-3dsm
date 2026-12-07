import { requisitarJson } from './http';

const SOCKET_DOCKER = '/var/run/docker.sock';
const REDE = 'cinebridge-net';
const ROTULO_REPLICA = 'cinebridge.replica-de';

function docker(metodo: string, caminho: string, corpo?: unknown): Promise<any> {
  return requisitarJson({ socketPath: SOCKET_DOCKER, path: caminho }, metodo, corpo);
}

export async function listarReplicas(servico: string): Promise<string[]> {
  const filtros = encodeURIComponent(JSON.stringify({ label: [`${ROTULO_REPLICA}=${servico}`] }));
  const containers: { Id: string }[] = await docker('GET', `/containers/json?all=true&filters=${filtros}`);
  return containers.map((container) => container.Id);
}

export async function criarReplica(servico: string, numero: number): Promise<string> {
  const original = await docker('GET', `/containers/${servico}/json`);
  const nome = `${servico}-replica-${numero}`;

  const criado = await docker('POST', `/containers/create?name=${nome}`, {
    Image: original.Config.Image,
    Env: original.Config.Env,
    Healthcheck: original.Config.Healthcheck,
    Labels: {
      ...original.Config.Labels,
      'com.docker.compose.container-number': String(numero + 1),
      [ROTULO_REPLICA]: servico,
    },
    HostConfig: {
      NetworkMode: REDE,
      RestartPolicy: original.HostConfig.RestartPolicy,
      LogConfig: original.HostConfig.LogConfig,
    },
    NetworkingConfig: { EndpointsConfig: { [REDE]: { Aliases: [servico] } } },
  });
  await docker('POST', `/containers/${criado.Id}/start`);
  return nome;
}

export async function removerReplica(id: string): Promise<void> {
  await docker('DELETE', `/containers/${id}?force=true`);
}
