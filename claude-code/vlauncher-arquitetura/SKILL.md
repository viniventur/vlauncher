---
name: vlauncher-arquitetura
description: Desenha e mantém em dia o mapa da arquitetura de um projeto (docs/arquitetura.json), que o vlauncher mostra num canvas. Use ao criar o mapa, quando o usuário pedir para ver, desenhar ou atualizar a arquitetura, e sempre que uma mudança mexer nela, como um serviço, banco, cache, fila, worker ou job novo ou removido, uma API de fora, o proxy, o deploy, o docker compose, uma porta ou o caminho de uma requisição.
---

# vlauncher-arquitetura

O usuário vê a arquitetura de cada projeto no vlauncher, o launcher dele para Windows: um canvas com
um cartão para cada parte (o front, a API, o banco, o cache, os jobs, as APIs de fora), as zonas
tracejadas de onde cada uma roda, as setas de quem chama quem e os fluxos, que mostram uma requisição
andando pelos cartões, passo a passo. O desenho sai do `docs/arquitetura.json`, na pasta do app (num
monorepo, na subpasta do app). O arquivo é versionado com o código: cada branch e cada worktree têm o
seu, e ele entra no PR.

Quem escreve o mapa é você; o vlauncher só lê. O mapa existe para o usuário voltar a um projeto
depois de semanas sem remontar a arquitetura de cabeça, e um mapa velho engana: por isso ele muda
junto com a arquitetura.

## Quando atualizar

Sempre que uma mudança mexer na arquitetura: um serviço, banco, cache, fila, worker ou job novo ou
removido, uma API de fora, o proxy, o deploy, o docker compose, uma porta, o caminho de uma
requisição. O que fica dentro de um componente (uma rota, uma tela, uma regra de negócio) não muda o
mapa.

- Atualize o mapa no mesmo commit da mudança.
- Mantenha os ids: as ligações, os fluxos e os mapas de outros repositórios dependem deles. Para
  renomear, mude o `nome`, não o `id`.
- Não invente: só entra o que está no código, no compose e na configuração. Na dúvida, deixe de fora.
- Confira com `vl arquitetura --validar` antes de terminar (ver "Conferir e mostrar").
- Ao conferir o mapa com o código sem achar mudança, só atualize o `conferido` com a data de hoje. O
  vlauncher avisa que o mapa pode estar velho quando um arquivo de infraestrutura (o compose, um
  Dockerfile, o `.env.example`, a configuração do Nginx) muda depois do último commit do mapa: o
  commit com o `conferido` novo vira a base, e o aviso some.
- Num projeto que ainda não tem o mapa, não o crie por conta própria: ele nasce quando o usuário pede
  (ver "Criar o mapa").

## O formato

JSON, com as chaves em português e sem acento. Um mapa inteiro, o do vamos-a-praia (a previsão do
tempo e a tábua de marés do litoral, num app React com uma API Fastify):

