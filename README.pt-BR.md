# Dontpad Live Sync

**Versão 0.1.0 — MVP** · Compartilhe o documento ativo do VS Code em uma página do Dontpad durante uma aula, com sincronização conservadora e proteções de privacidade.

> Esta é uma integração experimental e não oficial. O projeto não é afiliado nem endossado pelo Dontpad, e o serviço não oferece uma API pública documentada para esta integração.

## Instalação local

Baixe ou gere o VSIX e instale-o no VS Code:

```sh
code --install-extension dist/dontpad-live-sync-0.1.0.vsix
```

Recarregue o VS Code se solicitado.

## Início rápido

1. Abra o documento que deseja compartilhar e execute **Dontpad: Configurar página de destino** na Paleta de Comandos. Selecione a URL base `https://dontpad.com/` (ou a alternativa `www` oferecida) e informe um sufixo, por exemplo `aularesidencia`. O endereço resultante será `https://dontpad.com/aularesidencia`.
2. Execute **Dontpad: Iniciar transmissão** (Start Sync) na Paleta de Comandos e leia/confirme o aviso da primeira publicação. A extensão verifica o conteúdo remoto antes de sincronizar e pede confirmação se o início puder sobrescrever conteúdo existente.

A barra de status mostra o estado atual da sincronização; selecione-a para acessar ações de estado. Use **Dontpad: Pausar** e **Dontpad: Retomar** para pausar e retomar. Se a página remota mudar durante a sincronização, a extensão preserva o conflito e oferece a ação de um clique **Sobrescrever**; use-a somente se quiser substituir o conteúdo remoto. **Dontpad: Encerrar transmissão** interrompe a sincronização.

## Avisos importantes de privacidade e limites do serviço

- As páginas do Dontpad são públicas para quem conhece a URL e podem ser editadas por essas pessoas. O serviço não oferece histórico da página para recuperação. A URL não é secreta nem funciona como controle de acesso.
- Não compartilhe segredos, credenciais, dados pessoais, registros de alunos ou qualquer conteúdo confidencial. A detecção de possíveis segredos é uma proteção adicional, não uma garantia de identificação.
- Redes escolares frequentemente compartilham um mesmo endereço IP por NAT. Outros usuários do mesmo IP público podem contribuir para limites do serviço; a troca de página também pode acionar um cooldown de 10 minutos na extensão. Uma resposta `429` pode impedir a sincronização até que o serviço volte a permitir requisições.
- A extensão não contorna CAPTCHA, HTTP `429`, limites de requisição nem outras restrições do serviço. Pare e aguarde em vez de tentar outra rota.
- O projeto é experimental e não oficial; pode deixar de funcionar se o serviço mudar.

## Licença

[MIT](LICENSE). A licença não implica endosso ou autorização do Dontpad.
