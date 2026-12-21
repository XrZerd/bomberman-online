import type { DataConnection, Peer as PeerType } from 'peerjs';
import { ROOM_CODE_CHARS, ROOM_CODE_LENGTH } from '../../shared';
import { GameHub } from '../../server/hub';
import { loopbackPair, peerClientLink, peerServerLink, ServerLink } from './links';

/**
 * Prefixo dos ids no servidor público de sinalização do PeerJS. Ele só apresenta os navegadores;
 * o tráfego do jogo vai direto entre eles (WebRTC).
 */
const PEER_PREFIX = 'bomber-online-sb2-room-';

async function loadPeer(): Promise<typeof PeerType> {
  // Carregado sob demanda: quem só joga solo não baixa a biblioteca.
  const mod = await import('peerjs');
  return mod.Peer;
}

function randomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => ROOM_CODE_CHARS[b % ROOM_CODE_CHARS.length]).join('');
}

/** Relógio da simulação em um Worker: timers de Worker não são congelados quando a aba fica em segundo plano. */
function startTicker(onTick: () => void): () => void {
  const src = 'setInterval(() => postMessage(0), 8);';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  try {
    const w = new Worker(url);
    w.onmessage = onTick;
    return () => {
      w.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    // Sem Worker: usa o timer da página (fica lento se a aba sair de foco).
    const id = setInterval(onTick, 8);
    return () => clearInterval(id);
  }
}

/** O navegador do anfitrião hospeda a sala: roda o mesmo hub do servidor dedicado. */
export class HostSession {
  private stopTicker: () => void;
  private constructor(readonly code: string, private readonly peer: PeerType, readonly hub: GameHub) {
    this.stopTicker = startTicker(() => hub.pump(performance.now()));
    peer.on('connection', (conn: DataConnection) => {
      conn.on('open', () => hub.attach(peerClientLink(conn)));
    });
  }

  static async start(): Promise<HostSession> {
    const Peer = await loadPeer();
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = randomCode();
      const peer = new Peer(PEER_PREFIX + code);
      const ok = await new Promise<boolean | 'taken'>((resolve) => {
        peer.once('open', () => resolve(true));
        peer.once('error', (err: { type?: string }) => resolve(err.type === 'unavailable-id' ? 'taken' : false));
        setTimeout(() => resolve(false), 8000);
      });
      if (ok === true) return new HostSession(code, peer, new GameHub({ fixedCode: code }));
      peer.destroy();
      if (ok === false) throw new Error('SEM CONEXÃO COM A REDE P2P');
    }
    throw new Error('NÃO FOI POSSÍVEL GERAR UM CÓDIGO');
  }

  /** Conexão do próprio anfitrião com a sala que ele hospeda. */
  localLink(): ServerLink {
    const { client, hub } = loopbackPair();
    this.hub.attach(hub);
    return client;
  }

  stop(): void {
    this.stopTicker();
    this.peer.destroy();
  }
}

/** Convidado: conecta direto ao navegador do anfitrião pelo código da sala. */
export async function joinPeerRoom(code: string): Promise<{ link: ServerLink; close: () => void }> {
  const Peer = await loadPeer();
  const peer = new Peer();
  await new Promise<void>((resolve, reject) => {
    peer.once('open', () => resolve());
    peer.once('error', () => reject(new Error('SEM CONEXÃO COM A REDE P2P')));
    setTimeout(() => reject(new Error('SEM CONEXÃO COM A REDE P2P')), 8000);
  });
  const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
  try {
    await new Promise<void>((resolve, reject) => {
      conn.once('open', () => resolve());
      peer.once('error', (err: { type?: string }) =>
        reject(new Error(err.type === 'peer-unavailable' ? 'SALA NÃO ENCONTRADA' : 'FALHA NA CONEXÃO DIRETA')));
      // NAT muito restritivo pode impedir a conexão direta (sem servidor TURN).
      setTimeout(() => reject(new Error('FALHA NA CONEXÃO DIRETA')), 10000);
    });
  } catch (err) {
    peer.destroy();
    throw err;
  }
  return { link: peerServerLink(conn), close: () => peer.destroy() };
}