```json
{
  "versao": 1,
  "nome": "Vamos à praia",
  "resumo": "A previsão do tempo e a tábua de marés do litoral, num app React com uma API Fastify.",
  "conferido": "2026-12-01",
  "entrada": "caddy",
  "zonas": [
    { "id": "aparelho", "nome": "Seu aparelho", "icone": "laptop" },
    { "id": "vps", "nome": "Na VPS, em Docker", "icone": "box" },
    { "id": "fontes", "nome": "Fontes de dados", "icone": "globe" }
  ],
  "componentes": [
    {
      "id": "navegador", "nome": "Navegador", "papel": "o app em React", "icone": "laptop",
      "zona": "aparelho", "coluna": 0, "linha": 0,
      "pastas": ["frontend"], "tecnologias": ["React 19", "Vite", "Leaflet"]
    },
    {
      "id": "caddy", "nome": "Caddy", "papel": "HTTPS e o domínio", "icone": "lock",
      "zona": "vps", "coluna": 1, "linha": 0
    },
    {
      "id": "nginx", "nome": "Nginx", "papel": "o app e o limite por IP", "icone": "gauge",
      "zona": "vps", "coluna": 2, "linha": 0,
      "pastas": ["frontend/nginx.conf"], "vivo": { "servico": "web", "porta": 8080 }
    },
    {
      "id": "redis", "nome": "Redis", "papel": "tempo por 1 h, mar por 3 h", "icone": "zap",
      "zona": "vps", "coluna": 1, "linha": 1,
      "pastas": ["backend/src/infra/cache"], "vivo": { "servico": "redis" }
    },
    {
      "id": "api", "nome": "API Fastify", "papel": "Node.js e TypeScript", "icone": "server",
      "zona": "vps", "coluna": 2, "linha": 1,
      "descricao": "As rotas de praias, previsão, maré do ano, viagem e surfe, validadas com zod.",
      "pastas": ["backend/src"], "tecnologias": ["Node 24", "Fastify 5", "zod"],
      "vivo": { "servico": "api", "porta": 3333 }
    },
    {
      "id": "postgres", "nome": "PostgreSQL", "papel": "PostGIS, praias e a maré do ano", "icone": "database",
      "zona": "vps", "coluna": 1, "linha": 2,
      "pastas": ["database"], "tecnologias": ["PostgreSQL 17", "PostGIS 3.5"], "vivo": { "servico": "db" }
    },
    {
      "id": "coleta", "nome": "Coleta de marés", "papel": "todo dia às 3h", "icone": "clock",
      "zona": "vps", "coluna": 2, "linha": 2,
      "pastas": ["backend/src/coleta"], "vivo": { "servico": "coleta-mares" }
    },
    {
      "id": "open-meteo", "nome": "Open-Meteo", "papel": "tempo, ondas e vento", "icone": "cloud-sun",
      "zona": "fontes", "coluna": 3, "linha": 0, "url": "https://open-meteo.com"
    },
    {
      "id": "nominatim", "nome": "Nominatim", "papel": "o nome do lugar", "icone": "map-pin",
      "zona": "fontes", "coluna": 3, "linha": 1, "url": "https://nominatim.org"
    },
    {
      "id": "tabua-mare", "nome": "Tábua de Maré API", "papel": "tabuamare.api.br", "icone": "anchor",
      "zona": "fontes", "coluna": 3, "linha": 2, "url": "https://tabuamare.api.br"
    }
  ],
  "ligacoes": [
    { "de": "navegador", "para": "caddy", "rotulo": "HTTPS" },
    { "de": "caddy", "para": "nginx" },
    { "de": "nginx", "para": "api", "rotulo": "/api" },
    { "de": "api", "para": "redis", "rotulo": "cache" },
    { "de": "api", "para": "postgres", "rotulo": "só leitura" },
    { "de": "api", "para": "open-meteo" },
    { "de": "api", "para": "nominatim" },
    { "de": "coleta", "para": "tabua-mare", "rotulo": "todo dia às 3h", "tracejada": true },
    { "de": "coleta", "para": "postgres", "rotulo": "grava a tábua" }
  ],
  "fluxos": [
    {
      "id": "previsao", "nome": "Ver a previsão de uma praia",
      "passos": [
        { "em": "navegador", "texto": "Você abre uma praia, e o app pede a previsão da semana." },
        { "em": "nginx", "texto": "Pelo Caddy, em HTTPS, o pedido chega ao Nginx, que confere o limite por IP." },
        { "em": "api", "texto": "A API junta o tempo e a maré da praia." },
        { "em": "redis", "texto": "O tempo fica no cache por 1 hora." },
        { "em": "open-meteo", "texto": "Sem cache, a API busca no Open-Meteo e guarda no Redis." },
        { "em": "postgres", "texto": "A maré do ano já está no banco." },
        { "em": "navegador", "texto": "A previsão volta ao app, com o veredito de cada dia." }
      ]
    },
    {
      "id": "mares", "nome": "Coletar a tábua de marés",
      "passos": [
        { "em": "coleta", "texto": "Todo dia às 3h, a coleta acorda." },
        { "em": "tabua-mare", "texto": "Pede a tábua dos portos de referência." },
        { "em": "postgres", "texto": "Grava a maré no banco, com um usuário que só grava a tábua." }
      ]
    }
  ]
}
```

### Os campos

O mapa:

| Campo | O que é |
| --- | --- |
| `versao` | `1`. Obrigatório. |
| `nome` | O nome do sistema. Sem ele, vale o nome do app. |
| `resumo` | Uma frase, no cabeçalho do canvas. |
| `conferido` | O dia (`AAAA-MM-DD`) em que você conferiu o mapa com o código. |
| `entrada` | O componente onde chega quem vem de outro repositório (ver "Outro repositório"). |
| `zonas`, `componentes`, `ligacoes`, `fluxos` | As listas abaixo. Só `componentes` é obrigatória. |

