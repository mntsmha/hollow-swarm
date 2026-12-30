import Peer, { DataConnection } from 'peerjs';
import {
  CoopRole,
  EnemyArchetypeId,
  EnemyBehaviorState,
  GameState,
  PowerUpKind,
  ProjectileStyle,
  RunStats,
  ShopOffer,
  WeaponAnimPhase,
  WeaponId,
} from '../core/types';
import { XpGemTier } from '../entities/XpGem';
import { TrackingBeamPhase } from './HazardSystem';

const ROOM_PREFIX = 'hollowswarm-v08-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export interface NetWeaponSnap {
  uid: number;
  id: WeaponId;
  t: number; // tier
  aim: number;
  ph: WeaponAnimPhase;
  el: number;
  dur: number;
  ang: number;
  rch: number;
  dir: 1 | -1;
  rec: number;
}

export interface NetPlayerSnap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  mhp: number;
  xp: number;
  xpn: number;
  lvl: number;
  sh: number;
  fa: number;
  fs: 1 | -1;
  la: number;
  wp: number;
  str: number;
  mv: boolean;
  dsh: boolean;
  dcd: number;
  inv: number;
  hfl: number;
  dn: boolean;
  rp: number;
  stl: number;
  shd: number;
  shh: number;
  cln: number;
  w: NetWeaponSnap[];
}

export interface NetCloneSnap {
  id: number;
  o: 1 | 2;
  x: number;
  y: number;
  fs: 1 | -1;
  la: number;
  wp: number;
  str: number;
  mv: boolean;
  lt: number;
  w: NetWeaponSnap[];
}

export interface NetEnemySnap {
  id: number;
  a: EnemyArchetypeId;
  x: number;
  y: number;
  hp: number;
  mhp: number;
  fs: 1 | -1;
  st: EnemyBehaviorState;
  hfl: number;
  sq: number;
  sp: number;
  ap: number;
  wp: number;
  msr: number;
  tp: number;
  tdx: number;
  tdy: number;
  tl: number;
  sc: number;
  si: number;
  sr: number;
  bd: number;
  bw: number;
  ec: number;
  pp: number;
  da: number;
}

export interface NetBurrowSnap {
  id: number;
  a: EnemyArchetypeId;
  x: number;
  y: number;
  el: number;
  dur: number;
  sd: number;
}

export interface NetProjectileSnap {
  o: 'player' | 'enemy';
  st: ProjectileStyle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface NetAcidSnap {
  x: number;
  y: number;
  r: number;
  lt: number;
  mlt: number;
  sd: number;
}

export interface NetGemSnap {
  x: number;
  y: number;
  t: XpGemTier;
  bo: number;
}

export interface NetPowerUpSnap {
  id: number;
  k: PowerUpKind;
  x: number;
  y: number;
  lt: number;
  mlt: number;
  bo: number;
}

export interface NetMeteorSnap {
  id: number;
  x: number;
  y: number;
  r: number;
  f: boolean;
  el: number;
  dur: number;
  sd: number;
}

export interface NetBeamSnap {
  ph: TrackingBeamPhase;
  x: number;
  y: number;
  r: number;
  tm: number;
  dur: number;
  tr: [number, number, number][]; // [x, y, lifetime]
}

export interface NetVfxEvent {
  k: string;
  x: number;
  y: number;
  a?: number;
  b?: number;
  c?: number;
  s?: string;
}

export interface NetWorldSnapshot {
  seq: number;
  st: GameState;
  w: number;
  wt: number;
  wd: number;
  as: number;
  k: number;
  p1: NetPlayerSnap;
  p2: NetPlayerSnap;
  cl: NetCloneSnap[];
  en: NetEnemySnap[];
  pb: NetBurrowSnap[];
  pr: NetProjectileSnap[];
  ap: NetAcidSnap[];
  xg: NetGemSnap[];
  pu: NetPowerUpSnap[];
  mt: NetMeteorSnap[];
  bm: NetBeamSnap;
  ev: NetVfxEvent[];
}

export interface NetShopSync {
  wave: number;
  shards: number;
  rerollCost: number;
  weapons: { uid: number; weaponId: WeaponId; tier: number }[];
  offers: ShopOffer[];
  hostReady: boolean;
  guestReady: boolean;
}

export interface GuestInputState {
  mx: number;
  my: number;
  dash: boolean;
}

export type NetPacket =
  | { t: 'hello'; role: 'host' | 'guest' }
  | { t: 'in'; mx: number; my: number; dash: boolean }
  | { t: 'start' }
  | { t: 'snap'; data: NetWorldSnapshot }
  | { t: 'shop'; data: NetShopSync }
  | { t: 'shop_buy'; offerId: string }
  | { t: 'shop_reroll' }
  | { t: 'shop_sell'; uid: number }
  | { t: 'shop_ready'; ready: boolean }
  | { t: 'gameover'; stats: RunStats }
  | { t: 'bye' }
  | { t: 'ping'; ts: number }
  | { t: 'pong'; ts: number };

export interface NetworkCallbacks {
  onStatusChange: (status: NetworkStatus, code: string) => void;
  onPacket: (packet: NetPacket) => void;
  onDisconnect: (reason: string) => void;
}

export type NetworkStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'disconnected';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * WebRTC Peer-to-Peer Co-op Network System (v0.8):
 * - Primary transport: `peerjs` WebRTC DataConnection with Google STUN ICE servers
 *   (runs 100% serverless on GitHub Pages; negotiates near-0ms local LAN automatically on same Wi-Fi!).
 * - Automatic same-origin BroadcastChannel bridge fallback when both tabs run in the same browser
 *   and PeerJS cloud signaling is unavailable/offline.
 */
export class NetworkSystem {
  public role: CoopRole = 'solo';
  public roomCode = '';
  public status: NetworkStatus = 'idle';
  public transport: 'none' | 'webrtc' | 'local' = 'none';

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private localChannel: BroadcastChannel | null = null;
  private callbacks: NetworkCallbacks;
  private connectTimeoutId: number | null = null;
  private heartbeatIntervalId: number | null = null;
  private lastHeardAt = 0;
  private isClosingIntentionally = false;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public get isConnected(): boolean {
    return this.status === 'connected';
  }

