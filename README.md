# Bot Brasil RP

Bot modular para Discord, desenvolvido com **Discord.js v14** e **Node.js 24**.

Comandos de barra, registros de eventos do servidor, atribuição automática de cargos e reprodução de música com Lavalink.

## Funcionalidades

- **Comandos de barra:** carregamento automático e organização por categoria.
- **Cargos automáticos:** atribuição de cargos para usuários e robôs quando entram no servidor, com verificações de hierarquia e permissões.
- **Registros do servidor:** criação, alteração e exclusão de canais e cargos; exclusão em massa, edição e exclusão de mensagens.
- **Lista de bloqueio:** bloqueio de usuários por período determinado ou permanente, com motivo e prova opcional.
- **Música:** reprodução por meio de Lavalink e `moonlink.js`.
- **Armazenamento local:** dados em arquivos JSON separados.

## Requisitos

- Node.js 24 ou superior.
- Aplicação de bot criada no [Portal de Desenvolvedores do Discord](https://discord.com/developers/applications).
- Servidor Lavalink configurado para os comandos de música.

## Configuração

1. Instale as dependências:

```bash
npm install
```

2. Configure as variáveis de ambiente no arquivo `.env`:

```env
TOKEN=token_do_bot
OWNER_ID=id_do_desenvolvedor
LOGS_CHANNEL_ID=id_do_canal_de_registros
VOICE_CHANNEL_ID=id_do_canal_de_voz
```

3. Configure os dados de conexão do Lavalink em `Events/Client/moonlinkSetup.js` ou adapte o arquivo para ler as credenciais de variáveis de ambiente.

4. Inicie o bot:

```bash
npm start
```

## Comandos

| Comando | Descrição |
|---|---|
| `/cargo-automatico` | Configura os cargos automáticos. |
| `/configurar-registros` | Define o canal de registros do servidor. |
| `/tocar` | Pesquisa e adiciona uma música à fila. |
| `/pausar` | Pausa a música atual. |
| `/continuar` | Retoma a música. |
| `/pular` | Pula a música atual. |
| `/sair` | Desconecta o bot do canal de voz. |
| `/amor` | Calcula uma compatibilidade entre duas pessoas. |
| `/ping` | Exibe a latência do bot. |
| `/info usuario` | Exibe informações de um usuário. |
| `/lista-bloqueio` | Gerencia a lista de bloqueio (uso exclusivo do desenvolvedor). |
| `/sair-servidor` | Faz o bot sair de um servidor (uso exclusivo do desenvolvedor). |

## Estrutura do projeto

```text
Events/          Eventos do Discord e registros
handlers/        Carregadores de eventos e comandos
slashcommands/   Comandos organizados por categoria
database/        Armazenamento local em JSON
```

## Observações

- Os nomes dos comandos e das opções estão em português do Brasil, sem acentos nos identificadores por exigência da API do Discord.
- Após atualizar os comandos, aguarde o bot iniciar e registrar novamente os comandos de barra.
- Nunca publique o arquivo `.env` nem compartilhe tokens ou senhas.
- O arquivo `DEPLOYMENT-CHECK.md` serve como marcador inofensivo para verificar a sincronização do repositório com a hospedagem.

## Licença

MIT. Consulte o arquivo [LICENSE](./LICENSE).
