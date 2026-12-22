# Bomber Online

Jogo 2D de arena com bombas, em estilo 16 bits, inspirado nos clássicos da era Super Nintendo.
Toda a arte, a fonte, os efeitos sonoros e as músicas são **originais e gerados em código**:
não há sprites, áudio ou mapas extraídos de jogos existentes neste repositório nem na versão publicada.
Em desenvolvimento (`npm run dev`), folhas de sprites colocadas em `references/` substituem parte da arte, só localmente
(ver `docs/VISUAL_REFERENCES.md`).

> Estado atual: **singleplayer jogável contra bots** e **multiplayer online em desenvolvimento** (salas com código, lobby e partidas de 2 a 4 jogadores já funcionam).

## Requisitos

- Node.js 20 ou superior (testado com Node 24)
- npm

## Como rodar

```powershell
npm install
```

```powershell
npm run dev
```

Abra o endereço mostrado no terminal (por padrão `http://localhost:5173`).

### Jogar online

Há dois jeitos de criar uma sala, no menu **Jogar Online**:

- **Hospedar sala** — o seu navegador vira o servidor da partida. Não precisa rodar nada além
  do cliente: os amigos se conectam direto ao seu PC por WebRTC (PeerJS), usando o código de
  4 letras. Para jogar pela internet, eles só precisam abrir a mesma página do jogo
  (ex.: o build publicado em um site estático) e digitar o código. Limitações: mantenha a aba
  aberta (recarregar encerra a sala); redes com NAT muito restritivo (algumas operadoras móveis,
  CGNAT) podem impedir a conexão direta, já que não há servidor TURN.
- **Sala no servidor** — usa o servidor Node dedicado, descrito abaixo. Melhor quando a
  conexão direta falha ou quando ninguém quer depender do PC de um jogador.

Em outro terminal, suba o servidor de jogo (porta 3001):

```powershell
npm run server
```

No menu, escolha **Jogar Online → Criar Sala** e passe o código de 4 letras para os amigos,
que entram com **Entrar em Sala**. Na mesma rede, os outros jogadores abrem
`http://SEU_IP:5173` (o Vite já aceita conexões externas). O cliente procura o servidor no mesmo
host da página, na porta 3001; para outro endereço, defina `VITE_SERVER_URL` ao rodar o cliente.

Para testar como seria jogar pela internet, acrescente `?lag=100&jitter=20` ao endereço do cliente
(100 ms de atraso em cada sentido, com variação de até 20 ms).

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm test` | Roda os testes automatizados das mecânicas (Vitest) |
| `npm run typecheck` | Verifica os tipos do TypeScript |
| `npm run build` | Typecheck + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção |
| `npm run server` | Sobe o servidor online (Socket.IO, porta 3001 ou `PORT`) |
| `npm run server:watch` | Servidor com reinício automático ao editar |

## Controles (padrão)

| Ação | Teclas |
|---|---|
| Mover | Setas ou W A S D |
| Bomba | Espaço, Z ou J |
| Ação (luva / detonador) | X, K ou Shift |
| Habilidade da montaria | C ou L |
| Pausa | Esc ou P |
| Menus | Setas, Enter confirma, Esc volta (o mouse também funciona) |

As teclas principais podem ser redefinidas em **Opções → Controles** e ficam salvas no navegador.

Dicas:
- **Montaria:** pegue um ovo e pressione C. Cada animal tem uma habilidade; ao ser atingido, você perde só ele.
- **Luva:** fique sobre uma bomba e pressione Ação para arremessá-la por cima dos blocos.
- **Controle remoto:** pressione Ação para detonar a bomba mais antiga.
- **Chute:** com o item, ande contra uma bomba para chutá-la.

## Estrutura

```
src/
  shared/        Simulação pura e determinística (sem Phaser): será usada também pelo servidor
    types.ts       Tipos do estado, entradas e eventos
    config.ts      Regras e limites configuráveis
    stages.ts      Arenas e gerador simétrico
    movement.ts    Movimento em grade com correção de quina
    bombs.ts       Bombas, chute, arremesso, cadeia
    explosion.ts   Cálculo da explosão em cruz
    stats.ts       Sistema de atributos e efeitos dos itens
    game.ts        createGame/step: o loop da partida
    ai/            Mapa de perigo e cérebro dos bots
  client/        Phaser 3 + Vite
    art/           Pixel art procedural, fonte bitmap
    audio/         Efeitos e músicas sintetizados (Web Audio)
    render/        ArenaView: desenha o estado do jogo
    scenes/        Título, menus, partida, resultados, opções
    ui/            HUD, painéis de menu, transições
    input/         Teclado do jogo e dos menus
tests/           Testes das mecânicas e da IA
docs/            Documentação de design e técnica
references/      Imagens de referência (somente estudo, não são assets)
```

Mais detalhes em [DEVELOPMENT.md](DEVELOPMENT.md) e na pasta [docs/](docs/).

### Versão publicada

O cliente está em <https://xrzerd.github.io/bomberman-online/>. Lá funciona o modo
**Hospedar sala** (P2P); "Sala no servidor" exige rodar o servidor Node em algum lugar.
Para republicar depois de mudanças: `npm run deploy:pages` (envia o build ao ramo `gh-pages`).
