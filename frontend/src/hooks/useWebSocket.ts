import { useEffect, useRef, useCallback } from 'react';
import { useAuthStore } from '../store/authStore';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

// ─── WebSocket hook ───────────────────────────────────────────────────────────
// Connects to ws://[current host]/ws — works on any port since same origin.

const WS_URL = `ws://${window.location.host}/ws`;
const RECONNECT_DELAY = 3000;

export function useWebSocket() {
  const { accessToken, isAuthenticated } = useAuthStore();
  const qc     = useQueryClient();
  const wsRef  = useRef<WebSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (!isAuthenticated || !accessToken) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(accessToken)}`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.debug('[WS] Connected');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { event: string; data: any };

        switch (msg.event) {
          case 'notification':
            // Show toast + invalidate notifications cache
            toast(msg.data?.message ?? 'You have a new notification', { icon: '🔔' });
            qc.invalidateQueries({ queryKey: ['notifications'] });
            qc.invalidateQueries({ queryKey: ['applications'] });
            break;
          case 'application_updated':
            qc.invalidateQueries({ queryKey: ['applications'] });
            break;
          case 'interview_scheduled':
            toast('Interview scheduled!', { icon: '📅' });
            qc.invalidateQueries({ queryKey: ['interviews'] });
            qc.invalidateQueries({ queryKey: ['notifications'] });
            break;
          case 'connected':
            console.debug('[WS] Authenticated', msg.data);
            break;
          default:
            console.debug('[WS] Event:', msg.event, msg.data);
        }
      } catch (e) {
        console.warn('[WS] Parse error', e);
      }
    };

    ws.onclose = (event) => {
      console.debug('[WS] Disconnected', event.code);
      if (event.code !== 1000 && isAuthenticated) {
        // Reconnect unless intentional close
        timerRef.current = setTimeout(connect, RECONNECT_DELAY);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [accessToken, isAuthenticated, qc]);

  useEffect(() => {
    connect();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (wsRef.current) {
        wsRef.current.close(1000, 'Component unmount');
        wsRef.current = null;
      }
    };
  }, [connect]);
}
