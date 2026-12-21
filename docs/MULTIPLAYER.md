# Multiplayer

## Arquitetura
- **Servidor autoritativo** (Node + Socket.IO). O servidor roda a simulação de `src/shared` em tick fixo e é a única fonte da verdade.
- Clientes enviam **apenas inputs**, um por tick (direção, bomba, ação), com número de sequência; o servidor consome um por tick e confirma o último aplicado (`ack`).
- Servidor envia **snapshots** do estado a 30 Hz (`SNAPSHOT_EVERY` = 2 ticks) + **eventos** (bomba colocada, explosão, bloco destruído, item, morte, fim de round).
- Cliente: predição do próprio movimento com reconciliação; interpolação dos demais jogadores.

## Salas
- Criar sala (código curto de 4–6 caracteres) ou entrar por código / lista de salas públicas.
- Host define arena, nº de vitórias, tempo, itens habilitados, bots nas vagas livres.
- Estados: `lobby → countdown → playing → roundEnd → matchEnd → lobby`.
- Jogadores marcam “pronto”; partida inicia quando todos estão prontos.

## Sincronização
Jogadores (posição, direção, atributos, montaria, vivo/morto), bombas, explosões, blocos, itens, montarias, relógio e placar — tudo calculado no servidor.

## Desconexões
- Desconexão no lobby: remove o jogador; host migra se necessário.
- Durante a partida: janela de reconexão (ex.: 15 s) com o personagem parado; expirado, é eliminado do round (ou substituído por bot, configurável).
- Resultado final enviado a todos e exibido igualmente.

## Segurança/estabilidade
Validação de inputs (taxa, formato), nenhum estado de jogo aceito do cliente, tipos de mensagens compartilhados em `shared`.
