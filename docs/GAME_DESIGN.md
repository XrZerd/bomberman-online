# Game Design

## Visão
Jogo 2D de arena com bombas, em estilo 16 bits, inspirado em Super Bomberman 2 (visual, interface, apresentação) e Super Bomberman 3–5 (animais e habilidades). Todos os assets são originais. Foco em partidas rápidas, caóticas e divertidas, com multiplayer online como funcionalidade central.

## Modos de jogo
1. **Batalha local (vs. bots)** — 1 jogador + até 3 bots; regras idênticas ao online.
2. **Batalha online** — 2 a 4 jogadores (expansível) em salas; vagas livres podem ser preenchidas por bots.
3. **Times** (posterior) — 2x2.
4. **Modo história/normal** — fora do escopo inicial; avaliar depois.

Partida = melhor de N rounds (padrão 3 vitórias). Round com tempo limite; ao final do tempo, a arena se fecha com blocos caindo das bordas para dentro (“sudden death”).

## Fluxo de telas
Título → Menu principal (Batalha local / Online / Opções / Controles) → Seleção de personagem/cor → Seleção de arena → (Lobby online) → Arena → Resultado do round → Resultado final.
Todas as telas compartilham a mesma moldura, fonte bitmap e paleta.

## Personagens
- Bombardeiros originais, proporção “chibi” (cabeça grande, corpo pequeno), cores distintas por jogador (branco, preto, vermelho, azul, depois verde/amarelo…).
- Animações: idle, andar nas 4 direções, colocar bomba, morte, vitória, montado.

## Arenas
Cada arena tem tema e uma regra especial (ex.: gelo escorregadio, esteiras, buracos/teletransporte, plantas). Começar com uma arena “clássica” sem regra especial.

## Identidade
Retrô 16 bits, cores saturadas, contornos escuros, HUD no topo com rostos dos jogadores, contagem de vitórias e relógio. Nada de interface de “site administrativo”.