  public get isCoop(): boolean {
    return this.role === 'host' || this.role === 'guest';
  }

  public createRoom(): string {
    this.disconnect(true);
    this.isClosingIntentionally = false;
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.setStatus('creating');

    const peerId = `${ROOM_PREFIX}${this.roomCode}`;

    // 1. Open same-origin BroadcastChannel listener (zero-overhead local tab fallback)
    this.openLocalChannel(this.roomCode);

    // 2. Open real WebRTC PeerJS host
    try {
      const peer = new Peer(peerId, {
        debug: 0,
        config: RTC_ICE_CONFIG,
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.peer !== peer) return;
        if (this.status === 'creating') {
          this.setStatus('waiting');
        }
      });

      peer.on('connection', (incoming) => {
        if (this.peer !== peer) return;
        if (this.transport === 'webrtc' && this.conn?.open) {
          incoming.close();
          return;
        }
        this.attachWebRtcConnection(incoming);
      });

      peer.on('error', () => {
        if (this.peer !== peer) return;
        // Even if public signaling server is unreachable (offline), stay in 'waiting' so local same-browser testing works
        if (this.status === 'creating') {
          this.setStatus('waiting');
        }
      });

      // Fallback transition to 'waiting' if PeerJS signaling takes >2.5s so code is immediately usable
      this.connectTimeoutId = window.setTimeout(() => {
        if (this.role === 'host' && this.status === 'creating') {
          this.setStatus('waiting');
        }
      }, 2200);
    } catch {
      this.setStatus('waiting');
    }

    return this.roomCode;
  }

  public joinRoom(rawCode: string): void {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 4) {
      this.setStatus('error');
      return;
    }

    this.disconnect(true);
    this.isClosingIntentionally = false;
    this.role = 'guest';
    this.roomCode = clean;
    this.setStatus('connecting');

    const targetPeerId = `${ROOM_PREFIX}${clean}`;

    // 1. Try local same-origin tab channel handshake (instant for 2 tabs in same browser!)
    this.openLocalChannel(clean);
    if (this.localChannel) {
      this.localChannel.postMessage({ from: 'guest', packet: { t: 'hello', role: 'guest' } });
    }

    // 2. Connect via real WebRTC PeerJS across devices / LAN / internet!
    try {
      const peer = new Peer({
        debug: 0,
        config: RTC_ICE_CONFIG,
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.peer !== peer || this.isConnected) return;
        const conn = peer.connect(targetPeerId, { reliable: false });
        this.attachWebRtcConnection(conn);
      });

