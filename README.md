# Cinebridge - ATV5

Atividade da faculdade (Técnicas de Programação II) que continua o
microsserviço de recomendação do Cinebridge, uma plataforma fictícia de
produção audiovisual. A ATV5 adiciona observabilidade aos 4 microsserviços da
ATV4 (métricas, logs e rastreamento) e cria um serviço de governança, que
muda o comportamento do sistema conforme as métricas.

Padrões das atividades anteriores (continuam funcionando):

- **ATV1:** Strategy, Template Method, Observer e Visitor.
- **ATV2:** Prototype, Factory Method e Abstract Factory.
- **ATV3:** Adapter, Composite e Decorator.
- **ATV4:** 4 microsserviços em Docker, cada um com seu PostgreSQL, conversando
  pelo RabbitMQ.

Novidades da ATV5:

- **Métricas** no formato Prometheus em `GET /metrics` de cada serviço, com o
  `prom-client`. Todos expõem requisições, tempo de resposta por rota, erros
  (status 4xx e 5xx), tamanho do payload e as métricas padrão do Node (CPU,
  memória e heap). Além disso, cada serviço tem as métricas do seu domínio:

  | serviço                    | métricas de domínio                                                                                  |
  | -------------------------- | ---------------------------------------------------------------------------------------------------- |
  | `cinebridge-api`           | tempo de cada algoritmo, recomendações geradas, tempo de formação da equipe, acertos e validade do cache |
  | `cinebridge-profissionais` | total de profissionais e quantidade por especialidade                                                |
  | `cinebridge-projetos`      | projetos ativos por gênero, projetos por gênero, receita potencial e convites aceitos/recusados      |
  | `cinebridge-notificacoes`  | notificações por canal (`email` e `interno`) e resultado da entrega                                  |

- **Logs em JSON** na saída padrão, com o `pino`. Cada linha tem `nivel`,
  `timestamp`, `servico`, `correlacaoId` (o id do trace), `mensagem` e os
  dados extras do evento.
- **Rastreamento** com o OpenTelemetry. O id do trace vai no cabeçalho
  `traceparent` das chamadas HTTP e nos headers das mensagens do RabbitMQ.
  Assim, um único `POST /recomendar` aparece no Jaeger passando pela api, por
  profissionais, por projetos e por notificações.
- **Stack de observabilidade** no `docker-compose.yml`, toda na rede
  `cinebridge-net` e com os dados em volumes:

  | container    | imagem                          | porta no host | o que faz                                      |
  | ------------ | ------------------------------- | ------------- | ---------------------------------------------- |
  | `prometheus` | `prom/prometheus:v3.16.0`       | 9090          | coleta o `/metrics` dos serviços e do RabbitMQ |
  | `grafana`    | `grafana/grafana:12.4.16`       | 3005          | os 3 dashboards                                |
  | `loki`       | `grafana/loki:3.7.11`           | 3100          | guarda os logs                                 |
  | `alloy`      | `grafana/alloy:v1.22.0`         | -             | lê os logs do Docker e envia para o Loki       |
  | `jaeger`     | `jaegertracing/all-in-one:1.76.0` | 16686       | recebe e mostra os traces                      |

- **3 dashboards** no Grafana, já carregados na pasta "Cinebridge":
  - **Saúde Operacional:** latência p50, p90 e p99, taxa de erros, CPU e
    memória de cada container, filas do RabbitMQ e serviços no ar. Os limites
    críticos aparecem em amarelo e vermelho. Dá para filtrar por serviço.
  - **Inteligência de Negócio:** recomendações por hora, taxa de aceitação de
    convites, tempo médio de formação de equipes, projetos por gênero, receita
    potencial, profissionais por especialidade, entrega de notificações e
    tempo de cada algoritmo.
  - **Evolução Dinâmica:** latência por algoritmo junto com a estratégia em
    uso, taxa de acerto junto com a validade do cache, containers e CPU por
    serviço, volume de logs e traces junto com a amostragem e o log de
    auditoria. Cada ação da governança aparece como uma marcação laranja nos
    gráficos.
