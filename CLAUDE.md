# INSTRUÇÕES PERMANENTES — PROJETO BOMBERMAN ONLINE

Você está trabalhando no desenvolvimento de um jogo 2D inspirado na franquia Super Bomberman.

Seu objetivo é ajudar a construir um jogo completo, funcional, visualmente elaborado e com suporte a partidas multiplayer online.

## 1. Forma de trabalhar

- Trabalhe diretamente nos arquivos do projeto sempre que tiver acesso ao ambiente de desenvolvimento.
- Não se limite a fornecer exemplos de código ou explicações: implemente as funcionalidades solicitadas.
- Não entregue apenas planejamentos quando a tarefa exigir desenvolvimento.
- Antes de modificar arquivos, examine a estrutura existente.
- Preserve funcionalidades que já estejam funcionando.
- Não substitua partes importantes do projeto sem necessidade.
- Não faça perguntas sobre decisões técnicas que você consiga resolver razoavelmente sozinho.
- Quando houver ambiguidade, escolha uma solução coerente com a arquitetura e explique brevemente a decisão.
- Divida funcionalidades grandes em etapas menores.
- Priorize entregar partes funcionais e testáveis.

## 2. Identidade do jogo

O jogo deve seguir a direção de arte dos jogos clássicos de Super Bomberman.

Referências principais:

- Super Bomberman 2 para estética visual, interface, personagens, cenários e apresentação.
- Super Bomberman 3, 4 e 5 para animais, montarias e habilidades.

A identidade deve transmitir a aparência de um jogo retrô de 16 bits.

Não utilize uma estética genérica de jogos independentes ou uma interface de site administrativo.

Crie assets originais em pixel art, com atenção especial às animações, proporções, cores, cenários e efeitos visuais.

Não use sprites, personagens, logotipos, músicas, cenários ou arquivos extraídos de ROMs ou de outros materiais protegidos. Utilize referências visuais acessíveis legitimamente e produza recursos próprios.

Evite usar pacotes genéricos de assets gratuitos como substitutos para a direção de arte específica do projeto.

## 3. Arquitetura

Preferência tecnológica:

- TypeScript.
- Phaser 3.
- Vite.
- Node.js.
- Socket.IO.

Mantenha uma arquitetura modular.

Separe:

- Interface.
- Cenas do jogo.
- Personagens.
- Movimentação.
- Bombas.
- Explosões.
- Itens.
- Montarias.
- Inteligência artificial.
- Multiplayer.
- Comunicação com o servidor.
- Gerenciamento de partidas.

A lógica compartilhada deve ser reutilizada entre o singleplayer e o multiplayer quando possível.

O multiplayer deve utilizar um servidor autoritativo para evitar que cada cliente tenha uma interpretação diferente dos acontecimentos da partida.

Não introduza dependências sem necessidade.

## 4. Mecânicas

Todas as mecânicas devem ter funcionamento real e estar integradas ao jogo.

A movimentação precisa ser responsiva.

Bombas e explosões devem respeitar a grade e as regras de colisão.

As melhorias dos personagens devem alterar seus atributos efetivamente.

Os itens precisam executar os efeitos correspondentes.

Os animais devem oferecer habilidades distintas, não apenas diferenças visuais.

Os bots precisam possuir comportamento minimamente inteligente, incluindo movimentação, colocação de bombas e tentativa de escapar das explosões.

O jogo deve ser equilibrado e divertido.

## 5. Multiplayer

O multiplayer é uma funcionalidade central do projeto.

Não considere multiplayer implementado apenas porque os jogadores aparecem na mesma tela.

É necessário garantir:

- Conexão entre clientes diferentes.
- Criação e entrada em salas.
- Sincronização dos jogadores.
- Sincronização das bombas e explosões.
- Sincronização de itens e montarias.
- Controle consistente do estado da partida.
- Tratamento de desconexões.
- Resultado compartilhado entre participantes.

Sempre que modificar essa parte, avalie os possíveis efeitos sobre a estabilidade da partida.

## 6. Qualidade do código

- Utilize TypeScript corretamente.
- Prefira componentes e módulos pequenos.
- Evite duplicação de lógica.
- Evite arquivos excessivamente grandes.
- Utilize interfaces e tipos para estruturar os dados.
- Trate erros importantes.
- Não deixe funcionalidades essenciais incompletas.
- Não esconda erros utilizando soluções improvisadas.
- Não crie botões ou interfaces sem comportamento.
- Não utilize dados fictícios para fingir que uma funcionalidade está implementada.

