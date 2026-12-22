# Multiplayer

## Arquitetura
- **Servidor autoritativo** (Node + Socket.IO). O servidor roda a simulação de `src/shared` em tick fixo e é a única fonte da verdade.
- Clientes enviam **apenas inputs**, um por tick (direção, bomba, ação), com número de sequência; o servidor consome um por tick e confirma o último aplicado (`ack`).
- Servidor envia **snapshots** do estado a 30 Hz (`SNAPSHOT_EVERY` = 2 ticks) + **eventos** (bomba colocada, explosão, bloco destruído, item, morte, fim de round).
- Cliente: predição do próprio movimento com reconciliação; interpolação dos demais jogadores.

## Dois modos de hospedagem
- **Servidor dedicado** (`npm run server`): Socket.IO.
- **Anfitrião no navegador** (estilo "listen server"): o `GameHub` (`src/server/hub.ts`) é o mesmo
  código do servidor, rodando na aba de quem cria a sala. Os convidados conectam por WebRTC
  (PeerJS; o servidor público de sinalização só faz o "aperto de mão", os dados vão direto entre
  os PCs). O relógio da simulação roda num Worker, para continuar a 60 Hz com a aba em segundo
  plano. O anfitrião joga com latência zero; os convidados têm a latência até ele.
- Banda medida: snapshot médio de ~2,3 KB (pico ~4,2 KB) a 30 Hz ≈ 69 KB/s por convidado,
  ~1,6 Mbit/s de upload do anfitrião com 3 convidados. Aceitável em banda larga doméstica.
- Ao entrar com código, o cliente tenta primeiro a sala P2P e depois o servidor.

## Salas
- Criar sala (código curto de 4–6 caracteres) ou entrar por código / lista de salas públicas.
- Host define arena, nº de vitórias, tempo, itens habilitados, bots nas vagas livres.
- Estados: `lobby → countdown → playing → roundEnd → matchEnd → lobby`.
- Jogadores marcam “pronto”; partida inicia quando todos estão prontos.

## Sincronização
Jogadores (posição, direção, atributos, montaria, vivo/morto), bombas, explosões, blocos, itens, montarias, relógio e placar — tudo calculado no servidor.

Também viajam no snapshot: `motion` (túnel, pulo, investida), `pushed` (blocos em movimento) e os itens espalhados.
A habilidade da montaria é o campo `mount` do input. A predição avança `motion`; a entrada num buraco espera o
servidor, que sorteia a saída.

## Desconexões
- Desconexão no lobby: remove o jogador; host migra se necessário.
- Durante a partida: janela de reconexão (ex.: 15 s) com o personagem parado; expirado, é eliminado do round (ou substituído por bot, configurável).
- Resultado final enviado a todos e exibido igualmente.

## Segurança/estabilidade
Validação de inputs (taxa, formato), nenhum estado de jogo aceito do cliente, tipos de mensagens compartilhados em `shared`.