Uma zona: `id`, `nome` e, opcional, `icone`. Ela é o retângulo tracejado em volta dos componentes
dela.

Um componente:

| Campo | O que é |
| --- | --- |
| `id` | Estável: as ligações, os fluxos e o mapa juntado dependem dele. Obrigatório. |
| `nome` | O título do cartão. Obrigatório. |
| `papel` | O subtítulo, curto ("o app e o limite por IP"). |
| `icone` | Um da lista (ver "Os ícones"). Um desconhecido vira `box`. |
| `zona` | O id da zona. Sem ela (ou com uma que não existe), o cartão fica solto. |
| `coluna`, `linha` | A célula na grade do mapa inteiro, a partir de 0. Sem elas, ver abaixo da tabela. |
| `descricao`, `tecnologias`, `pastas`, `url` | Só no detalhe do cartão. `pastas` aceita arquivos, relativos à pasta do app (sem a unidade, sem `/` ou `\` no começo e sem `..`: o que sairia dela não abre). |
| `vivo` | `servico` (o nome do serviço no docker compose) e `porta` (onde ele escuta na máquina). Os dois opcionais (ver "O vivo"). |
| `repositorio` | Faz do cartão o mapa de outro repositório (ver "Outro repositório"). |

Um cartão sem `coluna` e `linha`, ou que caiu numa célula já ocupada, vai para a primeira coluna da
zona dele, logo abaixo do último cartão dela. Numa zona sem nenhum cartão posicionado (ou sem zona),
vai para a coluna seguinte à última usada no mapa, a partir da linha 0, e os seguintes descem por ela.
Prefira dar a célula de cada cartão.

Uma ligação:

| Campo | O que é |
| --- | --- |
| `de`, `para` | A seta sai de quem chama e aponta para quem é chamado. Obrigatórios. |
| `rotulo` | Curto, numa pílula no meio da seta: até uns 14 caracteres, ou duas ou três palavras ("cache", "/api", "SQL", "webhook", "a cada 1 h"), e no máximo 24, o que cabe em duas linhas no vão entre as colunas. O detalhe vai na `descricao` do cartão. |
| `tracejada` | `true` para o que não é uma chamada direta: um job agendado, uma fila, uma replicação. |

Um fluxo: `id`, `nome` (o do menu) e `passos`. Cada passo tem `em` (o componente aonde a requisição
chega), `texto` (o que acontece ali) e, opcional, `segue` (ver "Outro repositório"). Entre um passo e
o seguinte, o caminho sai das ligações: o mais curto, andando nos dois sentidos, e no empate vale a
ordem das ligações no arquivo. Andar contra a seta é a resposta voltando. Assim o fluxo não precisa
listar cada salto: no exemplo, o passo do Nginx passa pelo Caddy sozinho.

## Os ícones

Do Lucide, pelo nome. Só estes entram no vlauncher; um nome fora da lista vira a caixa (box).

- Quem usa: `user`, `users`, `laptop`, `smartphone`, `monitor`
- Borda e rede: `globe`, `cloud`, `lock`, `shield`, `gauge`, `network`, `route`
- Aplicação: `server`, `app-window`, `code`, `cpu`, `box`, `container`, `layers`, `workflow`, `bot`, `brain`
- Dados: `database`, `hard-drive`, `zap`, `archive`, `folder`, `file-text`, `image`, `search`
- Mensagens e tempo: `mail`, `message-square`, `send`, `bell`, `webhook`, `inbox`, `clock`, `calendar`
- Domínio: `credit-card`, `chart-line`, `map-pin`, `anchor`, `cloud-sun`, `key`, `git-branch`, `rocket`

## Como desenhar

- Antes de escrever, leia o docker compose, os Dockerfile, o README, o `.env.example` e as entradas
  do código (o servidor e as rotas, os jobs, os clientes das APIs de fora).
- As zonas são onde cada coisa roda: o aparelho de quem usa, a máquina, a VPS ou a nuvem, os serviços
  de fora.
- A grade vai da esquerda para a direita, no sentido da requisição: quem usa, a borda (o proxy, a
  CDN), o app, os dados, e os serviços de fora à direita. Dê a cada zona um bloco de colunas e linhas
  só dela: a zona é o retângulo que cobre as células dos cartões dela, e duas zonas que se cruzam dão
  aviso.
- Nomes curtos ("Redis", "API Fastify") e o papel em poucas palavras ("tempo por 1 h, mar por 3 h").
- De dois a quatro fluxos, os caminhos principais, com uma frase em cada passo.

## O vivo

Com `vivo`, o cartão ganha um ponto que acende quando aquilo está rodando na máquina do usuário:
ciano rodando, âmbar subindo, vermelho com falha, vazio parado.

- `servico`: o nome do serviço no docker compose de desenvolvimento (o que sobe na máquina, não o de
  produção). O vlauncher pergunta ao Docker pelos contêineres desse compose, na pasta do app ou numa
  subpasta dela (vale o `docker compose -f infra/compose.yml`), fora as outras worktrees do app.
- `porta`: a porta em que ele escuta no desenvolvimento. Acende quando o app, rodando pelo vlauncher
  naquela pasta, escuta nela.
- O que não roda na máquina (o navegador, uma API de fora) fica sem `vivo`.

## Outro repositório

Um sistema dividido em repositórios (o front num, a API noutro) tem um mapa em cada um, e cada mapa
mostra o outro repositório num cartão:

- `repositorio`, no componente: o nome da pasta do outro repositório (ou o nome do app no vlauncher).
  No mapa do app sozinho, o cartão fica tracejado, com "↗ em loja-api", e abre o mapa daquele app. No
  subgrupo (os apps de um sistema juntos no vlauncher), os mapas viram um só: o cartão some, e as
  setas que chegavam nele passam a chegar na `entrada` do outro mapa.
- `entrada`, no mapa: o componente onde chega quem vem de outro repositório (o proxy, a API). Sem
  ela, a seta chega na borda do outro mapa, com um aviso.
- A ordem dos quadros no subgrupo segue as setas: quem chama fica à esquerda. A seta que chega no
  cartão de referência diz que este app chama o outro; a que sai dele diz que o outro chama este. Por
  isso a API pode ter o cartão do front, com a seta saindo dele para a `entrada`, sem mudar a ordem.
- `segue`, num passo: o id de um fluxo do outro mapa. Ele vai no passo que fica no cartão de
  referência (o `em` é o componente com `repositorio`), como o "O pedido vai para a API" do exemplo
  abaixo; em outro passo, o `segue` não faz nada. No mapa juntado, o passo dá lugar aos passos daquele
  fluxo, e depois o fluxo continua. No mapa sozinho, a legenda diz que ele continua no outro.

Os ids valem dentro de cada mapa: os dois podem ter um `api`. No `loja-front`:

```json
{
  "versao": 1,
  "componentes": [
    { "id": "navegador", "nome": "Navegador", "papel": "a loja em React", "icone": "laptop", "coluna": 0, "linha": 0 },
    { "id": "api", "nome": "loja-api", "papel": "a API, no outro repositório", "icone": "server",
      "coluna": 1, "linha": 0, "repositorio": "loja-api" }
  ],
  "ligacoes": [{ "de": "navegador", "para": "api", "rotulo": "/api" }],
  "fluxos": [{
    "id": "comprar", "nome": "Fechar a compra",
    "passos": [
      { "em": "navegador", "texto": "Você confirma o carrinho." },
      { "em": "api", "texto": "O pedido vai para a API.", "segue": "criar-pedido" },
      { "em": "navegador", "texto": "A tela de obrigado mostra o número do pedido." }
    ]
  }]
}
```

Na `loja-api`, `"entrada": "nginx"` e o fluxo `criar-pedido` (Nginx, API, Postgres). No mapa juntado,
o "Fechar a compra" anda pelo navegador, pelos três passos do `criar-pedido` e volta ao navegador.

O `segue` e o `repositorio` só são conferidos no mapa juntado, com `vl arquitetura --validar <subgrupo>`
(ver "Conferir e mostrar"). Num app sozinho, um `segue` para um fluxo que não existe e um `repositorio`
que não casa com nenhum app passam sem aviso.

## Criar o mapa

Quando o usuário pedir (ou pelo botão "Gerar com o Claude Code" do vlauncher):

1. Leia o projeto (ver "Como desenhar") e escreva o `docs/arquitetura.json`, com o `conferido` de
   hoje.
2. Confira com `vl arquitetura --validar` e corrija o que ele apontar.
3. Acrescente ao CLAUDE.md do projeto (e crie o arquivo, se não houver) esta linha:

```markdown
A arquitetura deste projeto está desenhada em `docs/arquitetura.json`, o mapa que o vlauncher mostra.
Quando uma mudança mexer na arquitetura (serviço, banco, cache, fila, job, API de fora, proxy, deploy,
portas), atualize o mapa no mesmo commit, seguindo a skill `vlauncher-arquitetura`.
```

O CLAUDE.md entra em toda sessão naquela pasta: a linha vale mesmo quando esta skill não vem à
lembrança, e vale para outra pessoa ou outro agente no repositório.

## Conferir e mostrar

O vlauncher confere o arquivo com as mesmas regras do canvas, pelo `vl`, a linha de comando dele:

```bash
"$LOCALAPPDATA/vlauncher/vl.exe" arquitetura --validar
```

No PowerShell, com `&` na frente: `& "$LOCALAPPDATA/vlauncher/vl.exe" arquitetura --validar`.

| Para | Comando |
| --- | --- |
| conferir o mapa do app da pasta atual, na worktree em que você está | `vl arquitetura --validar` |
| conferir o de outro app, pelo nome (um pedaço basta, sem acento) | `vl arquitetura --validar loja` |
| conferir os mapas de um subgrupo e as referências entre eles | `vl arquitetura --validar <subgrupo>` |
| mostrar o mapa ao usuário (traz o vlauncher com o canvas aberto) | `vl arquitetura` |

(Em todos, `vl` é o caminho completo acima.)

O `--validar` responde "ok: 10 componentes, 9 ligações, 2 fluxos." (e os avisos, se houver) ou a
lista de problemas, e sai com código 1 só quando há erro. Fora de um app do launcher, ele confere o
`docs/arquitetura.json` da pasta atual. Com `--json`, a resposta vem em JSON. Com o vlauncher fechado,
o `vl` o abre na bandeja.

- Erro (a parte com erro fica de fora do desenho; corrija antes de terminar): o JSON que não abre, a
  `versao` que falta ou não é um inteiro a partir de 1 (ou é maior que 1), a lista `componentes` que
  falta ou não é uma lista, um componente sem `id` ou sem `nome`, um `id` repetido, uma ligação ou um
  passo que cita um componente que não existe.
- Aviso (desenha assim mesmo, mas vale arrumar): `zonas`, `ligacoes`, `fluxos`, `passos`,
  `tecnologias` ou `pastas` que não são uma lista (ficam de fora), um componente só com a `coluna` ou
  só com a `linha`, dois cartões na mesma célula, zonas que se sobrepõem, um ícone fora da lista (no
  componente ou na zona), uma zona que não existe, a `porta` do `vivo` que não é um número de 1 a
  65535 (`"3333"`, em texto, não vale), uma pasta fora da pasta do app (que não abre no VS Code), um
  `rotulo` com mais de 24 caracteres (a pílula corta o resto), um passo sem caminho pelas ligações, uma
  `entrada` que não existe. No subgrupo, também o mapa que não
  diz a `entrada` (quando outro aponta para ele) e um `segue` que não acha o fluxo no outro mapa.

Num sistema em vários repositórios, confira também pelo subgrupo: é só no mapa juntado que o `segue` e
o `repositorio` são conferidos. Mesmo ali, um `repositorio` que não casa com nenhum app do subgrupo
continua como cartão, sem aviso (pode ser um repositório de fora): confira que ele é o nome da pasta do
outro repositório (ou o nome do app no vlauncher).

Para mostrar o mapa, o `vl arquitetura` (com o nome do app ou do subgrupo, se não for o da pasta
atual) traz o vlauncher com o canvas aberto. Aberto, o canvas redesenha sozinho quando o arquivo muda.

Se o `vl.exe` não existir, o vlauncher não está instalado: mantenha o mapa assim mesmo, seguindo esta
skill, e confira o JSON com cuidado. Ele vale para quando o usuário instalar o vlauncher, e para quem
ler o repositório.
