import axios from 'axios';
import { AppState, AppStateStatus } from 'react-native';
import { ENV } from '../config/env';

/**
 * Shared network status manager with:
 * - Active background health probing when offline
 * - Seamless automatic reconnection event emission
 * - AppState foreground recovery check
 * - Reconnection handler subscription for hooks & screens
 */

export type NetworkStatus = 'ONLINE' | 'OFFLINE' | 'RECONNECTING' | 'SERVER_UNREACHABLE';

class NetworkStateManager {
  private status: NetworkStatus = 'ONLINE';
  private wasOffline = false;
  private listeners: Set<(status: NetworkStatus) => void> = new Set();
  private reconnectListeners: Set<() => void> = new Set();
  private lastChecked: number = Date.now();
  private probeTimer: ReturnType<typeof setInterval> | null = null;
  private isProbing = false;

  constructor() {
    try {
      AppState.addEventListener('change', (state: AppStateStatus) => {
        if (state === 'active' && (this.status === 'OFFLINE' || this.status === 'SERVER_UNREACHABLE')) {
          this.checkConnectivity().catch(() => {});
        }
      });
    } catch {
      // Ignored in test/headless environments
    }
  }

  getStatus(): NetworkStatus {
    return this.status;
  }

  isOnline(): boolean {
    return this.status === 'ONLINE';
  }

  setStatus(newStatus: NetworkStatus): void {
    if (this.status === newStatus) return;

    const previousStatus = this.status;
    this.status = newStatus;
    this.lastChecked = Date.now();

    if (newStatus === 'OFFLINE' || newStatus === 'SERVER_UNREACHABLE') {
      this.wasOffline = true;
      this.startProbing();
    } else if (newStatus === 'ONLINE') {
      this.stopProbing();
      if (this.wasOffline || previousStatus === 'OFFLINE' || previousStatus === 'RECONNECTING' || previousStatus === 'SERVER_UNREACHABLE') {
        this.wasOffline = false;
        this.triggerReconnectHandlers();
      }
    }

    this.listeners.forEach(fn => fn(this.status));
  }

  setOnline(): void {
    this.setStatus('ONLINE');
  }

  setOffline(): void {
    this.setStatus('OFFLINE');
  }

  setReconnecting(): void {
    this.setStatus('RECONNECTING');
  }

  setServerUnreachable(): void {
    this.setStatus('SERVER_UNREACHABLE');
  }

  subscribe(listener: (status: NetworkStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  /**
   * Subscribe a callback to be invoked whenever network connectivity recovers.
   * Used by useAsync and data screens to automatically re-fetch live data.
   */
  onReconnect(callback: () => void): () => void {
    this.reconnectListeners.add(callback);
    return () => this.reconnectListeners.delete(callback);
  }

  private triggerReconnectHandlers(): void {
    this.reconnectListeners.forEach(fn => {
      try {
        fn();
      } catch {
        // Safe callback execution
      }
    });
  }

  private startProbing(): void {
    if (this.probeTimer) return;
    this.probeTimer = setInterval(() => {
      if (this.status === 'OFFLINE' || this.status === 'SERVER_UNREACHABLE' || this.status === 'RECONNECTING') {
        this.checkConnectivity().catch(() => {});
      }
    }, 2500);
  }

  private stopProbing(): void {
    if (this.probeTimer) {
      clearInterval(this.probeTimer);
      this.probeTimer = null;
    }
  }

  /**
   * Active connectivity check.
   * Sends a lightweight request to the API server.
   * If any HTTP response is returned (status <= 500), connectivity is restored.
   */
  async checkConnectivity(): Promise<boolean> {
    if (this.isProbing) return this.isOnline();
    this.isProbing = true;

    try {
      const probeUrl = `${ENV.API_BASE_URL}/properties/featured`;
      await axios.get(probeUrl, {
        timeout: 3500,
        headers: {
          'Cache-Control': 'no-cache',
          Accept: 'application/json',
        },
      });
      this.setStatus('ONLINE');
      return true;
    } catch (err: any) {
      if (err?.response && typeof err.response.status === 'number') {
        this.setStatus('ONLINE');
        return true;
      }
      this.setStatus('OFFLINE');
      return false;
    } finally {
      this.isProbing = false;
    }
  }

  getLastChecked(): number {
    return this.lastChecked;
  }
}

export const networkManager = new NetworkStateManager();
