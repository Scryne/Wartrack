import { Suspense, lazy, useEffect } from 'react';
import { ListTree, Map as MapIcon, Newspaper, Tv } from 'lucide-react';
import CommandPalette from './components/CommandPalette';
import ConfirmDialog from './components/ConfirmDialog';
import ConnectionBanner from './components/ConnectionBanner';
import ErrorBoundary from './components/ErrorBoundary';
import SettingsDialog from './components/SettingsDialog';
import StatusBar from './components/StatusBar';
import SummaryTicker from './components/SummaryTicker';
import { ToastContainer } from './components/Toast';
import { useSocket } from './hooks/useSocket';
import EventPanel from './panels/EventPanel';
import FeedPanel from './panels/FeedPanel';
import MediaPanel from './panels/MediaPanel';
import SituationPanel from './panels/SituationPanel';
import TimelinePanel from './panels/TimelinePanel';
import { useBookmarkStore } from './stores/useBookmarkStore';
import { useEventStore } from './stores/useEventStore';
import { useFeedStore } from './stores/useFeedStore';
import { useMapStore } from './stores/useMapStore';
import { useOverlayStore, type MobileView } from './stores/useOverlayStore';
import { useSettingsStore } from './stores/useSettingsStore';

const MapPanel = lazy(() => import('./panels/MapPanel'));
const DesignTokensView = lazy(() => import('./components/DesignTokensView'));

const VIEWS: Array<{ id: MobileView; label: string; Icon: typeof Tv }> = [
  { id: 'map', label: 'Harita', Icon: MapIcon },
  { id: 'feed', label: 'Haberler', Icon: Newspaper },
  { id: 'events', label: 'Olaylar', Icon: ListTree },
  { id: 'media', label: 'Yayın', Icon: Tv }
];

function Dashboard() {
  useSocket();
  const { deskTab, mobileView, setDeskTab, setMobileView } = useOverlayStore();
  const unread = useEventStore((s) => s.unreadCount);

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

  const unreadBadge = unread > 0 ? <span className="badge">{unread > 99 ? '99+' : unread}</span> : null;

  return (
    <div className="app" data-view={mobileView}>
      <StatusBar />
      <ConnectionBanner />

      <main className="desk">
        <div className="rail">
          <ErrorBoundary name="Durum">
            <SituationPanel />
          </ErrorBoundary>
          <div className="desk-lists">
            <div className="desk-tabs" role="tablist" aria-label="Liste">
              <button type="button" role="tab" id="tab-feed" aria-controls="desk-panel" aria-selected={deskTab === 'feed'} onClick={() => setDeskTab('feed')}>
                Haberler
              </button>
              <button type="button" role="tab" id="tab-events" aria-controls="desk-panel" aria-selected={deskTab === 'events'} onClick={() => setDeskTab('events')}>
                Olaylar
                {unreadBadge}
              </button>
            </div>
            <div id="desk-panel" className="desk-panel" role="tabpanel" aria-labelledby={`tab-${deskTab}`}>
              <ErrorBoundary name={deskTab === 'feed' ? 'Haber listesi' : 'Olay listesi'} key={deskTab}>
                {deskTab === 'feed' ? <FeedPanel /> : <EventPanel />}
              </ErrorBoundary>
            </div>
          </div>
        </div>

        <div className="stage">
          <div className="stage-map">
            <ErrorBoundary name="Harita">
              <Suspense fallback={<div className="skeleton map-loading" role="status" aria-label="Harita yükleniyor" />}>
                <MapPanel />
              </Suspense>
            </ErrorBoundary>
          </div>
          <div className="stage-media">
            <ErrorBoundary name="Canlı yayın">
              <MediaPanel />
            </ErrorBoundary>
          </div>
          <ErrorBoundary name="Olay şeridi">
            <TimelinePanel />
          </ErrorBoundary>
        </div>
      </main>

      <SummaryTicker />

      <nav className="tabbar" aria-label="Görünüm">
        {VIEWS.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={mobileView === id ? 'page' : undefined} onClick={() => setMobileView(id)}>
            <span>
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              {id === 'events' ? unreadBadge : null}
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
