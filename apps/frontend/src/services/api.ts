import { create } from 'zustand';
import { io } from 'socket.io-client';
import type { Auth, Snapshot } from '@shotduell/shared';
export class ApiError extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}
type State = {
  auth: Auth | null;
  snapshot: Snapshot | null;
  connected: boolean;
  error: string;
  loadAuth: () => Promise<void>;
  refresh: () => Promise<void>;
  setAuth: (a: Auth) => void;
};
let sequence = 0;
let liveConnected = false;
export const useApp = create<State>((set) => ({
  auth: null,
  snapshot: null,
  connected: false,
  error: '',
  setAuth: (auth) => set({ auth }),
  loadAuth: async () => {
    try {
      set({ auth: await api<Auth>('/auth') });
    } catch (e) {
      set({ error: message(e) });
    }
  },
  refresh: async () => {
    const n = ++sequence;
    try {
      const snapshot = await api<Snapshot>('/snapshot');
      if (n === sequence) set({ snapshot, error: '', connected: liveConnected });
    } catch (e) {
      if (n === sequence) set({ error: message(e), connected: false });
    }
  },
}));
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const csrf = useApp.getState().auth?.csrf;
  const headers: Record<string, string> = {};
  if (csrf) headers['X-CSRF-Token'] = csrf;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body ?? {});
  }
  let res: Response;
  try {
    res = await fetch('/api/v1' + path, {
      method,
      headers,
      body: payload,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new ApiError(0, 'Server nicht erreichbar. Bitte Verbindung prüfen.');
  }
  if (!res.ok) {
    const info = await res.json().catch(() => ({ error: res.statusText }));
    if (res.status === 401 && !path.startsWith('/auth/')) void useApp.getState().loadAuth();
    throw new ApiError(res.status, info.error ?? 'Anfrage fehlgeschlagen');
  }
  return res.json();
}
export async function download(path: string, method = 'GET') {
  const headers: Record<string, string> = {};
  const csrf = useApp.getState().auth?.csrf;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const res = await fetch('/api/v1' + path, {
    method,
    headers,
    body: method !== 'GET' ? '{}' : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Download fehlgeschlagen');
  const url = URL.createObjectURL(await res.blob()),
    a = document.createElement('a');
  a.href = url;
  a.download =
    /filename="?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1] ??
    'shotduell-export';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  return (
    h.slice(0, 8) +
    '-' +
    h.slice(8, 12) +
    '-' +
    h.slice(12, 16) +
    '-' +
    h.slice(16, 20) +
    '-' +
    h.slice(20)
  );
}
export function eventPath(path: string, eventId?: string) {
  return (
    path + (eventId ? (path.includes('?') ? '&' : '?') + 'eventId=' + encodeURIComponent(eventId) : '')
  );
}
export function startLive() {
  const { refresh, loadAuth } = useApp.getState();
  void refresh();
  void loadAuth();
  const socket = io({ reconnection: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), 75);
  };
  socket.on('connect', () => {
    liveConnected = true;
    void refresh();
    void loadAuth();
  });
  const disconnected = () => {
    liveConnected = false;
    useApp.setState({ connected: false });
  };
  socket.on('disconnect', disconnected);
  socket.on('connect_error', disconnected);
  socket.on('state:invalidated', (event: { type?: string }) => {
    schedule();
    if (event?.type === 'security:updated' || event?.type === 'state:invalidated') void loadAuth();
  });
  const poll = setInterval(() => {
    void refresh();
  }, 10000);
  return () => {
    clearInterval(poll);
    clearTimeout(timer);
    socket.disconnect();
    disconnected();
  };
}