- **`cinebridge-governanca`** (porta 3004), um novo serviço que consulta o
  Prometheus a cada 60 segundos, aplica as regras e manda ordens pela troca
  `governanca` do RabbitMQ. Cada serviço tem a sua fila
  (`governanca-<servico>-<container>`). Toda ação gera uma linha de log com
  `"auditoria": true`. As regras são estas:
  1. **Estratégia:** se o recomendador principal (o do gênero do projeto)
     passar de 2 s por mais de 5 minutos, a api passa a usar as regras de
     orçamento.
  2. **Cache:** com acerto abaixo de 30%, a validade do cache dobra (até 600
     s); acima de 80%, ela cai pela metade (até 15 s). Há no máximo um ajuste
     a cada 5 minutos.
  3. **Escalonamento:** com CPU acima de 70% por mais de 10 minutos, a
     governança cria um container `<servico>-replica-N` pela API do Docker,
     na mesma rede e com o mesmo nome de rede do original (até 2 extras).
     Abaixo de 30%, ela encerra os extras.
  4. **Volume de dados:** se o Loki receber mais de 50 MB de logs em uma hora,
     a governança pede para ele apagar os logs com mais de 24 horas. Se o
     Jaeger receber mais de 50.000 spans em uma hora, a amostragem dos traces
     cai pela metade (até 10%). Abaixo de 25.000, ela volta a subir.

O código fica em `projeto/src/`. As peças novas dos serviços estão em
`src/servicos/` (`log.ts`, `metricas.ts`, `rastreamento.ts`, `docker.ts` e
`governanca.ts`). As configurações do Prometheus, do Loki, do Alloy e do
Grafana ficam em `projeto/observabilidade/`. O que mudou nas classes:

- O `CacheDecorator` (ATV3) passou a contar acertos e falhas, e a validade
  pode ser trocada com `alterarValidade()`.
- O `MedicaoDecorator` é um decorator novo que mede o tempo de cada
  algoritmo. Na api, ele fica por fora do cache
  (`MedicaoDecorator(CacheDecorator(algoritmo))`), então os acertos do cache
  aparecem como queda de latência.
- A `RecomendadorPorGenero` é a Strategy "principal". Ela deixa explícito o que
  antes era o padrão do orquestrador: usar o recomendador da fábrica do gênero.
- No serviço de notificações, cada observador (Observer) é embrulhado por uma
  função que conta a entrega por canal.

### Observações

- O PDF diz que o Loki recebe os logs pelo "driver de logging do Docker". O
  driver próprio do Loki é um plugin que precisa ser instalado à parte em cada
  máquina (`docker plugin install`), e sem ele o compose nem sobe. Por isso os
  serviços continuam no driver padrão do Docker (`json-file`, com rotação de
  10 MB x 3 arquivos), e o container `alloy` lê esses logs pelo
  `docker.sock` e envia para o Loki. Nada precisa ser instalado fora do
  compose.
- O PDF cita a biblioteca "opentelemetry-api". Ela sozinha não envia nada,
  porque é só a interface. Para os traces chegarem ao Jaeger, também foram
  usados o SDK (`@opentelemetry/sdk-trace-node`) e o exportador OTLP. Não foi
  usada a auto-instrumentação: os spans são criados no servidor HTTP e no
  consumo das filas.
- As últimas versões do OpenTelemetry pedem Node 22. A imagem continua
  `node:18-alpine` (como na ATV4), então os pacotes ficaram nas últimas
  versões que ainda aceitam Node 18 (SDK 2.12 e exportador 0.223). Pelo mesmo
  motivo o `pino` ficou na versão 9.
- Para o RabbitMQ não foi preciso outro container de exporter. A imagem
  `rabbitmq:3-management-alpine` já vem com o plugin `rabbitmq_prometheus`
  ligado na porta 15692. O Prometheus usa `/metrics/per-object` para ter os
  números por fila.
- Também não há cAdvisor. A CPU e a memória "de cada container" vêm das
  métricas do processo Node, que é o único processo do container. Por isso os
  Dockerfiles agora rodam `node --import tsx` direto em vez de `npm run`, o
  que também tira as linhas do npm que não são JSON dos logs.
- O Prometheus encontra os serviços pelo DNS do Docker (`dns_sd_configs`).
  Assim, as réplicas criadas pela governança, que usam o mesmo nome na rede,
  também são coletadas. As réplicas ganham os mesmos rótulos do compose, então
  o `docker-compose down` remove elas junto. Só a api original recebe a porta
  3000 do host. As réplicas da api atendem apenas dentro da rede.
- O sistema não tinha convites, mas o painel de negócio pede a "taxa de
  aceitação de convites". Foi criado o mínimo: `POST /projetos/:id/convites`
  no serviço de projetos, que só aceita profissionais da equipe recomendada.
