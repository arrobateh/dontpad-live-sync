# Política de privacidade — Dontpad Live Sync

## Escopo e princípios

A extensão não possui conta própria nem serviço intermediário. O conteúdo só é enviado quando o professor inicia uma sessão, escolhe um documento e confirma o destino. A extensão não coleta dados de estudantes, não envia código para serviços de IA e não mantém cópia persistente do conteúdo do documento.

## Classificação dos dados

| Dado | Tratamento pela extensão |
|---|---|
| Código e texto do documento selecionado | Mantido em memória para sincronização; enviado ao Dontpad apenas durante uma sessão iniciada pelo professor. Não é incluído nos logs. |
| Caminho da página `targetPath` | Configuração do destino, mantida localmente em `globalState` do VS Code; não é enviada a serviços de analytics. |
| Estado, horários, duração, tentativas e códigos HTTP | Podem aparecer nos logs locais para diagnóstico, sem conteúdo, segredo ou URL completa da página. |
| Identificador de sessão e hashes | Dados locais transitórios; hashes não são enviados ao provedor nem registrados desnecessariamente. |
| Dados de estudantes | A extensão não os coleta. O professor deve evitar inserir dados pessoais no conteúdo publicado. |

A extensão não persiste desnecessariamente o conteúdo publicado. O `targetPath` local é configuração operacional, não uma credencial ou mecanismo de controle de acesso.

## Aviso sobre o Dontpad

O Dontpad é um serviço externo, com seus próprios termos, políticas e práticas de retenção. Trate toda página e todo conteúdo enviado como **público**: não há garantia de confidencialidade, exclusividade de acesso, integridade, retenção controlada, exclusão definitiva, histórico ou recuperação de versões. Não publique senhas, tokens, dados pessoais ou conteúdo que exija sigilo.

Como parte da operação do serviço, o Dontpad pode registrar as URLs requisitadas e os endereços IP de origem, além de outros metadados definidos pelo próprio serviço. A extensão não controla esses registros; consulte as condições e políticas atuais do Dontpad antes de utilizá-lo.

## Proteções locais

### Denylist de arquivos

Antes de qualquer leitura remota/publicação, o Privacy Guard bloqueia nomes e caminhos sensíveis. A lista inclui, entre outros:

```text
.env, .env.*
*.pem, *.key, *.p12, *.pfx, *.jks, *.keystore
id_rsa, id_ed25519, .ssh/*
credentials.json, secrets.json
.npmrc, .netrc, .htpasswd, kubeconfig
.aws/credentials
```

A comparação é case-insensitive quando apropriado; regras adicionais podem ser configuradas pelo código. Esta denylist é defesa em profundidade e não substitui a seleção consciente do documento.

### Secret Scanner

O scanner local verifica o conteúdo selecionado antes de iniciar uma sessão e antes de publicar alterações. Procura padrões compatíveis com chaves privadas, tokens, credenciais de nuvem, JWTs, senhas declaradas e strings de conexão com senha. Quando encontra um padrão, bloqueia a sincronização sem reproduzir o valor detectado em mensagens ou logs.

O scanner é heurístico: pode não reconhecer todos os segredos e pode produzir falsos positivos. A ausência de alerta não significa que o conteúdo seja seguro para publicação. Não existe opção para ignorar um segredo detectado durante uma transmissão.

### Workspace Trust

Sessões de publicação devem ser impedidas em workspaces que não sejam confiáveis no VS Code. Confirme a origem e o conteúdo do workspace antes de marcá-lo como confiável.

## Logs e telemetria

Os logs são locais e sanitizados. Podem registrar estado, horário, duração, categoria de erro, código HTTP, tentativas e volume em bytes. Não devem registrar código-fonte, conteúdo de requisições/respostas, senhas, tokens, hashes desnecessários, URL completa da página nem caminhos absolutos desnecessários.

A extensão não possui telemetria própria, analytics, envio de dados a IA, coleta de dados de estudantes ou envio de código a servidores intermediários. As únicas requisições da integração são destinadas aos endpoints autorizados do Dontpad, como parte de uma sessão iniciada pelo usuário. O próprio Dontpad pode registrar URLs e IPs conforme suas políticas.

## Responsabilidade do usuário

O professor escolhe o documento e o destino e é responsável por obter as autorizações necessárias, revisar o conteúdo antes de publicar e cumprir as políticas institucionais e as condições do serviço externo.