      peer.on('error', () => {
        if (this.peer !== peer || this.isConnected) return;
        // Wait briefly for local fallback or timeout before declaring error
      });
    } catch {
      // Fall through to timeout check
    }

    this.connectTimeoutId = window.setTimeout(() => {
      if (this.role === 'guest' && this.status === 'connecting') {
        this.setStatus('error');
      }
    }, 9000);
  }

  public send(packet: NetPacket): void {
    if (!this.isConnected) return;
    if (this.transport === 'webrtc' && this.conn && this.conn.open) {
      try {
        this.conn.send(packet);
      } catch {
        // Ignore transient send errors; heartbeat handles dead links
      }
    } else if (this.transport === 'local' && this.localChannel) {
      try {
        this.localChannel.postMessage({ from: this.role, packet });
      } catch {
        // Ignore
      }
    }
  }

  public disconnect(silent = false): void {
    this.isClosingIntentionally = true;
    if (this.isConnected) {
      this.send({ t: 'bye' });
    }
    this.clearTimers();

    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    if (this.localChannel) {
      try {
        this.localChannel.close();
      } catch {
        // Ignore
      }
      this.localChannel = null;
    }

    this.transport = 'none';
    this.role = 'solo';
    this.roomCode = '';
    if (!silent) {
      this.setStatus('idle');
    } else {
      this.status = 'idle';
    }
  }

  private attachWebRtcConnection(conn: DataConnection): void {
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      if (this.transport === 'local') {
        // Already bridged locally on same machine
        conn.close();
        return;
      }
      this.clearTimers();
      this.transport = 'webrtc';
      this.lastHeardAt = performance.now();
      this.setStatus('connected');
      this.startHeartbeat();
    });

    conn.on('data', (raw) => {
      if (this.conn !== conn) return;
      this.handleIncomingPacket(raw as NetPacket);
    });

    conn.on('close', () => {
      if (this.conn !== conn || this.transport !== 'webrtc') return;
      this.handleUnexpectedDrop('closed');
    });

    conn.on('error', () => {
      if (this.conn !== conn || this.transport !== 'webrtc') return;
      this.handleUnexpectedDrop('error');
    });
  }

  private openLocalChannel(code: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(`${ROOM_PREFIX}bc-${code}`);
    this.localChannel = ch;

    ch.onmessage = (ev: MessageEvent<{ from: string; packet: NetPacket }>) => {
      if (this.localChannel !== ch) return;
      const msg = ev.data;
      if (!msg || msg.from === this.role) return;

      const pkt = msg.packet;
      if (pkt.t === 'hello') {
        if (this.role === 'host' && pkt.role === 'guest' && this.transport === 'none') {
          this.clearTimers();
          this.transport = 'local';
          this.lastHeardAt = performance.now();
          ch.postMessage({ from: 'host', packet: { t: 'hello', role: 'host' } });
          this.setStatus('connected');
          this.startHeartbeat();
        } else if (this.role === 'guest' && pkt.role === 'host' && this.transport === 'none') {
          this.clearTimers();
          this.transport = 'local';
          this.lastHeardAt = performance.now();
          this.setStatus('connected');
          this.startHeartbeat();
        }
        return;
      }

      if (this.transport === 'local') {
        this.handleIncomingPacket(pkt);
      }
    };
  }

  private handleIncomingPacket(packet: NetPacket): void {
    if (!packet || typeof packet !== 'object' || !('t' in packet)) return;
    this.lastHeardAt = performance.now();

    if (packet.t === 'ping') {
      this.send({ t: 'pong', ts: packet.ts });
      return;
    }
    if (packet.t === 'pong') {
      return;
    }
    if (packet.t === 'bye') {
      this.handleUnexpectedDrop('peer_left');
      return;
    }

    this.callbacks.onPacket(packet);
  }

  private startHeartbeat(): void {
    if (this.heartbeatIntervalId !== null) {
      window.clearInterval(this.heartbeatIntervalId);
    }
    this.heartbeatIntervalId = window.setInterval(() => {
      if (!this.isConnected) return;
      this.send({ t: 'ping', ts: performance.now() });
      if (performance.now() - this.lastHeardAt > 7500) {
        this.handleUnexpectedDrop('timeout');
      }
    }, 2200);
  }

  private handleUnexpectedDrop(reason: string): void {
    if (this.isClosingIntentionally || !this.isConnected) return;
    this.clearTimers();
    this.transport = 'none';
    this.setStatus('disconnected');
    this.callbacks.onDisconnect(reason);
  }

  private clearTimers(): void {
    if (this.connectTimeoutId !== null) {
      window.clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
    if (this.heartbeatIntervalId !== null) {
      window.clearInterval(this.heartbeatIntervalId);
      this.heartbeatIntervalId = null;
    }
  }

  private setStatus(next: NetworkStatus): void {
    this.status = next;
    this.callbacks.onStatusChange(next, this.roomCode);
  }
}