- O PDF fala em "serviço de recomendações", que não existe: quem recomenda é a
  `cinebridge-api`, então o tempo de cada algoritmo fica nela. A
  "especialidade" dos profissionais é a competência que já existia.
- A "receita potencial" é a soma dos orçamentos dos projetos que receberam
  equipe. A "precisão da recomendação" do painel Evolução Dinâmica ficou de
  fora, porque o sistema não tem como saber se a equipe recomendada era a
  certa. O painel mostra a latência de cada algoritmo, que é o que a regra de
  troca usa.
- A introdução do PDF cita a "alteração de níveis de compressão" e a
  "ativação ou desativação de camadas de cache" só como exemplos. A atividade
  em si pede as 4 ações acima, então a compressão não mudou.
- O Jaeger all-in-one não tem API para compactar os dados. Os traces ficam no
  Badger com validade de 72 horas, e o próprio Badger compacta o que venceu. A
  governança atua no volume pela amostragem. Os logs vencem em 7 dias pelo
  compactador do Loki, e a governança apaga antes disso quando o volume
  cresce demais.
- O PDF pede a imagem `jaegertracing/all-in-one`, que é o Jaeger v1. Ele está
  sem suporte desde dezembro de 2025 (o próprio container avisa isso no log ao
  subir), e o sucessor é a imagem `jaegertracing/jaeger` (v2). Mesmo assim foi
  mantida a imagem do PDF, na última versão (1.76.0), assim como o Node 18 foi
  mantido na ATV4.
- O Jaeger 1.76 roda com `user: root`, porque com o usuário padrão (10001)
  ele não tem permissão de escrever no volume novo.
- O Grafana usa a porta 3005 no host, porque a 3000 já é da api. O
  `GF_PLUGINS_PREINSTALL_DISABLED` evita que ele baixe plugins na primeira
  subida.
- A governança e o Alloy montam o `/var/run/docker.sock`. Isso funciona no
  Docker Desktop do Windows e no Docker Engine do Ubuntu.
- O usuário do Grafana é `admin/admin`, só para a atividade.

## Versões usadas

- Node.js: **v24.13.1** (local) e **v18.20.8** (imagem `node:18-alpine`)
- npm: **11.8.0**
- TypeScript: **7.0.2**
- tsx: **4.23.15**
- prom-client: **15.1.3**
- pino: **9.14.0**
- OpenTelemetry: api **1.9.1**, sdk-trace-node **2.12.1**, resources
  **2.12.1** e exporter-trace-otlp-http **0.223.2**
- amqplib: **2.4.1**
- pg: **8.23.1**
- Docker: **29.9.2** e Docker Compose **v5.6.1**
- Imagens: `postgres:15-alpine`, `rabbitmq:3-management-alpine` e as 5 da
  tabela acima

Roda em Windows 10 ou superior (com Docker Desktop) e em Linux Ubuntu 24.04.03
ou superior (e derivados), com Docker Engine e Docker Compose.

## Como iniciar

Com o Docker aberto:

```bash
cd projeto
docker-compose up -d --build
docker-compose ps
```

Nas versões novas do Docker, `docker compose` (sem hífen) faz a mesma coisa.
A primeira vez demora mais, porque baixa as imagens. Depois de uns 30
segundos os 10 containers com health check aparecem como `healthy`, e os
outros 5 (Prometheus, Grafana, Loki, Alloy e Jaeger) aparecem como `Up`. Para
parar, use `docker-compose down` (com `-v` também apaga os bancos e o
histórico de métricas, logs e traces).

| o quê      | endereço                                   |
| ---------- | ------------------------------------------ |
| Grafana    | http://localhost:3005 (`admin` / `admin`)  |
| Prometheus | http://localhost:9090/targets              |
| Jaeger     | http://localhost:16686                     |
| RabbitMQ   | http://localhost:15672 (`guest` / `guest`) |

A demo dos 10 padrões das atividades anteriores continua rodando sem Docker:

```bash
cd projeto
npm install
npm run dev
```

## Como testar

```bash
npm test
npx tsc --noEmit
```

O `npm test` roda os 54 testes, e o `npx tsc --noEmit` só confere os tipos.

Com os containers rodando, gere alguns dados:

