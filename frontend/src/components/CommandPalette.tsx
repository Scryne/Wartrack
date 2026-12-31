import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { WORKSPACES } from '../data/workspaces';
import { useDialog } from '../hooks/useDialog';
import { PHONE } from '../hooks/useMediaQuery';
import { playTacticalPulse } from '../lib/audio';
import { fold } from '../lib/fold';
import { copySitRep, downloadSitRep } from '../lib/sitrep';
import { showToast } from '../lib/toast';
import { useDrawStore } from '../stores/useDrawStore';
import { useEventStore } from '../stores/useEventStore';
import { useFeedStore } from '../stores/useFeedStore';
import { useLayerStore } from '../stores/useLayerStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useThemeStore } from '../stores/useThemeStore';

interface Command {
  id: string;
  label: string;
  group: string;
  /** Other words an operator might type for it. */
  also?: string;
  run: () => void;
}

const toMap = () => useOverlayStore.getState().setMobileView('map');

const showPlaces = () => {
  useMapStore.getState().openPlace(null);
  useOverlayStore.getState().setDeskTab('places');
};

const toggleMedia = () => {
  const { mediaOpen, setMediaOpen, setMobileView } = useOverlayStore.getState();
  setMediaOpen(!mediaOpen);
  if (window.matchMedia(PHONE).matches) setMobileView('media');
};

const COMMANDS: Command[] = [
  { id: 'brief', group: 'Durum', label: 'Durum özetini aç', also: 'brief yapay zeka', run: () => useOverlayStore.getState().setBriefOpen(true) },
  { id: 'sitrep-download', group: 'Durum', label: 'Son 24 saatin durum raporunu indir', also: 'sitrep md dosya', run: () => void downloadSitRep() },
  { id: 'sitrep-copy', group: 'Durum', label: 'Son 24 saatin durum raporunu kopyala', also: 'sitrep pano', run: () => void copySitRep() },
  ...WORKSPACES.map((ws) => ({
    id: `ws-${ws.id}`,
    group: 'Harita',
    label: ws.id === 'all' ? 'Tüm bölgeyi göster' : `${ws.name} bölgesine git`,
    also: 'harita',
    run: () => {
      toMap();
      useMapStore.getState().setActiveWorkspace(ws.id);
    }
  })),
  {
    id: 'pin',
    group: 'Harita',
    label: 'Haritaya işaret koy',
    also: 'pin nokta',
    run: () => {
      toMap();
      window.dispatchEvent(new CustomEvent('wartracker:add-pin'));
    }
  },
  {
    id: 'draw',
    group: 'Harita',
    label: 'Haritaya çiz',
    also: 'kalem daire',
    run: () => {
      toMap();
      if (!useDrawStore.getState().active) useDrawStore.getState().toggle();
    }
  },
  { id: 'nuclear', group: 'Harita', label: 'Nükleer tesisler katmanını aç ya da kapat', run: () => useLayerStore.getState().toggle('nuclear') },
  { id: 'sam', group: 'Harita', label: 'Hava savunma menzillerini aç ya da kapat', also: 'sam s-300 arrow', run: () => useLayerStore.getState().toggle('sam') },
  { id: 'heat', group: 'Harita', label: 'Haber yoğunluğunu aç ya da kapat', also: 'ısı sıcak', run: () => useLayerStore.getState().toggle('heatmap') },
  {
    id: 'feed-all',
    group: 'Haberler',
    label: 'Bütün haberleri göster',
    also: 'süzgeç temizle',
    run: () => {
      useOverlayStore.getState().setDeskTab('feed');
      useFeedStore.getState().setSource(null);
      useFeedStore.getState().setSearch('');
      useFeedStore.getState().setTab('all');
    }
  },
  { id: 'places', group: 'Haberler', label: 'Haberi olan yerleri listele', also: 'şehir ülke konum', run: () => showPlaces() },
  { id: 'media', group: 'Haberler', label: 'Canlı yayını aç ya da kapat', also: 'televizyon youtube kanal', run: () => toggleMedia() },
  { id: 'scan', group: 'Haberler', label: 'Kaynakları şimdi tara', also: 'yenile refresh', run: () => void useFeedStore.getState().refresh() },
  { id: 'read', group: 'Haberler', label: 'Olayları okundu say', run: () => useEventStore.getState().markAllRead() },
  {
    id: 'sound',
    group: 'Sistem',
    label: 'Uyarı sesini dinle',
    run: () => {
      playTacticalPulse('critical');
      showToast('Uyarı sesi çalındı.', 'info');
    }
  },
  {
    id: 'theme',
    group: 'Sistem',
    label: 'Açık ya da koyu temaya geç',
    also: 'gece gündüz',
    run: () => useThemeStore.getState().setChoice(useThemeStore.getState().theme === 'dark' ? 'light' : 'dark')
  },
  { id: 'sources', group: 'Sistem', label: 'Kaynakların durumunu aç', also: 'rss sağlık', run: () => useSettingsStore.getState().setOpen(true, 'intelligence') },
  { id: 'settings', group: 'Sistem', label: 'Ayarları aç', also: 'anahtar yedek', run: () => useSettingsStore.getState().setOpen(true) }
];

