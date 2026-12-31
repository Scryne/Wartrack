import { Suspense, lazy, useEffect } from 'react';
import { ListTree, Map as MapIcon, MapPinned, Newspaper, Tv } from 'lucide-react';
import CommandPalette from './components/CommandPalette';
import ConfirmDialog from './components/ConfirmDialog';
import ConnectionBanner from './components/ConnectionBanner';
import ErrorBoundary from './components/ErrorBoundary';
import MapRegions from './components/MapRegions';
import PinForm from './components/PinForm';
import SettingsDialog from './components/SettingsDialog';
import StatusBar from './components/StatusBar';
import { ToastContainer } from './components/Toast';
import { PHONE, useMediaQuery } from './hooks/useMediaQuery';
import { useSocket } from './hooks/useSocket';
import { startLastLook } from './lib/lastLook';
import BriefPanel from './panels/BriefPanel';
import EventPanel from './panels/EventPanel';
import FeedPanel from './panels/FeedPanel';
import MediaPanel from './panels/MediaPanel';
import PlaceChips from './panels/PlaceChips';
import PlacePanel from './panels/PlacePanel';
import PlacesPanel from './panels/PlacesPanel';
import SituationPanel from './panels/SituationPanel';
import TimelinePanel from './panels/TimelinePanel';
import { useBookmarkStore } from './stores/useBookmarkStore';
import { useEventStore } from './stores/useEventStore';
import { useFeedStore } from './stores/useFeedStore';
import { useMapStore } from './stores/useMapStore';
import { useOverlayStore, type DeskTab, type MobileView } from './stores/useOverlayStore';
import { useSettingsStore } from './stores/useSettingsStore';

const MapPanel = lazy(() => import('./panels/MapPanel'));
const DesignTokensView = lazy(() => import('./components/DesignTokensView'));

const VIEWS: Array<{ id: MobileView; label: string; Icon: typeof Tv }> = [
  { id: 'map', label: 'Harita', Icon: MapIcon },
  { id: 'feed', label: 'Haberler', Icon: Newspaper },
  { id: 'events', label: 'Olaylar', Icon: ListTree },
  { id: 'places', label: 'Yerler', Icon: MapPinned },
  { id: 'media', label: 'Yayın', Icon: Tv }
];

const TABS: Array<{ id: DeskTab; label: string; name: string; Panel: () => React.ReactNode }> = [
  { id: 'feed', label: 'Haberler', name: 'Haber listesi', Panel: FeedPanel },
  { id: 'events', label: 'Olaylar', name: 'Olay listesi', Panel: EventPanel },
  { id: 'places', label: 'Yerler', name: 'Yer listesi', Panel: PlacesPanel }
];

/** One sheet of paper at a time: a mark's form, the brief, one place, or the lists. */
function Sheet() {
  const { deskTab, setDeskTab, briefOpen } = useOverlayStore();
  const unread = useEventStore((s) => s.unreadCount);
  const pinFormOpen = useMapStore((s) => s.pinFormOpen);
  const place = useMapStore((s) => s.place);
  const tab = TABS.find((t) => t.id === deskTab) ?? TABS[0];
  const page = pinFormOpen ? 'pin' : briefOpen ? 'brief' : place !== null ? 'place' : null;

  return (
    <aside className="sheet" data-obstacle data-page={page ?? 'lists'} aria-label="Haberler ve ayrıntılar">
      {page === 'pin' ? <PinForm /> : null}
      {page === 'brief' ? <BriefPanel /> : null}
      {page === 'place' ? <PlacePanel /> : null}
      {page === null ? (
        <>
          <div className="desk-tabs" role="tablist" aria-label="Liste">
            {TABS.map(({ id, label }) => (
              <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="desk-panel" aria-selected={deskTab === id} onClick={() => setDeskTab(id)}>
                {label}
                {id === 'events' && unread > 0 ? <span className="badge">{unread > 99 ? '99+' : unread}</span> : null}
              </button>
            ))}
          </div>
          <div id="desk-panel" className="desk-panel" role="tabpanel" aria-labelledby={`tab-${deskTab}`}>
            <ErrorBoundary name={tab.name} key={deskTab}>
              <tab.Panel />
            </ErrorBoundary>
          </div>
        </>
      ) : null}
    </aside>
  );
}

function Dashboard() {
  useSocket();
  const phone = useMediaQuery(PHONE);
  const { mobileView, setMobileView, mediaOpen, briefOpen } = useOverlayStore();
  const unread = useEventStore((s) => s.unreadCount);
  const page = useMapStore((s) => s.pinFormOpen || s.place !== null) || briefOpen;

  useEffect(startLastLook, []);
  useEffect(() => {
    void useFeedStore.getState().fetchArticles();
    void useFeedStore.getState().fetchScanStatus();
    void useFeedStore.getState().fetchSources();
    void useEventStore.getState().fetchEvents();
    void useMapStore.getState().fetchPins();
    void useMapStore.getState().fetchNewsPins();
    void useBookmarkStore.getState().fetchBookmarks();
    void useSettingsStore.getState().hydrate();
  }, []);

  return (
    <div className="app" data-view={mobileView} data-page={page}>
      <main className="stage">
        <ErrorBoundary name="Harita">
          <Suspense fallback={<div className="map map-loading" role="status" aria-label="Harita yükleniyor" />}>
            <MapPanel />
          </Suspense>
        </ErrorBoundary>
        <div className="topbar">
          <StatusBar />
          <MapRegions />
        </div>
        <ConnectionBanner />
        <div className="console">
          {phone ? <PlaceChips /> : null}
          <ErrorBoundary name="Durum">
            <SituationPanel />
          </ErrorBoundary>
          <ErrorBoundary name="Zaman şeridi">
            <TimelinePanel />
          </ErrorBoundary>
        </div>
        {(phone ? mobileView === 'media' : mediaOpen) ? (
          <ErrorBoundary name="Canlı yayın">
            <MediaPanel />
          </ErrorBoundary>
        ) : null}
        <Sheet />
      </main>

      <nav className="tabbar" aria-label="Görünüm">
        {VIEWS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={mobileView === id ? 'page' : undefined}
            onClick={() => {
              // A tab leaves whatever page was open over it.
              useMapStore.getState().openPlace(null);
              useMapStore.getState().closePinForm();
              setMobileView(id);
            }}
          >
            <span>
              <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
              {id === 'events' && unread > 0 ? <span className="badge">{unread > 99 ? '99+' : unread}</span> : null}
            </span>
            {label}
          </button>
        ))}
      </nav>

      <SettingsDialog />
      <CommandPalette />
      <ConfirmDialog />
      <ToastContainer />
    </div>
  );
}

function App() {
  if (window.location.pathname === '/design-tokens' || window.location.hash === '#design-tokens') {
    return (
      <Suspense fallback={null}>
        <DesignTokensView />
      </Suspense>
    );
  }
  return <Dashboard />;
}

export default App;
