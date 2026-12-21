# Tech Stack

| Tecnologia | Responsabilidade |
|---|---|
| **TypeScript** | Linguagem única em cliente, servidor e lógica compartilhada. Tipagem estrita (`strict: true`) para estados de jogo, mensagens de rede e entidades. |
| **Phaser 3** | Renderização 2D do cliente: cenas (Boot, Menu, Seleção, Lobby, Arena, Resultado), sprites/animações em pixel art, input (teclado/gamepad), áudio, câmera. Não contém regras autoritativas. |
| **Vite** | Dev server e build do cliente; hot reload; empacotamento de assets. |
| **Node.js** | Runtime do servidor de jogo autoritativo: simulação em tick fixo, salas, validação de entradas. |
| **Socket.IO** | Transporte em tempo real cliente↔servidor: salas, eventos de lobby, envio de inputs e snapshots de estado, detecção de desconexão/reconexão. |

## Estrutura atual
```
src/shared/   # regras puras e determinísticas: grade, bombas, explosões, itens, IA, tipos
src/client/   # Phaser + Vite (cenas, UI, render, input, áudio, arte procedural)
src/server/   # (Etapa 2) Node + Socket.IO, reutilizando src/shared
tests/        # Vitest
```
- Decisão: um único pacote npm em vez de workspaces (menos configuração). `shared` não depende
  de Phaser nem de Socket.IO, então o servidor poderá importá-lo diretamente.
- Testes: Vitest, cobrindo a lógica de `src/shared`.

## Princípios
- Sem dependências desnecessárias.
- Simulação em tick fixo (ex.: 60 Hz) separada da renderização.
- Pixel art renderizada com `pixelArt: true` e escala inteira.