export function filterCommands(query: string): Command[] {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  const found = COMMANDS.filter((c) => {
    const text = fold(`${c.label} ${c.group} ${c.also ?? ''}`);
    return words.every((word) => text.includes(word));
  });
  const text = query.trim();
  if (text.length < 2) return found;
  return [
    ...found,
    {
      id: 'search',
      group: 'Haberler',
      label: `“${text}” geçen haberleri bul`,
      run: () => {
        useOverlayStore.getState().setDeskTab('feed');
        useFeedStore.getState().setSearch(text);
      }
    }
  ];
}

function Palette() {
  const close = useOverlayStore((s) => s.closeCommandPalette);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const ref = useDialog<HTMLDivElement>(true, close);

  const groups = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const command of filterCommands(query)) map.set(command.group, [...(map.get(command.group) ?? []), command]);
    return [...map.entries()];
  }, [query]);
  const flat = groups.flatMap(([, commands]) => commands);
  const active = flat[Math.min(index, flat.length - 1)];

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active?.id]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    // Close first: focus goes back to the page before a command opens a dialog.
    close();
    setTimeout(command.run, 0);
  };

  return (
    <div className="scrim scrim-palette" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={ref}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="Komut paleti"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const by = e.key === 'ArrowDown' ? 1 : -1;
            setIndex((i) => (Math.min(i, flat.length - 1) + by + flat.length) % Math.max(1, flat.length));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            run(active);
          }
        }}
      >
        <label className="palette-search">
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Komut ya da haber ara</span>
          <input
            data-autofocus
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={active ? `cmd-${active.id}` : undefined}
            value={query}
            placeholder="Komut ya da haber ara"
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <div id="palette-list" ref={listRef} className="palette-list" role="listbox" aria-label="Komutlar">
          {flat.length === 0 ? <p className="hint palette-empty">Eşleşen komut yok.</p> : null}
          {groups.map(([group, commands]) => (
            <div key={group} role="group" aria-label={group}>
              <p className="palette-group">{group}</p>
              {commands.map((command) => (
                <button
                  key={command.id}
                  id={`cmd-${command.id}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={command.id === active?.id}
                  onPointerMove={() => setIndex(flat.indexOf(command))}
                  onClick={() => run(command)}
                >
                  {command.label}
                  <CornerDownLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CommandPalette() {
  const open = useOverlayStore((s) => s.commandPaletteOpen);
  const toggle = useOverlayStore((s) => s.toggleCommandPalette);

  useEffect(() => {
    // Ctrl+K works from inside a text field too: that is where hands are when
    // the wish to do something else comes up.
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      const key = event.key.toLowerCase();
      if (((event.ctrlKey || event.metaKey) && key === 'k') || (!typing && event.shiftKey && key === 'p')) {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  return open ? <Palette /> : null;
}

export default CommandPalette;
