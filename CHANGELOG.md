# Histórico de alterações

Todas as alterações relevantes deste projeto são registradas neste arquivo.

O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não lançado]

### Adicionado

- Sistema de música: conexão com Lavalink por meio de `moonlink.js`, registros de eventos do nó, manipuladores de início de faixa e fim da fila, além dos comandos de música.
- Canais de voz temporários: tratamento do evento `voiceStateUpdate` em `temporal-voice.js` para criar canais temporários e excluí-los quando estiverem vazios.
- Configurações `VOICE_CHANNEL_ID` e `voiceChannelId` para definir o canal que inicia a criação de salas temporárias.
- Sistema de lista de bloqueio: comandos para adicionar, remover e listar usuários, com expiração automática dos bloqueios.
- Registros de entrada e saída de servidores (`guildCreate`, `guildDelete`) e comando exclusivo do desenvolvedor para retirar o bot de um servidor pelo ID.
- Arquivos de suporte da comunidade em `.github` (modelos de solicitação, financiamento, política de segurança e suporte), além dos fluxos de integração contínua.
- `README.md` com instruções de configuração, lista de funcionalidades e indicadores do projeto.
- Arquivos `.env.example`, `.gitattributes`, `.editorconfig` e `.nvmrc` para padronizar a configuração local.
- Comando `/info usuario` (`user-info.js`): exibe nome, apelido, tipo de conta, ID, data de criação da conta, data de entrada no servidor e cargos do usuário.

### Alterado

- Tradução da interface do bot para português do Brasil: nomes e descrições dos comandos, opções, respostas, mensagens de erro, incorporações, registros e documentação.
- Atualização das dependências em `package.json`, incluindo `discord.js`, `dotenv`, `eslint` e `globals`.
- Versão mínima do Node.js atualizada de 22 para 24.
- Padronização dos nomes dos comandos e das opções de barra em português, sem acentos nos identificadores, conforme as regras da API do Discord.
- Alteração do nó Lavalink utilizado em `moonlinkSetup.js` para `lavalink.naig.me`.
- O arquivo `moonlinkSetup.js` registra o ID da sessão ao conectar e monitora desconexões e encerramentos do nó.
- Atualização do `canvas` para `^3.2.5`, do `eslint` para `^10.17.0` e do `globals` para `^17.15.0`.
- As variáveis `OWNER_ID` e `LOGS_CHANNEL_ID` são lidas do ambiente em vez de valores fixos de exemplo.

### Corrigido

- Registro repetido de conexão do nó causado pelo encerramento da conexão pelo servidor público Lavalink anterior.
- Exibição da lista de cargos no comando de informações do usuário.
- Verificação de autorização dos comandos exclusivos do desenvolvedor, que anteriormente comparava o ID com um valor de exemplo não substituído.

### Manutenção

- Adicionada a configuração plana do ESLint e corrigidos avisos de análise estática.
- Atualizado o `.gitignore` para ignorar `database/` e arquivos `*.zip`.
- Removidos do controle de versão os arquivos locais de dados de cargos automáticos, lista de bloqueio e registros; `dbManager.js` os recria quando necessário.
- Atualizada a configuração `allowScripts` do `package.json` para `canvas@3.2.5`.
- Atualizados os arquivos de segurança e financiamento da comunidade.

## [0.1.0] - 2026-08-06

### Adicionado

- Estrutura principal do bot: `index.js`, carregador de eventos e carregador de comandos de barra.
- Evento `clientReady` com alternância de atividades e status do bot.
- Evento `interactionCreate` com tratamento de erros.
- Comando `/ping`.
- Sistema de cargos automáticos: configuração de cargos e atribuição automática quando um membro entra no servidor.
- Sistema de registros do servidor: criação, atualização e exclusão de canais e cargos; exclusão em massa, edição e exclusão de mensagens.
- Gerenciador de banco de dados local baseado em arquivos JSON (`dbManager.js`).
