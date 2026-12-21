# Bomber Online

Jogo 2D de arena com bombas, em estilo 16 bits, inspirado nos clássicos da era Super Nintendo.
Toda a arte, a fonte, os efeitos sonoros e as músicas são **originais e gerados em código**:
não há sprites, áudio ou mapas extraídos de jogos existentes.

> Estado atual: **Etapa 1 — singleplayer jogável contra bots.** O multiplayer online é a próxima etapa.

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

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm test` | Roda os testes automatizados das mecânicas (Vitest) |
| `npm run typecheck` | Verifica os tipos do TypeScript |
| `npm run build` | Typecheck + build de produção em `dist/` |
| `npm run preview` | Serve o build de produção |

## Controles (padrão)

| Ação | Teclas |
|---|---|
| Mover | Setas ou W A S D |
| Bomba | Espaço, Z ou J |
| Ação (luva / detonador) | X, K ou Shift |
| Pausa | Esc ou P |
| Menus | Setas, Enter confirma, Esc volta (o mouse também funciona) |

As teclas principais podem ser redefinidas em **Opções → Controles** e ficam salvas no navegador.

Dicas:
- **Line Bomb:** com o item, pressione Bomba de novo estando sobre a sua bomba para soltar todas em linha.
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