```bash
curl -X POST http://localhost:3000/recomendar -H "Content-Type: application/json" -d '{"id":"ani-1","genero":"animacao","duracao":12,"orcamento":15000,"prazo":"2026-06-01"}'
curl -X POST http://localhost:3000/recomendar -H "Content-Type: application/json" -d '{"id":"doc-1","genero":"documentario","duracao":40,"orcamento":9000,"prazo":"2026-07-01","estrategia":"cosseno"}'
curl -X POST http://localhost:3002/projetos/ani-1/convites -H "Content-Type: application/json" -d '{"profissional":"Diego Alves","aceito":true}'
curl -X POST http://localhost:3002/projetos/doc-1/convites -H "Content-Type: application/json" -d '{"profissional":"Bruno Lima","aceito":false}'
curl -X POST http://localhost:3002/projetos/ani-1/finalizar
```

No PowerShell do Windows, use `Invoke-RestMethod`, por exemplo:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/recomendar -ContentType 'application/json' -Body '{"id":"ani-1","genero":"animacao","duracao":12,"orcamento":15000,"prazo":"2026-06-01"}'
```

Depois confira cada parte:

- **Métricas:** `curl http://localhost:3000/metrics` (e 3001 a 3004). Em
  http://localhost:9090/targets os 8 alvos ficam `UP`.
- **Logs:** `docker-compose logs cinebridge-profissionais` mostra linhas assim:

  ```json
  {"nivel":"info","timestamp":"2026-12-07T01:46:55.007Z","servico":"cinebridge-profissionais","correlacaoId":"3a7e7cb6714d6fd900e8c89700a9f8e2","projetoId":"pub-1","mensagem":"consulta do projeto pub-1 respondida com 4 profissionais"}
  ```

  No Grafana, em Explore > Loki, a busca `{servico="cinebridge-api"}` traz os
  mesmos logs.
- **Traces:** no Jaeger, escolha o serviço `cinebridge-api` e abra um
  `POST /recomendar`. O trace mostra a api, `consumir consulta-profissionais`,
  `consumir registro-projetos` e `consumir eventos-projetos`. O
  `correlacaoId` dos logs é o id desse trace.
- **Dashboards:** no Grafana, em Dashboards > Cinebridge.

### Ver a governança agindo

Com os limites do PDF, as regras dificilmente disparam num teste local: os
algoritmos levam menos de 1 ms, e a CPU fica perto de 1%. Os limites ficam em
`docker/governanca/.env`. Para ver as ações, baixe os limites, recrie só a
governança e mande pedidos em sequência:

```
INTERVALO_SEGUNDOS=10
LIMITE_LATENCIA_SEGUNDOS=0
JANELA_LATENCIA_MINUTOS=0.5
LIMITE_CPU_ALTO=0
LIMITE_CPU_BAIXO=-1
JANELA_CPU_MINUTOS=0.5
LIMITE_LOGS_MB_POR_HORA=0
LIMITE_SPANS_POR_HORA=1
```

```bash
docker-compose up -d cinebridge-governanca
docker-compose logs -f cinebridge-governanca
```

Em uns 2 minutos aparecem as 4 ações no log de auditoria. Pedidos repetidos
com o mesmo `id` fazem o cache acertar e a validade cair de 60 s para 30 s.
Depois a estratégia padrão vira `orcamento` (a resposta do `/recomendar`
mostra `"estrategia":"orcamento"`), os containers `*-replica-1` sobem
(`docker ps`), o Loki recebe o pedido de limpeza e a amostragem cai para 0.5.
Volte `LIMITE_CPU_ALTO=0.7` e `LIMITE_CPU_BAIXO=0.3` e recrie a governança: no
ciclo seguinte ela encerra as réplicas. Ao final, restaure os valores
originais do `.env`. O painel Evolução Dinâmica mostra cada uma dessas
mudanças.

## Erros comuns

- **`failed to connect to the docker API`**: o Docker Desktop não está aberto.
- **`port is already allocated`**: outro programa já usa a porta (5432, 3000,
  9090 etc.). Feche esse programa ou mude a porta do lado esquerdo no
  `docker-compose.yml`.
- **Container `unhealthy`**: veja o motivo com
  `docker-compose logs <container>`.
- **Jaeger reiniciando com `permission denied`**: o `user: root` foi tirado
  do compose.
- **Dashboard sem dados**: o Prometheus coleta a cada 15 segundos e os
  gráficos usam janelas de 1 a 5 minutos. Faça alguns pedidos e espere um
  pouco.
- **`o servico de profissionais nao respondeu a tempo`**: o
  `cinebridge-profissionais` está parado ou ainda subindo.
- **`'tsx' não é reconhecido como comando`** (no `npm run dev`): rode
  `npm install` dentro da pasta `projeto/`.
