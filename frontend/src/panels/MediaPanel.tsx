import { useState } from 'react';
import { ChevronDown, ExternalLink, Pencil, Tv } from 'lucide-react';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery';
import { PRESET_CHANNELS, parseCustomStream } from '../lib/streams';
import { useOverlayStore } from '../stores/useOverlayStore';

const CHANNEL_KEY = 'wartracker-selected-stream';
const CUSTOM_KEY = 'wartracker-custom-stream-url';
const COLLAPSED_KEY = 'wt-media-collapsed';

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode): the choice lasts for this page.
  }
}

function MediaPanel() {
  const phone = useMediaQuery(PHONE);
  const onView = useOverlayStore((s) => s.mobileView === 'media');
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(CHANNEL_KEY) ?? PRESET_CHANNELS[0].id);
  const [customUrl, setCustomUrl] = useState(() => localStorage.getItem(CUSTOM_KEY) ?? '');
  const [draft, setDraft] = useState(customUrl);
  const [invalid, setInvalid] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');

  const custom = parseCustomStream(customUrl);
  const [editing, setEditing] = useState(selectedId === 'custom' && !custom);
  const channel = selectedId === 'custom' ? custom : (PRESET_CHANNELS.find((c) => c.id === selectedId) ?? PRESET_CHANNELS[0]);
  const folded = collapsed && !phone;

  const select = (id: string) => {
    setSelectedId(id);
    remember(CHANNEL_KEY, id);
    setEditing(id === 'custom' && !custom);
  };
  const fold = (value: boolean) => {
    setCollapsed(value);
    remember(COLLAPSED_KEY, value ? '1' : '0');
  };
  const submit = () => {
    if (!parseCustomStream(draft)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setCustomUrl(draft.trim());
    remember(CUSTOM_KEY, draft.trim());
    setEditing(false);
  };

  if (folded) {
    return (
      <button type="button" className="map-btn media-open" onClick={() => fold(false)}>
        <Tv size={15} strokeWidth={1.75} aria-hidden="true" />
        Canlı yayın
      </button>
    );
  }

  return (
    <section className="media" aria-label="Canlı yayın">
      <div className="media-frame">
        {/* A phone does not download a broadcast nobody has opened. */}
        {channel && !editing && (!phone || onView) ? (
          <iframe
            key={channel.embedUrl}
            src={channel.embedUrl}
            title={`Canlı yayın: ${channel.name}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            // YouTube refuses to play embeds that arrive without a referrer
            // (player error 153); pin the policy so a stricter site-wide default
            // cannot silently break every stream.
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <form
            className="media-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label className="field">
              <span>YouTube bağlantısı ya da video kimliği</span>
              <input
                name="stream"
                autoComplete="off"
                spellCheck={false}
                value={draft}
                placeholder="youtube.com/watch?v=…"
                aria-invalid={invalid}
                aria-describedby={invalid ? 'stream-error' : undefined}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setInvalid(false);
                }}
              />
              {invalid ? (
                <span id="stream-error" className="field-error">
                  Bu bir YouTube yayını değil. Video ya da kanal bağlantısını yapıştırın.
                </span>
              ) : null}
            </label>
            <button type="submit" className="btn btn-sm">
              Yayını aç
            </button>
          </form>
        )}
      </div>
      <div className="media-bar">
        <label className="select">
          <span className="sr-only">Yayın kanalı</span>
          <select value={selectedId === 'custom' ? 'custom' : (channel?.id ?? PRESET_CHANNELS[0].id)} onChange={(e) => select(e.target.value)}>
            {PRESET_CHANNELS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="custom">Özel yayın</option>
          </select>
          <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
        </label>
        {selectedId === 'custom' ? (
          <button type="button" className="icon-btn icon-btn-sm" aria-pressed={editing} aria-label="Yayın bağlantısını değiştir" title="Bağlantıyı değiştir" onClick={() => setEditing((v) => !v || !custom)}>
            <Pencil size={14} strokeWidth={1.9} />
          </button>
        ) : null}
        {channel ? (
          <StreamLink href={channel.externalUrl} name={channel.name} />
        ) : null}
        {!phone ? (
          <button type="button" className="icon-btn icon-btn-sm" aria-label="Canlı yayını küçült" title="Küçült" onClick={() => fold(true)}>
            <ChevronDown size={16} strokeWidth={2} />
          </button>
        ) : null}
      </div>
    </section>
  );
}

function StreamLink({ href, name }: { href: string; name: string }) {
  return (
    <a className="icon-btn icon-btn-sm" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name} yayınını YouTube'da aç`} title="YouTube'da aç">
      <ExternalLink size={14} strokeWidth={1.9} />
    </a>
  );
}

export default MediaPanel;
