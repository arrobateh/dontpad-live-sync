# LivePad v1 — servidor self-hosted

Servidor de pads de leitura pública e escrita autenticada, implementado com Go 1.24 e somente biblioteca padrão. O protocolo é descrito na [ADR-0003](../docs/adr/0003-self-hosted-livepad-provider.md).

## Protocolo

- `GET /api/v1/pads/{path}` — JSON `path`, `content`, `version`, `updatedAt` (Unix ms) e `languageId`. Um pad inexistente ou expirado é retornado vazio, com versão/data iguais a zero.
- `PUT /api/v1/pads/{path}` — JSON, por exemplo `{"content":"fmt.Println(\"oi\")","languageId":"go","expectedVersion":0,"force":false}`. A primeira escrita em um path inexistente ou expirado **não exige token**: cria o pad e retorna `201` com `version`, `updatedAt` e `writeToken` aleatório (32 bytes, 64 caracteres hexadecimais). Guarde esse token: ele é exibido somente nessa resposta. Atualizações exigem `Authorization: Bearer <writeToken>` e retornam `200` sem repetir o token. Token ausente/incorreto retorna `403`; conflito de versão retorna `409` e `currentVersion`; `force: true` ignora somente o conflito de versão.
- `GET /api/v1/pads/{path}/events` — SSE público com snapshot e atualizações completas `event: pad`; nunca inclui o hash do token.
- `GET /{path}` — página HTML somente leitura.
- `GET /healthz` — health check.

**Fluxo zero-config para professores:** escolha e compartilhe um path (por exemplo, `turma/aula-01`) e faça a primeira escrita. O servidor reivindica automaticamente a página e devolve o token de atualização uma única vez. Salve-o em local seguro; não é necessário configurar um token global no servidor. Alunos recebem apenas a URL pública e usam leitura via página web/SSE. Quem reivindicar primeiro um path controla as atualizações desse pad; escolha paths difíceis de adivinhar quando isso for relevante.

Paths aceitam até 256 caracteres e 10 segmentos ASCII seguros; caminhos reservados são rejeitados. O limite padrão de conteúdo é 65.536 bytes UTF-8. As leituras são públicas; não publique informações confidenciais.

## Executar localmente

```sh
export LIVEPAD_DATA_DIR="./data"
go run ./cmd/livepad
```

Variáveis:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `LIVEPAD_ADDR` | `:8080` | Endereço de escuta |
| `LIVEPAD_DATA_DIR` | vazio | Diretório opcional para arquivos persistentes; vazio mantém dados só em memória |
| `LIVEPAD_MAX_BYTES` | `65536` | Máximo de bytes UTF-8 por conteúdo |
| `LIVEPAD_PAD_TTL` | `240h` | TTL de cada pad; expiração lazy e limpeza periódica |
| `LIVEPAD_MAX_PADS` | `2000` | Teto global de pads ativos |
| `LIVEPAD_MAX_MEMORY_PADS` | `200` | Tamanho máximo do cache em memória quando há persistência em disco |
| `LIVEPAD_CREATE_RATE_LIMIT` | `10` | Criações por hora permitidas por IP; não limita atualizações |

A taxa usa janela de uma hora e o IP de `CF-Connecting-IP` quando presente, caso contrário o endereço remoto. Cada pad em disco é nomeado pelo SHA-256 do path e salvo por arquivo temporário mais rename atômico; o hash SHA-256 do writeToken é persistido, nunca o segredo em texto puro. Proteja e inclua o volume em backups. O processo encerra graciosamente em SIGINT/SIGTERM e interrompe também a goroutine de limpeza. Não registre token ou conteúdo de pads.

## VPS com Docker e Cloudflare Tunnel

1. Instale/configure Docker e o `cloudflared` na VPS, sem expor a porta 8080 publicamente. Clone o repositório e entre em `server/`.
2. Suba o serviço sem configurar segredo global:

   ```sh
   docker compose up -d --build
   docker compose ps
   curl --fail http://127.0.0.1:8080/healthz
   ```

   O Compose configura `LIVEPAD_PAD_TTL=240h` e `LIVEPAD_DATA_DIR=/data`, persiste os pads no volume `livepad-data` e mantém o bind `127.0.0.1:8080:8080` acessível apenas localmente na VPS.

3. No Cloudflare Zero Trust, crie/edite o Tunnel da VPS e adicione uma rota de host pública `pad.xuxaserver.live` para o serviço local `http://127.0.0.1:8080`. Garanta que o DNS do hostname esteja associado ao Tunnel. O TLS público é terminado pela borda Cloudflare; não crie regra de firewall abrindo a porta 8080.
4. Valide `https://pad.xuxaserver.live/healthz` e uma página de teste, por exemplo `https://pad.xuxaserver.live/turma/aula-01`. O professor faz a primeira escrita e guarda o `writeToken` retornado; compartilhe com os alunos apenas a URL pública de leitura.
5. Mantenha backups do volume Docker `livepad-data` e teste restauração. O token de escrita não pode ser recuperado caso a resposta da criação seja perdida; nesse caso, aguarde a expiração do pad para reivindicar novamente ou use um path novo.

O servidor não habilita CORS para clientes externos, não fornece uma API de administração e não implementa contas individuais, histórico ou controle de acesso de leitura. O Cloudflare Tunnel não substitui backup ou gestão segura do token por página.

### Executar exemplos no navegador

Em pads Python ou SQL, o botão **Executar** usa a linguagem enviada pelo VS Code e abre um modal centralizado (inicialmente fechado) com a execução, a saída, tabelas de consulta, mensagens de erro e os botões **Parar**, **Executar novamente** e **Fechar**. O botão **Parar** encerra a execução, que também tem um limite de cinco segundos de processamento após o carregamento. A espera por respostas do usuário não consome esse tempo. Fechar o modal (pelo botão **Fechar**, pela tecla `Esc` ou clicando fora) enquanto uma execução está em andamento ou aguardando resposta interrompe imediatamente a execução e encerra o worker com segurança.

- Python usa Pyodide com a biblioteca padrão incluída e inicia um ambiente novo por execução. Quando `input()` pede uma resposta, o modal exibe um campo dedicado dentro da área de saída. Para esse recurso, use HTTPS ou `localhost` e preserve os cabeçalhos `Cross-Origin-Opener-Policy` e `Cross-Origin-Embedder-Policy` no proxy. Pacotes externos ficam fora desse modo.
- SQL usa SQLite em memória. O banco fica disponível entre execuções na mesma aba (inclusive ao fechar e reabrir o modal após uma execução concluída). Fechar ou recarregar a aba, fechar o modal ou clicar em **Parar** com uma consulta em andamento ou atingir o limite de tempo reinicia o banco.
- As dependências são carregadas no primeiro uso de cada linguagem. Todo o processamento acontece no navegador, em um worker sem acesso à rede.

O Dockerfile prepara os arquivos automaticamente. Para testar com `go run` fora do Docker, no diretório `server/`:

```sh
sh execution/install-assets.sh
LIVEPAD_EXECUTION_DIR=execution/assets go run ./cmd/livepad
```
