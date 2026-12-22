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
| Ovo | concede um animal-montaria aleatório (sem efeito para quem já está montado) |

**Line Bomb não é mais um item**: as fontes só confirmam a habilidade em SB3 (montaria marrom) e o item em outros
jogos da série (Bomberman '94, Bomberman DS). Ficou como habilidade do Tatu.

## Colisões
- Personagens **não** colidem entre si, em nenhuma fase. Paredes, blocos e bombas continuam bloqueando.
- Bomba **chutada** destrói os itens por onde passa, nos dois eixos, e segue. A esteira não faz isso: ela para antes do item.

## Morte e itens
- Cada power-up coletado fica registrado (`Player.collected`); três Bomb Ups = três itens de volta.
  Itens acima do limite do atributo não contam.
- Na morte, os itens caem em células livres, alcançáveis e distintas (`src/shared/drops.ts`), com 1 s de proteção
  contra fogo, e os atributos voltam ao inicial. Se faltarem células livres, o excedente se perde.

## Montarias (`src/shared/mounts.ts`)
Animais e desenhos próprios; as habilidades seguem as cinco montarias de Super Bomberman 3.
Tecla **Montaria** (C ou L).

| Animal | Tipo | Habilidade | Em SB3 |
|---|---|---|---|
| Avestruz | `dash` | corre em linha reta até bater; novo toque interrompe | verde |
| Carneiro | `punt` | lança a bomba à frente 3 células, por cima de blocos | azul |
| Tatu | `line` | solta todas as bombas disponíveis em linha | marrom |
| Sapo | `hop` | pula um bloco ou uma explosão | rosa |
| Javali | `push` | empurra um bloco (com o item escondido) até um obstáculo | amarela |

- Ovos saem de blocos (4 por arena). Um acerto tira só a montaria e dá 1 s de proteção; os power-ups ficam.

## Buracos do Lago Congelado
- A saída é **sorteada** entre os outros buracos, como no Stage 2 de SB2 (os pares fixos são da fase 6 daquele jogo).
- O trajeto é visível: mergulho (0,3 s), rolagem a 9 células/s por um túnel em L e salto para fora.
  O túnel é translúcido e fica logo acima do piso, atrás de blocos, itens, bombas e personagens.
- No túnel, o personagem não recebe comandos nem dano (decisão nossa; as fontes não confirmam a imunidade).
- Se a saída tiver virado parede de pressão, sai por outro buraco.

## Bots
Mapa de perigo (células que serão atingidas e quando), busca BFS por células seguras, coleta de itens, colocação de bombas quando há rota de fuga e alvo (bloco ou inimigo).
Com controle remoto, o bot detona quando há inimigo ou bloco no alcance e ele está a salvo, e nunca espera para sempre
(`src/shared/ai/tactics.ts`).
