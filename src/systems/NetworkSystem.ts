import Peer, { DataConnection } from 'peerjs';
import {
  CoopRole,
  EnemyArchetypeId,
  EnemyBehaviorState,
  GameState,
  HeroId,
  PowerUpKind,
  ProjectileStyle,
  RunStats,
  ShopOffer,
  StarterWeaponId,
  WeaponAnimPhase,
  WeaponId,
} from '../core/types';
import { XpGemTier } from '../entities/XpGem';
import { TrackingBeamPhase } from './HazardSystem';

const ROOM_PREFIX = 'hollowswarm-v08-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FAST_BUFFER_HIGH_WATER = 32768; // Drop stale fast snapshots if WebRTC queue > 32KB

const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

// ==================== COMPACT ENUM TABLES (INTEGERS OVER WIRE) ====================

export const NET_GAME_STATES: readonly GameState[] = [
  'MENU',
  'PLAYING',
  'WAVE_CLEAR',
  'UPGRADE',
  'PAUSED',
  'GAMEOVER',
];

export const NET_ARCHETYPES: readonly EnemyArchetypeId[] = [
  'swarmer',
  'charger',
  'spitter',
  'burrower',
  'flyer',
  'drone',
  'boss_brood_queen',
];

export const NET_ENEMY_STATES: readonly EnemyBehaviorState[] = [
  'chase',
  'windup',
  'charge',
  'recover',
  'aim',
  'retreat',
  'burrow_dive',
  'burrowed',
  'burrow_warn',
  'prime',
  'boss_charge_windup',
  'boss_charge',
  'boss_volley_windup',
  'boss_slam_windup',
  'boss_entrance',
  'boss_phase_transition',
  'boss_tunnel_dive',
  'boss_tunnel',
  'boss_tunnel_warn',
  'boss_drone_windup',
];

export const NET_HERO_IDS: readonly HeroId[] = ['classic', 'armored', 'swift'];

export const NET_WEAPON_IDS: readonly WeaponId[] = [
  'mushroom_spear',
  'bone_scythe',
  'fast_claw',
  'ember_launcher',
  'spine_shooter',
  'venom_wand',
];

export const NET_ANIM_PHASES: readonly WeaponAnimPhase[] = ['idle', 'windup', 'active', 'recover'];

export const NET_PROJ_STYLES: readonly ProjectileStyle[] = [
  'ember',
  'spine',
  'venom',
  'enemy_acid',
  'enemy_pebble',
  'enemy_ember',
];

export const NET_GEM_TIERS: readonly XpGemTier[] = ['small', 'medium', 'large'];

export const NET_POWERUP_KINDS: readonly PowerUpKind[] = ['stealth', 'clone', 'shield', 'mega_bomb'];

export const NET_BEAM_PHASES: readonly TrackingBeamPhase[] = [
  'inactive',
  'cooldown',
  'telegraph',
  'active',
];

// Compact integer-only event codes (ZERO particles, ZERO dust, ZERO damage numbers over wire!)
export const NET_EV_DIE = 0; // [0, x, y, archIdx]
export const NET_EV_SLASH = 1; // [1, x, y, angX100, reach, dirAndClaw]
export const NET_EV_THRUST = 2; // [2, x1, y1, x2, y2]
export const NET_EV_EXPLODE = 3; // [3, x, y, radius, styleCode (0=drone,1=ember,2=venom)]
export const NET_EV_BOMB = 4; // [4, x, y, radius]
export const NET_EV_POWERUP = 5; // [5, x, y, kindIdx]
export const NET_EV_SHIELD = 6; // [6, x, y]
export const NET_EV_LEVEL = 7; // [7, x, y]
export const NET_EV_REVIVE = 8; // [8, x, y]
export const NET_EV_METEOR = 9; // [9, x, y, radius, isFireBit]
export const NET_EV_DASH = 10; // [10, x, y, dxX100, dyX100]
export const NET_EV_BOSS_INTRO = 11; // [11, x, y]
export const NET_EV_BOSS_SLAM = 12; // [12, x, y, radius]
export const NET_EV_BOSS_CHEST = 13; // [13, x, y]
export const NET_EV_AUTO_REVIVE = 14; // [14, x, y]
export const NET_EV_BOSS_CHARGE = 15; // [15, x, y]
export const NET_EV_BOSS_VOLLEY = 16; // [16, x, y]

