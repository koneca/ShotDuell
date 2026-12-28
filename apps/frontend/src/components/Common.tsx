import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleAlert,
  Wifi,
  WifiOff,
  ArrowLeft,
  Maximize2,
  Minimize2,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import type { Branding, Team } from '@shotduell/shared';
import { mediaUrl } from '@shotduell/shared';
import { api, message, useApp } from '../services/api.ts';
export function TeamMark({
  team,
  size = 44,
}: {
  team: Pick<Team, 'logoId' | 'emoji' | 'name' | 'color'>;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [team.logoId]);
  return (
    <span
      className="team-mark"
      style={{ width: size, height: size, background: team.color + '20', color: team.color }}
    >
      {team.logoId && !failed ? (
        <img src={mediaUrl(team.logoId)} alt="" onError={() => setFailed(true)} />
      ) : (
        team.emoji || team.name[0]?.toUpperCase() || '?'
      )}
    </span>
  );
}
export function Status() {
  const connected = useApp((s) => s.connected);
  return (
    <span className={'status ' + (connected ? 'online' : 'offline')}>
      {connected ? <Wifi size={16} /> : <WifiOff size={16} />}{' '}
      {connected ? 'Live' : 'Verbindung unterbrochen'}
    </span>
  );
}
export function Alert({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="alert">
      <CircleAlert size={18} />
      <span>{children}</span>
    </div>
  );
}
export function Empty({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty">
      <div className="empty-orb" />
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}
export function Brand({ branding, compact = false }: { branding: Branding; compact?: boolean }) {
  if (!branding.showName && !branding.showLogo && (!branding.subtitle || compact)) return null;
  return (
    <div className="brand">
      {branding.showLogo &&
        (branding.logoId ? (
          <img className="brand-logo" src={mediaUrl(branding.logoId)} alt="" />
        ) : (
          <div className="brand-symbol">
            <i />
            <i />
            <i />
          </div>
        ))}
      {(branding.showName || (branding.subtitle && !compact)) && (
        <div>
          {branding.showName && (
            <div className={'brand-title ' + (compact ? 'compact' : '')}>{branding.name}</div>
          )}
          {branding.subtitle && !compact && <div className="brand-sub">{branding.subtitle}</div>}
        </div>
      )}
    </div>
  );
}
/** Artwork is independent of the content: alpha, fit and foreground mode
 * work identically in the live display and the admin preview. */
export function DisplayArtwork({ branding }: { branding: Branding }) {
  if (!branding.backgroundId) return null;
  return (
    <img
      aria-hidden="true"
      alt=""
      className={'display-artwork artwork-' + branding.backgroundLayer}
      src={mediaUrl(branding.backgroundId)}
      style={{ opacity: 1 - branding.backgroundTransparency / 100, objectFit: branding.backgroundFit }}
    />
  );
}
export function artworkInset(branding: Branding) {
  return branding.backgroundId && branding.backgroundLayer === 'frame' ? branding.frameInset + '%' : '0';
}
export function ScreenTools() {
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  return (
    <div className="actions">
      <Link to="/" className="icon-btn" title="Startseite">
        <ArrowLeft size={20} />
      </Link>
      <button
        className="icon-btn"
        title={full ? 'Vollbild beenden' : 'Vollbild'}
        onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
          else void document.documentElement.requestFullscreen?.().catch(() => {});
        }}
      >
        {full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
      </button>
    </div>
  );
}
export function Upload({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <div className="field">
      <label>{label}</label>
      <div className="upload-row">
        {value && <img className="upload-preview" src={mediaUrl(value)} alt="Vorschau" />}
        <label className="button secondary upload-label">
          <ImagePlus size={16} />
          {busy ? 'Wird geladen …' : 'Bild auswählen'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              setError('');
              try {
                const form = new FormData();
                form.append('file', file);
                const result = await api<{ id: string }>('/media', 'POST', form);
                onChange(result.id);
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && (
          <button
            type="button"
            className="icon-btn"
            title="Bild entfernen"
            onClick={() => onChange(null)}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
