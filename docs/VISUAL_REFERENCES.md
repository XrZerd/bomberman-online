# Referências Visuais

> **Status:** 9 capturas do SB2 foram analisadas (seção “Análise das capturas do SB2”, abaixo). SB3, SB4 e SB5 ainda não têm imagens; as informações sobre esses jogos vêm só de descrições em texto.

## Regras
- As capturas são só referência de estilo; as folhas de sprites são usadas só em desenvolvimento (ver “Folhas de sprites recebidas”).
- O projeto é fanmade, pessoal e não comercial (ver `CLAUDE.md`). No build publicado, todos os sprites são desenhos próprios, feitos em código.

## Super Bomberman 2 (SNES, 1994) — referência principal
Fontes: [Wikipedia](https://en.wikipedia.org/wiki/Super_Bomberman_2), [TCRF](https://tcrf.net/Super_Bomberman_2), [Giant Bomb](https://www.giantbomb.com/games/3030-12414/), [Game Developer — retrospectiva](https://www.gamedeveloper.com/design/videogame-classics-super-bomberman-2-snes-)
- Batalha para até 4 jogadores (multitap), ~10 arenas de batalha + 2 ocultas.
- Cada arena tem tema e condição especial: gelo, jardim de flores, esteiras, trincheiras.
- Batalha individual ou em times.
- A observar nas imagens: proporção dos personagens, paleta, HUD superior, molduras de menu, fontes, efeitos de explosão.

### Análise das capturas do SB2 (`references/visual/super-bomberman-2/`)
Obs.: as capturas estão esticadas (cerca de 800×603 a partir de 256×224), então as proporções dos pixels não são exatas.

**Tela-título (`tela-titulo.png`)**
- Céu azul com nuvens em faixas horizontais e prédios cinza nos cantos inferiores.
- Logo grande com degradê de laranja para vermelho, contorno escuro e linhas de velocidade.
- Opções em fonte bitmap amarelo-laranja grossa, com sombra.
- Personagens grandes nas laterais: herói branco à direita e um vilão de armadura amarela à esquerda.
- Para o nosso jogo: criar logo e mascotes originais, mantendo a mesma energia e composição.

**Menus de batalha (`battle-menu.png`, `battle-config-menu.png`, `single-match.png`)**
- Fundo: muro de concreto cinza com crateras e, embaixo, uma rua onde dois bombardeiros (branco e preto) ficam parados com uma bomba entre eles.
- Painel: “lousa” verde-escura com moldura branca, dividida em linhas por traços brancos e com uma coluna estreita à esquerda para o cursor.
- Cursor: seta azul apontando para a direita.
- Texto em três estilos de fonte bitmap com contorno:
  - laranja: rótulos;
  - azul/ciano: opções e valores ON e MAN;
  - vermelho: COM.
- Opções vistas:
  - SINGLE MATCH / TAG MATCH;
  - COM LEVEL (5), BATTLE (3 vitórias), TIME (2:00), G-BOMBER (ON);
  - 1–4 PLAYER, cada um MAN ou COM, com o ícone da cabeça na cor do jogador.

**Seleção de arena (`stage-selection-1.png`, `-2.png`)**
- Mesmo painel verde, com a miniatura do mapa à esquerda e “STAGE”, o número e setas ◀ ▶ à direita.
- Stage 1: clássico, com pilares cinza e tijolos.
- Stage 2: tema de gelo/azul, com buracos escuros (teletransporte com saída sorteada e trajeto visível: [Slippery Tunnel](https://bomberman.fandom.com/wiki/Slippery_Tunnel), [Warp](https://bomberman.fandom.com/wiki/Warp)), blocos marrons e bolas de neve.

**Arena (`stage-1.png`, `power-ups.png`)**
- A arena cobre a tela inteira, abaixo do HUD.
- Bordas de blocos cinza em relevo, iluminados em cima à esquerda; pilares fixos iguais às bordas, em posições alternadas.
- Blocos destrutíveis de tijolo cinza e piso verde-escuro com uma sombra na borda superior de cada célula livre.
- Grade de 15 colunas com bordas, ou seja, 13 colunas jogáveis. Na vertical, vemos 11 linhas jogáveis entre as bordas. Bate com os 15×13 de MECHANICS.md.
- Spawns nos 4 cantos, com 3 células livres em “L”.
- Personagens com cabeça grande, cerca de 1 célula de altura, e sombra elíptica preta no chão.
- Itens: quadrado com moldura vermelha e ícone (vistos: luva azul e foguete/patins). A bomba tem uma variação vermelha com pavio.

**HUD (`HUD.png`)**
- Barra laranja no topo, com a borda vermelha e a lateral listrada.
- Contém: ícone da cabeça de cada jogador (branco, preto, vermelho, azul), placar de vitórias em caixa preta e relógio central `M:SS` em caixa preta.
- Números em fonte bitmap branca.

### Paleta observada (aproximada)
Verde do piso #1E5A32 · cinza dos blocos #8A8A8A/#5C5C5C · laranja do HUD #F8B030 · laranja do texto #F89020 · azul do texto #30A8F8 · lousa verde #3C7840.

### Fases (`stage-*.png`, `sel-*.png`)
Observado: gelo com buracos escuros (teletransporte); água com aberturas na borda (túneis);
trincheira vermelha em anel (pavio); jardim com plataformas; esteiras em volta de uma sala
tecnológica; floresta com cogumelos. No jogo, cada fase reproduz a **mecânica** com layout e
pixel art próprios (água azul + boias verdes, barris + tendas listradas, chapa metálica + caixotes,
troncos + samambaias + cogumelos), sem copiar mapas.

### Capturas adicionais (recebidas depois)
- `death-animation.png`: na morte, o personagem fica com expressão atordoada antes de sumir. No nosso jogo: quadro "atordoado", deformação, giro e fumaça.
- `fire-powerup.png`, `glove-powerup.png`, `kick-powerup.png`, `speed-powerup.png`: ícones sobre um fundo azul com moldura vermelha. Nossos itens usam a mesma ideia de leitura (moldura vermelha, fundo escuro, ícone com contorno), com desenhos próprios.

## Super Bomberman 3 (SNES, 1995) — complementar
Fontes: [Giant Bomb](https://www.giantbomb.com/games/3030-7190/), [Hardcore Gaming 101](https://www.hardcoregaming101.net/super-bomberman-3/), [StrategyWiki](https://strategywiki.org/wiki/Super_Bomberman_3/Controls), [TCRF](https://tcrf.net/Super_Bomberman_3)
- Introduz montarias tipo canguru vindas de ovos; ao ser atingido, perde-se a montaria (com breve invencibilidade) em vez de morrer.
- Cores e habilidades: verde corre até bater; azul chuta a bomba em arco; marrom solta bombas em linha; rosa pula um bloco; amarela empurra um bloco. Fontes: Bomberman Wiki ([SB3](https://bomberman.fandom.com/wiki/Super_Bomberman_3), [Louies](https://bomberman.fandom.com/wiki/Louies)), lidas por resumos de busca, pois as páginas bloqueiam acesso automático.
- Primeiro da série com 5 jogadores.
- Capturas recebidas: `montaria-amarela(-frente).png` e `montaria-verde(-frente).png`. O personagem monta nas costas de um canguru com pés grandes, rabo e orelhas longas. A cor diferencia o animal e a habilidade.

## Super Bomberman 4 e 5 — complementares
- SB4 não tem Louies: os inimigos deixam ovos e servem de montaria ([HG101](https://www.hardcoregaming101.net/super-bomberman-4/)).
- SB5 traz os Louies de volta com cores trocadas e habilidades quase iguais ([HG101](https://www.hardcoregaming101.net/super-bomberman-5/)).

## Personagens do jogo
Seis bombers próprios (`src/client/art/characters.ts`, quadros de 24x32), cada um com enfeite, cores e olhos distintos:
pavio aceso (branco), faixa ninja (preto), chifres (vermelho), barbatana (azul), broto (verde) e antenas em raio (amarelo).

## Folhas de sprites recebidas (uso em desenvolvimento)
As folhas abaixo vêm dos jogos originais. O jogo as usa **apenas no servidor de desenvolvimento** (`npm run dev`): são lidas de
`references/` por `src/client/art/local/`, são versionadas no Git e não entram no build publicado, que usa a arte própria.
Se uma folha faltar, só aquela parte volta para a arte própria (com aviso no console).

| Folha | Uso no jogo local |
|---|---|
| `super-bomberman-2/sprites_recolorivel.png` + `sprites.json` | seis personagens recoloridos, rostos do HUD e animação de morte |
| `super-bomberman-2/bombs.png` | bomba comum, remota (antena), perfurante (espinhos) e chamas (só a primeira paleta) |
| `super-bomberman-2/items.png` | todos os itens, menos o ovo, que não existe na folha |
| `super-bomberman-3/louies.png` | cinco montarias: verde corre, azul chuta, marrom solta linha de bombas, rosa pula, amarelo empurra |

Animações identificadas em cada folha e equivalentes na arte própria:

| Folha | Animações identificadas | No jogo (desenho próprio) |
|---|---|---|
| Bomberman | andar em 4 direções, carregar/arremessar, girar, rolar encolhido, morte, vitória | andar, atordoado, vitória, sentado (3), rolar (4) |
| Bombas | bomba pulsando, chama em centro/braço/ponta | já existiam |
| Itens | ícone em 2 quadros | ícones próprios, mais o ovo |
| Louies | andar frente/costas/lado, pose de habilidade, montado | 5 animais: andar (9) e habilidade (3) |

## O que ainda falta fornecer (em `references/visual/`)
- SB2: arenas 3–10 e as ocultas, explosões (centro, braços, pontas), animação de morte, tela de resultado/vitória, ícones de todos os itens, TAG MATCH.
- Gravações de SB3 mostrando os efeitos das habilidades.