// ==================== COMPACT INTEGER TUPLE SNAPSHOT FORMAT ====================

/** [uid, weaponIdx, tier, aimX100, animPhaseIdx, animElMs, animDurMs, atkAngX100, reach, sweepDir, recoilPct] */
export type NetWeaponTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  1 | -1,
  number,
];

/**
 * [x, y, vx, vy, hp, maxHp, xp, xpNext, lvl, shards, faX100, laX100, flags, dcdPct, invCs, hflCs, rpPct, stlDs, shdDs, shh, clnDs, moveSpd, dashCdCs, weapons, heroIdx]
 * flags bitmask: bit0=isMoving, bit1=isDashing, bit2=downed, bit3=facingSign>0
 */
export type NetPlayerTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  NetWeaponTuple[],
  number,
];

/** [id, ownerPlayerId, x, y, flags (bit0=mv, bit1=fs>0), laX100, ltDs, weapons, heroIdx] */
export type NetCloneTuple = [number, 1 | 2, number, number, number, number, number, NetWeaponTuple[], number];

/**
 * [id, archIdx, x, y, hp, maxHp, stateIdx, flags, extraA, extraB]
 * flags bitmask: bit0=facingSign>0, bit1=hitFlash, bit2=squash
 */
export type NetEnemyTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** [id, archIdx, x, y, elCs, durCs] */
export type NetBurrowTuple = [number, number, number, number, number, number];

/** [id, ownerBit (0=player,1=enemy), styleIdx, x, y, vx, vy, r] */
export type NetProjTuple = [number, 0 | 1, number, number, number, number, number, number];

/** [id, x, y, r, ltDs, mltDs] */
export type NetAcidTuple = [number, number, number, number, number, number];

/** [id, x, y, tierIdx] */
export type NetGemTuple = [number, number, number, number];

/** [id, kindIdx, x, y, ltDs] */
export type NetPowerUpTuple = [number, number, number, number, number];

/** [id, x, y, r, isFireBit, elCs, durCs] */
export type NetMeteorTuple = [number, number, number, number, 0 | 1, number, number];

/** [phaseIdx, x, y, r, tmCs, durCs] */
export type NetBeamTuple = [number, number, number, number, number, number];

/** [id, x, y] */
export type NetBossChestTuple = [number, number, number];

/** [id, x, y, r, ltDs, mltDs] */
export type NetSporeCloudTuple = [number, number, number, number, number, number];

/** Compact short event tuple of integers only */
export type NetShortEvent = number[];

export interface NetWorldSnapshot {
  /** Monotonic sequence number (Guest drops stale out-of-order packets) */
  q: number;
  /** GameState index */
  s: number;
  /** Wave number */
  w: number;
  /** Wave time remaining in deciseconds (int) */
  wt: number;
  /** Wave duration in seconds (int) */
  wd: number;
  /** Target wave arena scale x1000 (int 580..1000 — changes ONLY on wave shrink!) */
  as: number;
  /** Total kills */
  k: number;
  /** Player 1 (Host) compact tuple */
  p1: NetPlayerTuple;
  /** Player 2 (Guest) compact tuple */
  p2: NetPlayerTuple;
  /** Clones */
  cl: NetCloneTuple[];
  /** Enemies */
  en: NetEnemyTuple[];
  /** Pending burrows */
  pb: NetBurrowTuple[];
  /** Projectiles */
  pr: NetProjTuple[];
  /** Acid puddles */
  ap: NetAcidTuple[];
  /** XP Gems */
  xg: NetGemTuple[];
  /** Map Power-ups */
  pu: NetPowerUpTuple[];
  /** Sky Meteors */
  mt: NetMeteorTuple[];
  /** Tracking Beam */
  bm: NetBeamTuple;
  /** Boss loot chests */
  bc?: NetBossChestTuple[];
  /** Swift Spore toxic trail clouds */
  sp?: NetSporeCloudTuple[];
  /** Short non-derivable one-shot events (NO particles, NO damage numbers, NO dust) */
  ev: NetShortEvent[];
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
  | { t: 'lobby_loadout'; heroId: HeroId; starterWeapon: StarterWeaponId }
  | { t: 'in'; q: number; mx: number; my: number; d: 0 | 1 }
  | {
      t: 'start';
      p1Hero: HeroId;
      p1Weapon: StarterWeaponId;
      p2Hero: HeroId;
      p2Weapon: StarterWeaponId;
    }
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

export interface NetworkStats {
  role: CoopRole;
  status: NetworkStatus;
  transport: 'none' | 'webrtc' | 'local';
  fastReliable: boolean;
  ctrlReliable: boolean;
  fastChannelOpen: boolean;
  lastSnapBytes: number;
  snapshotsSent: number;
  snapshotsDroppedBackpressure: number;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Dual-Channel WebRTC P2P Co-op Network System (v0.8.1):
 * - Control Channel (`ctrlConn`, `reliable: true`): guaranteed ordered delivery for wave lifecycle,
 *   shop sync, ready flags, dash presses, and game over so nothing can ever stall or desync.
 * - Fast State Channel (`fastConn`, `reliable: false`): non-blocking unreliable/unordered channel
 *   exclusively for 20Hz integer-compressed world snapshots and movement inputs, with sequence numbers
 *   and WebRTC backpressure protection so slow mobile links NEVER freeze or queue-bloat!
 * - Automatic same-origin BroadcastChannel bridge fallback for instant 2-tab local testing.
 */
export class NetworkSystem {
  public role: CoopRole = 'solo';
  public roomCode = '';
  public status: NetworkStatus = 'idle';
  public transport: 'none' | 'webrtc' | 'local' = 'none';

