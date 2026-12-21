# Mecânicas

## Grade
- Arena 15×13 células (borda de paredes fixas, pilares indestrutíveis em posições pares, blocos destrutíveis aleatórios, cantos livres para os spawns).
- Célula de 16×16 px (renderizada em escala inteira).

## Movimentação
- 4 direções, contínua mas alinhada à grade; correção automática de quina (“corner sliding”) para não travar ao virar.
- Velocidade base + incrementos por item (limite máximo).
- Bombas bloqueiam passagem, exceto a que o jogador acabou de colocar enquanto ainda está sobre ela.

## Bombas
- Atributos por jogador: `maxBombs` (inicial 1), `fireRange` (inicial 2).
- Uma bomba por célula; pavio ~2,5 s.
- Explodida por fogo de outra bomba → reação em cadeia imediata.

## Explosões
- Cruz a partir do centro, alcance = `fireRange`.
- Para em paredes fixas; destrói o primeiro bloco destrutível e para nele.
- Mata jogadores e destrói itens expostos nas células atingidas; duração ~0,5 s.

## Itens (saem de blocos destruídos, probabilidade configurável)
| Item | Efeito |
|---|---|
| Bomba extra | `maxBombs` +1 |
| Fogo | `fireRange` +1 |
| Fogo máximo | `fireRange` = máximo |
| Patins | velocidade +1 |
| Chute | chutar bombas, que deslizam até colidir |
| Luva | pegar e arremessar bombas (passam por cima de blocos) |
| Bomba-perfurante | explosão atravessa blocos destrutíveis |
| Bomba-controle | detonação manual |
| Caveira | doença aleatória por 12 s: lento, veloz, controles invertidos, bombas automáticas, sem bombas, pavio curto |
| Colete | imunidade a explosões por 10 s |

Itens ficam escondidos em quantidade fixa por arena (ver `src/shared/stages.ts`). Remote e Perfurante são exclusivos entre si.
Valores padrão (configuráveis em `src/shared/config.ts`): 1 bomba, alcance 2, pavio 2,5 s, limites 8 bombas / alcance 8 / 6 níveis de velocidade.
| Ovo | concede um animal-montaria |

## Animais / montarias (originais, inspirados em SB3–5)
- Ovo → jogador monta um animal de tipo aleatório.
- Montado: ao ser atingido, perde o animal e fica ~1 s invencível (não morre).
- Cada tipo tem habilidade ativa distinta (botão de ação), por exemplo:
  - **Corredor** — investida em linha reta até colidir.
  - **Saltador** — pula 1 bloco/parede.
  - **Empurrador** — empurra blocos destrutíveis uma célula.
  - **Lançador** — chuta bombas por cima de blocos.
  - **Enfileirador** — coloca todas as bombas disponíveis em linha.
- Nomes, visuais e balanceamento finais serão definidos com assets originais.

## Bots
Mapa de perigo (células que serão atingidas e quando), busca BFS por células seguras, coleta de itens, colocação de bombas quando há rota de fuga e alvo (bloco ou inimigo).
