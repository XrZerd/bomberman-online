# Registro de desenvolvimento

## Concluído — Etapa 1 (singleplayer jogável)

- Projeto TypeScript + Phaser 3 + Vite + Vitest configurado.
- **Simulação compartilhada** (`src/shared`), determinística, em passo fixo de 60 Hz:
  - arena 15×13 com bordas, pilares e blocos destrutíveis; gerador simétrico (quadrante espelhado);
  - movimento em grade com correção de quina;
  - bombas com pavio, limite por jogador, passagem pela própria bomba recém-colocada;
  - explosões em cruz interrompidas por paredes, quebra do primeiro bloco, reação em cadeia;
  - itens escondidos em quantidade fixa por arena: Bomb Up, Fire Up, Fogo Máximo, Speed Up, Chute,
    Luva, Controle Remoto, Line Bomb, Bomba Perfurante, Colete (imunidade temporária) e Caveira
    (doenças: lento, veloz, controles invertidos, bombas automáticas, sem bombas, pavio curto);
  - chamas destroem itens expostos;
  - blocos de pressão em espiral no final do tempo; empate quando o tempo acaba;
  - fim de round com vencedor/empate.
- **Bots** com mapa de perigo (considera cadeias), busca em largura com tempo de chegada,
  fuga, coleta de itens, quebra de blocos, ataque, detonação remota e 5 níveis.
  Cada nível tem reflexo (atraso para perceber o perigo), margem de segurança e chance de erro
  próprios. Na fuga, os bots evitam células perto de inimigos, e a ousadia cresce durante o round
  para evitar impasses entre bots (antes, dois bots fugiam juntos até a pressão e empatavam).
- **Cliente:** tela-título animada, partida solo (adversários, nível, vitórias, tempo), seleção
  de personagem (6 cores), seleção de arena (3 cenários: Praça Clássica, Lago Congelado,
  Jardim Florido), HUD, barra de atributos, pausa (continuar/reiniciar/menu), placar entre rounds,
  resultado final com revanche, opções (volume e redefinição de teclas), créditos.
- Arte, fonte bitmap (com acentos), efeitos e músicas originais gerados em código.
- 26 testes automatizados (movimento, colisão, explosões, blocos, cadeia, limites, itens,
  arenas, fim de round, IA).

## Etapa 2 — Multiplayer (em andamento)

Concluído:
- Servidor autoritativo (`src/server`): roda a mesma simulação `step()` a 60 Hz, envia snapshots
  a 30 Hz sem os itens escondidos e recebe só inputs (validados, com limite de mensagens).
- Salas com código de 4 caracteres, 2 a 4 jogadores, cores únicas, anfitrião (migra se sair),
  prontos, configurações do anfitrião (arena, vitórias, tempo, bots, nível COM), bots nas vagas.
- Ciclo: lobby → contagem → round → fim de round → próximo round / campeão → volta ao lobby.
- Desconexão: no lobby remove; na partida, 15 s para reconectar (token na sessionStorage,
  sobrevive a recarregar a página); expirado, o personagem é eliminado. Saída voluntária elimina.
- Cliente: menu online (nome, cor, criar/entrar), lobby, partida com interpolação dos outros
  jogadores, resultado compartilhado.
- Predição do jogador local: o cliente envia um input por tick (60 Hz) com número de sequência; o
  servidor consome um por tick (fila de até 8, fundindo os mais antigos sem perder bomba/ação) e
  devolve no snapshot o último aplicado (`ack`). O cliente parte da posição confirmada e reaplica os
  inputs pendentes com a mesma `movePlayer` (`src/shared/net/prediction.ts`). Bombas não são
  previstas: aparecem após a ida e volta da rede.
- Latência simulada para teste: `?lag=100&jitter=20` na URL do cliente (ms por sentido).
- Testes: 9 da sala (`tests/room.test.ts`) e 1 de integração com clientes Socket.IO reais.
  Verificado no navegador com dois clientes: criar/entrar, prontos, bot, início, movimento
  sincronizado, reconexão depois de recarregar a página no meio do round.

Falta:
- Testar com latência real (internet), 3–4 humanos e sensação de controle a 60 FPS com lag
  (no ambiente de teste o painel do navegador rodava a 2 FPS; a predição foi verificada por script).
- Suavizar correções visuais quando a predição diverge (ex.: bomba de outro jogador surgindo na frente).
- Lista de salas públicas; servir o cliente e o servidor no mesmo processo para deploy.

## Próximas etapas

2. **Etapa 3 — Montarias:** referências de SB3 recebidas (canguru verde e amarelo). Falta
   pesquisar SB4/SB5 e implementar ovos, montar/desmontar e habilidades distintas.
3. **Etapa 4 — Polimento:** regras especiais por cenário (gelo escorregadio, etc.), mais arenas,
   transmissão de doenças por contato, mais animações, gamepad.

## Problemas conhecidos

- Bots ainda podem se prender entre a própria bomba e uma bomba inimiga em corredores estreitos.
- Itens chutados param antes de itens no chão (simplificação).
- Não há suporte a gamepad nem a dois jogadores no mesmo teclado.
- Em abas em segundo plano o navegador reduz a taxa de quadros; o jogo limita o passo
  acumulado a 0,1 s para não "saltar".

## Decisões arquiteturais

- **Um pacote único** com pastas `shared/` e `client/` em vez de workspaces npm: menos
  configuração agora; `shared` não importa Phaser, então poderá ser usado pelo servidor
  (`src/server/`) na Etapa 2 sem mudanças.
- **Simulação por entradas:** `step(state, inputs)` recebe só intenções (direção, bomba, ação).
  Bots e jogadores usam a mesma interface, o que vale também para o servidor.
- **Estado serializável:** apenas arrays e objetos simples (sem `Set`/`Map`), pronto para snapshots.
- **RNG no estado** (mulberry32) para partidas reproduzíveis.
- **Arte procedural:** todos os sprites são desenhados com uma pequena API de pixels
  (`art/pixel.ts`), garantindo originalidade e facilidade de variar paletas.
- Itens escondidos em **quantidade fixa por arena** (em vez de sorteio a cada bloco), o que deixa
  as partidas mais equilibradas.
