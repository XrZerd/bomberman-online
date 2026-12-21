import { DEFAULT_SERVER_PORT } from '../shared';
import { createGameServer } from './server';

const port = Number(process.env.PORT) || DEFAULT_SERVER_PORT;
const server = createGameServer();

server.http.listen(port, () => {
  console.log(`Servidor Bomber Online ouvindo na porta ${port}`);
});

const shutdown = (): void => {
  void server.close().then(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