  private peer: Peer | null = null;
  private ctrlConn: DataConnection | null = null;
  private fastConn: DataConnection | null = null;
  private localChannel: BroadcastChannel | null = null;
  private callbacks: NetworkCallbacks;
  private connectTimeoutId: number | null = null;
  private heartbeatIntervalId: number | null = null;
  private lastHeardAt = 0;
  private isClosingIntentionally = false;

  // Diagnostics for verification
  private lastSnapBytes = 0;
  private snapshotsSent = 0;
  private snapshotsDroppedBackpressure = 0;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  public get isConnected(): boolean {
    return this.status === 'connected';
  }

  public get isCoop(): boolean {
    return this.role === 'host' || this.role === 'guest';
  }

  public getNetStats(): NetworkStats {
    return {
      role: this.role,
      status: this.status,
      transport: this.transport,
      fastReliable: false,
      ctrlReliable: true,
      fastChannelOpen: Boolean(this.fastConn?.open),
      lastSnapBytes: this.lastSnapBytes,
      snapshotsSent: this.snapshotsSent,
      snapshotsDroppedBackpressure: this.snapshotsDroppedBackpressure,
    };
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

    // 2. Open real WebRTC PeerJS host accepting dual ctrl (reliable) + state (unreliable) channels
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
        if (incoming.label === 'state') {
          // Fast unreliable state DataConnection
          if (this.fastConn && this.fastConn.open && this.fastConn.peer !== incoming.peer) {
            incoming.close();
            return;
          }
          this.attachFastWebRtcConnection(incoming);
          return;
        }
        // Reliable control DataConnection
        if (this.transport === 'webrtc' && this.ctrlConn?.open) {
          incoming.close();
          return;
        }
        this.attachCtrlWebRtcConnection(incoming);
      });

      peer.on('error', () => {
        if (this.peer !== peer) return;
        if (this.status === 'creating') {
          this.setStatus('waiting');
        }
      });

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

    // 1. Try local same-origin tab channel handshake (instant for 2 tabs in same browser)
    this.openLocalChannel(clean);
    if (this.localChannel) {
      this.localChannel.postMessage({ from: 'guest', packet: { t: 'hello', role: 'guest' } });
    }

