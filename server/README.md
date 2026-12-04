# LivePad v1 — servidor self-hosted

Servidor de pads de leitura pública e escrita autenticada, implementado com Go 1.24 e somente biblioteca padrão. O protocolo é descrito na [ADR-0003](../docs/adr/0003-self-hosted-livepad-provider.md).

## Protocolo

- `GET /api/v1/pads/{path}` — JSON `path`, `content`, `version`, `updatedAt` (Unix ms) e `languageId`. Um pad inexistente é retornado vazio, com versão/data iguais a zero.
- `PUT /api/v1/pads/{path}` — JSON, por exemplo `{"content":"fmt.Println(\"oi\")","languageId":"go","expectedVersion":0,"force":false}`. Requer `Authorization: Bearer <token>`. O sucesso devolve `version` e `updatedAt`; conflito de versão devolve `409` e `currentVersion`. `force: true` ignora somente o conflito de versão.
- `GET /api/v1/pads/{path}/events` — SSE público com snapshot e atualizações completas `event: pad`.
- `GET /{path}` — página HTML somente leitura.
- `GET /healthz` — health check.

Paths aceitam até 256 caracteres e 10 segmentos ASCII seguros; caminhos reservados são rejeitados. O limite padrão de conteúdo é 65.536 bytes UTF-8. As leituras são públicas; não publique informações confidenciais.

## Executar localmente

```sh
export LIVEPAD_WRITE_TOKEN="$(openssl rand -hex 32)"
export LIVEPAD_DATA_DIR="./data"
go run ./cmd/livepad
```

Variáveis:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `LIVEPAD_ADDR` | `:8080` | Endereço de escuta |
| `LIVEPAD_WRITE_TOKEN` | vazio | Segredo obrigatório para permitir PUT (vazio causa 503) |
| `LIVEPAD_DATA_DIR` | vazio | Diretório opcional para arquivos persistentes; vazio mantém dados só em memória |
| `LIVEPAD_MAX_BYTES` | `65536` | Máximo de bytes UTF-8 por conteúdo |

Cada pad em disco é nomeado pelo SHA-256 do path e salvo por arquivo temporário mais rename atômico. Proteja e inclua o volume em backups. O processo encerra graciosamente em SIGINT/SIGTERM. Não registre token ou conteúdo de pads.

## VPS com Docker e Cloudflare Tunnel

1. Instale/configure Docker e o `cloudflared` na VPS, sem expor a porta 8080 publicamente. Clone o repositório e entre em `server/`.
2. Gere um token aleatório longo e guarde-o como segredo. Por exemplo, no host:

   ```sh
   openssl rand -hex 32
   ```

3. Configure `LIVEPAD_WRITE_TOKEN` no ambiente protegido usado pelo Compose (não o adicione ao Git). Suba o serviço:

   ```sh
   export LIVEPAD_WRITE_TOKEN='TOKEN_ALEATORIO_GERADO'
   docker compose up -d --build
   docker compose ps
   curl --fail http://127.0.0.1:8080/healthz
   ```

   O bind `127.0.0.1:8080:8080` mantém o origin acessível apenas localmente na VPS. Para operação persistente, use um arquivo de ambiente protegido pelo sistema (permissão `0600`) ou o gerenciador de secrets da plataforma.

4. No Cloudflare Zero Trust, crie/edite o Tunnel da VPS e adicione uma rota de host pública `pad.xuxaserver.live` para o serviço local `http://127.0.0.1:8080`. Garanta que o DNS do hostname esteja associado ao Tunnel. O TLS público é terminado pela borda Cloudflare; não crie regra de firewall abrindo a porta 8080.
5. Valide `https://pad.xuxaserver.live/healthz` e uma página de teste, por exemplo `https://pad.xuxaserver.live/turma/aula-01`. Configure o segredo de escrita somente no lado do professor/servidor; compartilhe com alunos apenas a URL pública de leitura.
6. Faça rotação do token se for exposto e reinicie o container. Mantenha backups do volume Docker `livepad-data` e teste restauração.

O servidor não habilita CORS para clientes externos, não fornece uma API de administração e não implementa contas individuais, histórico ou controle de acesso de leitura. O Cloudflare Tunnel não substitui backup ou gestão do segredo.