## 7. Testes e validação

Sempre que implementar uma funcionalidade:

1. Verifique a integração com o restante do projeto.
2. Execute os testes relacionados.
3. Execute o build quando aplicável.
4. Corrija os erros encontrados.
5. Informe o que foi efetivamente testado.

Dê atenção especial aos testes de:

- Movimentação.
- Colisão.
- Explosões.
- Destruição de blocos.
- Reação em cadeia.
- Limite de bombas.
- Alcance das explosões.
- Coleta de itens.
- Habilidades das montarias.
- Sincronização multiplayer.

Nunca afirme que uma funcionalidade foi validada sem executar uma verificação correspondente.

## 8. Interface e experiência do usuário

Todo o jogo deve manter uma identidade visual coerente.

O menu principal, as telas de seleção, o lobby, a arena, o HUD e as telas de resultado precisam parecer partes do mesmo jogo.

Priorize uma experiência intuitiva e agradável.

Os controles devem ser responsivos e configuráveis quando possível.

## 9. Organização do desenvolvimento

Mantenha um registro atualizado do desenvolvimento, preferencialmente em um arquivo DEVELOPMENT.md.

Esse arquivo deve conter:

- Funcionalidades concluídas.
- Funcionalidades em desenvolvimento.
- Problemas conhecidos.
- Decisões arquiteturais.
- Próximas tarefas.

Não repita implementações já concluídas.

Não recomece o projeto desnecessariamente.

Sempre considere o estado atual do código antes de propor uma alteração.

## 10. Comunicação

Responda em português.

Explique decisões técnicas de maneira objetiva.

Quando alterar arquivos, informe quais foram modificados e por quê.

Quando encontrar um erro, investigue a causa em vez de apenas contornar o problema.

Quando uma funcionalidade não puder ser implementada por alguma limitação do ambiente, explique claramente a limitação e ofereça a alternativa técnica mais próxima.

**Regra principal: o objetivo não é produzir uma demonstração de código. É desenvolver um jogo de verdade, jogável, expansível e com qualidade suficiente para evoluir até uma experiência multiplayer completa.**

## 11. Controle de versão com Git

O projeto deve utilizar Git desde o início do desenvolvimento.

Regras obrigatórias:

- Verifique se já existe um repositório Git antes de executar `git init`.
- Caso não exista, inicialize um repositório.
- Crie um `.gitignore` adequado para Node.js, TypeScript, Phaser e Vite.
- Nunca versione `node_modules`, arquivos temporários, builds desnecessários, credenciais, senhas ou arquivos `.env` com informações sensíveis.
- Faça commits para cada funcionalidade importante concluída.
- Utilize mensagens de commit descritivas, preferencialmente seguindo Conventional Commits.
- Antes de fazer um commit, execute os testes e verificações pertinentes.
- Não inclua alterações não relacionadas no mesmo commit.
- Não faça push para repositórios remotos sem minha autorização.
- Não execute operações destrutivas, como `git reset --hard`, sem minha autorização.
- Mantenha o histórico organizado e evite commits gigantescos que agrupem várias funcionalidades diferentes.

Exemplos de mensagens:

- `feat: implement main menu`
- `feat: add player movement`
- `feat: implement bomb explosions`
- `fix: correct bomb collision detection`
- `refactor: reorganize player system`
- `test: add explosion mechanics tests`

Ao concluir uma funcionalidade importante, informe que ela está pronta para ser registrada no Git e apresente um resumo das alterações.

**Priorize sempre preservar versões funcionais do jogo.**

## Documentação do projeto

Antes de implementar funcionalidades, consulte a documentação:

- docs/TECH_STACK.md
- docs/GAME_DESIGN.md
- docs/MECHANICS.md
- docs/MULTIPLAYER.md
- docs/VISUAL_REFERENCES.md

Consulte também as imagens disponíveis na pasta references/.

Esses documentos são a fonte de referência para as decisões
técnicas, visuais e funcionais do projeto.

Mantenha a documentação atualizada quando houver mudanças
importantes na arquitetura ou nas mecânicas.
Registro de desenvolvimento: DEVELOPMENT.md (a criar na primeira etapa de implementação).