    // 2. Connect via real WebRTC PeerJS using DUAL channels:
    //    - 'ctrl'  (reliable: true)  for guaranteed shop/wave/start/gameover/dash events
    //    - 'state' (reliable: false) for non-blocking 20Hz compressed snapshots & joystick inputs
    try {
      const peer = new Peer({
        debug: 0,
        config: RTC_ICE_CONFIG,
      });
      this.peer = peer;

      peer.on('open', () => {
        if (this.peer !== peer || this.isConnected) return;
        const ctrl = peer.connect(targetPeerId, { label: 'ctrl', reliable: true });
        const fast = peer.connect(targetPeerId, { label: 'state', reliable: false });
        this.attachCtrlWebRtcConnection(ctrl);
        this.attachFastWebRtcConnection(fast);
      });

      peer.on('error', () => {
        if (this.peer !== peer || this.isConnected) return;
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

  /**
   * Smart packet router:
   * - Critical lifecycle/shop/dash events -> Guaranteed reliable channel (`ctrlConn`).
   * - High-frequency snapshots & movement inputs -> Unreliable non-blocking channel (`fastConn`).
   */
  public send(packet: NetPacket): void {
    if (packet.t === 'snap' || (packet.t === 'in' && packet.d === 0)) {
      this.sendFast(packet);
    } else {
      this.sendReliable(packet);
    }
  }

  public sendReliable(packet: NetPacket): void {
    if (!this.isConnected) return;
    if (this.transport === 'webrtc' && this.ctrlConn && this.ctrlConn.open) {
      try {
        this.ctrlConn.send(packet);
      } catch {
        // Heartbeat monitors dead links
      }
    } else if (this.transport === 'local' && this.localChannel) {
      try {
        this.localChannel.postMessage({ from: this.role, packet });
      } catch {
        // Ignore
      }
    }
  }

  public sendFast(packet: NetPacket): void {
    if (!this.isConnected) return;

    if (packet.t === 'snap') {
      this.snapshotsSent += 1;
      // Measure compact serialized byte size periodically for diagnostics
      if ((this.snapshotsSent & 7) === 1) {
        try {
          this.lastSnapBytes = JSON.stringify(packet).length;
        } catch {
          // Ignore
        }
      }
    }

    if (this.transport === 'webrtc') {
      const targetConn = this.fastConn && this.fastConn.open ? this.fastConn : this.ctrlConn;
      if (!targetConn || !targetConn.open) return;

      // Backpressure guard: drop stale fast snapshot if WebRTC buffer is congested
      const dc = targetConn.dataChannel;
      if (dc && dc.bufferedAmount > FAST_BUFFER_HIGH_WATER) {
        if (packet.t === 'snap') {
          this.snapshotsDroppedBackpressure += 1;
        }
        return;
      }

      try {
        targetConn.send(packet);
      } catch {
        // Ignore transient fast-channel send errors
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
      this.sendReliable({ t: 'bye' });
    }
    this.clearTimers();

    if (this.fastConn) {
      try {
        this.fastConn.close();
      } catch {
        // Ignore
      }
      this.fastConn = null;
    }
    if (this.ctrlConn) {
      try {
        this.ctrlConn.close();
      } catch {
        // Ignore
      }
      this.ctrlConn = null;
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
    this.lastSnapBytes = 0;
    this.snapshotsSent = 0;
    this.snapshotsDroppedBackpressure = 0;
    if (!silent) {
      this.setStatus('idle');
    } else {
      this.status = 'idle';
    }
  }

  private attachCtrlWebRtcConnection(conn: DataConnection): void {
    this.ctrlConn = conn;

    conn.on('open', () => {
      if (this.ctrlConn !== conn) return;
      if (this.transport === 'local') {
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
      if (this.ctrlConn !== conn) return;
      this.handleIncomingPacket(raw as NetPacket);
    });

    conn.on('close', () => {
      if (this.ctrlConn !== conn || this.transport !== 'webrtc') return;
      this.handleUnexpectedDrop('closed');
    });

    conn.on('error', () => {
      if (this.ctrlConn !== conn || this.transport !== 'webrtc') return;
      this.handleUnexpectedDrop('error');
    });
  }

  private attachFastWebRtcConnection(conn: DataConnection): void {
    this.fastConn = conn;

    conn.on('open', () => {
      if (this.fastConn !== conn) return;
      if (this.transport === 'local') {
        conn.close();
        return;
      }
    });

    conn.on('data', (raw) => {
      if (this.fastConn !== conn) return;
      this.handleIncomingPacket(raw as NetPacket);
    });

    conn.on('close', () => {
      if (this.fastConn === conn) {
        this.fastConn = null;
      }
    });

    conn.on('error', () => {
      if (this.fastConn === conn) {
        this.fastConn = null;
      }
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
      this.sendReliable({ t: 'pong', ts: packet.ts });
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
      this.sendReliable({ t: 'ping', ts: performance.now() });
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
