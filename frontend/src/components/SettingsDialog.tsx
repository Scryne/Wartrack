import { useEffect, useState, type ReactNode } from 'react';
import { Activity, Eye, EyeOff, KeyRound, Play, Radio, Settings2, X } from 'lucide-react';
import { useDialog } from '../hooks/useDialog';
import { useNow } from '../hooks/useNow';
import { apiFetch } from '../lib/api';
import { playTacticalPulse } from '../lib/audio';
import { confirmAction } from '../lib/confirm';
import { expectOk, reportFailure } from '../lib/failure';
import { formatAgo, formatFull } from '../lib/time';
import { showToast } from '../lib/toast';
import { useAuthStore } from '../stores/useAuthStore';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useFeedStore, type SourceHealth } from '../stores/useFeedStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { RSS_INTERVALS, useSettingsStore, type ServerSettings, type SettingsTab } from '../stores/useSettingsStore';
import { useThemeStore, type ThemeChoice } from '../stores/useThemeStore';
import { useWatchlistStore } from '../stores/useWatchlistStore';

const TABS: Array<{ id: SettingsTab; label: string; Icon: typeof Settings2 }> = [
  { id: 'general', label: 'Genel', Icon: Settings2 },
  { id: 'intelligence', label: 'İzleme', Icon: Radio },
  { id: 'security', label: 'Erişim', Icon: KeyRound },
  { id: 'diagnostics', label: 'Sistem ve yedek', Icon: Activity }
];

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div>
        <p>{label}</p>
        {hint ? <p className="hint">{hint}</p> : null}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="set-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Segment<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ── Genel ─────────────────────────────────────────────────────────── */

interface AiStatus {
  ollamaModel?: string;
  /** Did the local model answer the last time it was asked? null: not asked yet. */
  ollamaAnswering?: boolean | null;
  geminiModel?: string;
  geminiConfigured?: boolean;
}

const THEME_OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: 'system', label: 'Sistem' },
  { value: 'light', label: 'Açık' },
  { value: 'dark', label: 'Koyu' }
];

function GeneralTab({ draft, change }: { draft: ServerSettings; change: (partial: Partial<ServerSettings>) => void }) {
  const [ai, setAi] = useState<AiStatus | null>(null);
  const choice = useThemeStore((s) => s.choice);
  const setChoice = useThemeStore((s) => s.setChoice);

  useEffect(() => {
    let current = true;
    apiFetch('/api/summarize/status')
      .then(expectOk)
      .then((r) => r.json())
      .then((data: AiStatus) => current && setAi(data))
      .catch(() => undefined); // The rows then show no model name.
    return () => {
      current = false;
    };
  }, []);

  const geminiOff = ai !== null && !ai.geminiConfigured;

  return (
    <>
      <Section title="Görünüm">
        <Row label="Tema" hint="Bu tarayıcıda saklanır, hemen uygulanır.">
          <Segment label="Tema" value={choice} options={THEME_OPTIONS} onChange={setChoice} />
        </Row>
      </Section>

      <Section title="Tarama">
        <Row label="Tarama aralığı" hint="Sunucu bütün kaynakları bu sıklıkla okur.">
          <Segment label="Tarama aralığı" value={draft.rssInterval} options={RSS_INTERVALS.map((v) => ({ value: v, label: `${v} dk` }))} onChange={(rssInterval) => change({ rssInterval })} />
        </Row>
      </Section>

      <Section title="Türkçe özet">
        <div role="radiogroup" aria-label="Özet modeli">
          <label className="set-row set-radio">
            <span>
              Yerel model{ai?.ollamaModel ? `, ${ai.ollamaModel}` : ''}
              <span className="hint">
                {ai?.ollamaAnswering === false
                  ? 'Son denemede yanıt vermedi. Sunucunun olduğu bilgisayarda Ollama’yı açın; özetler kendiliğinden sürer.'
                  : 'Ollama ile bu bilgisayarda çalışır, metin dışarı çıkmaz.'}
              </span>
            </span>
            <input type="radio" name="ai-model" checked={draft.aiModel === 'ollama'} onChange={() => change({ aiModel: 'ollama' })} />
          </label>
          <label className="set-row set-radio" data-disabled={geminiOff}>
            <span>
              Gemini{ai?.geminiModel ? `, ${ai.geminiModel}` : ''}
              <span className="hint">{geminiOff ? 'Kullanmak için sunucuda GEMINI_API_KEY tanımlayın.' : 'Metin Google’a gönderilir. Yerel model çalışmazsa yedek olarak da kullanılır.'}</span>
            </span>
            <input type="radio" name="ai-model" checked={draft.aiModel === 'gemini'} disabled={geminiOff} onChange={() => change({ aiModel: 'gemini' })} />
          </label>
        </div>
        <label className="set-row">
          <span>
            Yeni haberleri kendiliğinden özetle
            <span className="hint">Kapalıyken yeni özet üretilmez, eskiler durur.</span>
          </span>
          <input type="checkbox" role="switch" className="switch" checked={draft.autoSummarize} onChange={(e) => change({ autoSummarize: e.target.checked })} />
        </label>
      </Section>

      <Section title="Sesli uyarı">
        <Row label="Olay düşünce ya da seviye yükselince ses çal" hint="Şiddet arttıkça ses sertleşir.">
          <button type="button" className="btn btn-sm" onClick={() => playTacticalPulse('critical')}>
            <Play size={13} strokeWidth={2} aria-hidden="true" />
            Dinle
          </button>
          <input type="checkbox" role="switch" className="switch" aria-label="Sesli uyarı" checked={draft.threatSound} onChange={(e) => change({ threatSound: e.target.checked })} />
        </Row>
      </Section>
    </>
  );
}

/* ── İzleme ────────────────────────────────────────────────────────── */

const HEALTH: Record<SourceHealth['health'], string> = { healthy: 'Çalışıyor', degraded: 'Aksıyor', open: 'Yanıt vermiyor' };

function SourceTable() {
  const now = useNow();
  const { sources, sourcesFailed, fetchSources } = useFeedStore();
  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  if (sourcesFailed && sources.length === 0) return <p className="hint">Kaynak durumu alınamadı. Sunucu bağlantısını kontrol edin.</p>;

  const show = (name: string) => {
    useFeedStore.getState().setSource(name);
    useOverlayStore.getState().setDeskTab('feed');
    useSettingsStore.getState().setOpen(false);
  };

  return (
    <table className="sources">
      <thead>
        <tr>
          <th scope="col">Kaynak</th>
          <th scope="col">Son haber</th>
          <th scope="col">Arşivde</th>
          <th scope="col">Durum</th>
        </tr>
      </thead>
      <tbody>
        {sources.map((source) => (
          <tr key={source.name}>
            <th scope="row">
              <button type="button" className="link" title={`Yalnız ${source.name} haberlerini göster`} onClick={() => show(source.name)}>
                {source.name}
              </button>
            </th>
            <td title={formatFull(source.lastArticle)}>{source.lastArticle ? formatAgo(source.lastArticle, now) : 'yok'}</td>
            <td>{source.articleCount.toLocaleString('tr-TR')}</td>
            <td data-health={source.health} title={source.lastError ?? undefined}>
              {HEALTH[source.health]}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WatchTab() {
  const { keywords, addKeyword, removeKeyword } = useWatchlistStore();
  const { refreshing, refresh } = useFeedStore();
  const [word, setWord] = useState('');
  const [note, setNote] = useState('');

  const add = () => {
    const text = word.trim();
    if (!text) return;
    if (addKeyword(text)) {
      setWord('');
      setNote('');
    } else setNote(`“${text}” zaten izleniyor.`);
  };

  return (
    <>
      <Section title="İzlenen kelimeler">
        <p className="hint">Başlığında ya da Türkçe özetinde bu kelimeler geçen haberler listenin başına alınır, haritada halkayla işaretlenir.</p>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label className="field">
            <span className="sr-only">İzlenecek kelime</span>
            <input name="keyword" autoComplete="off" maxLength={60} value={word} placeholder="Hürmüz, Natanz, Refah" aria-describedby="watch-note" onChange={(e) => setWord(e.target.value)} />
          </label>
          <button type="submit" className="btn" disabled={!word.trim()}>
            Ekle
          </button>
        </form>
        <p id="watch-note" className="hint" role="status">
          {note || (keywords.length === 0 ? 'Henüz izlenen kelime yok.' : '')}
        </p>
        {keywords.length > 0 ? (
          <ul className="chips">
            {keywords.map((keyword) => (
              <li key={keyword}>
                <button type="button" className="chip" aria-label={`${keyword} kelimesini izlemeyi bırak`} onClick={() => removeKeyword(keyword)}>
                  {keyword}
                  <X size={13} strokeWidth={2.25} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Section>

      <Section title="Kaynaklar">
        <Row label="Bütün kaynakları şimdi oku" hint="Zamanlanmış taramayı beklemez, yarım dakika sürebilir.">
          <button type="button" className="btn btn-sm" disabled={refreshing} onClick={() => void refresh()}>
            {refreshing ? 'Taranıyor…' : 'Şimdi tara'}
          </button>
        </Row>
        <SourceTable />
      </Section>
    </>
  );
}

/* ── Erişim ────────────────────────────────────────────────────────── */

function AccessTab() {
  const apiKey = useAuthStore((s) => s.apiKey);
  const { connected, problem } = useConnectionStore();
  const [key, setKey] = useState(apiKey);
  const [visible, setVisible] = useState(false);
  const changed = key.trim() !== apiKey;

  const status = connected
    ? { tone: 'ok', text: 'Bağlı. Canlı akış açık, yazma işlemleri kullanılabilir.' }
    : problem === 'unauthorized'
      ? { tone: 'bad', text: apiKey ? 'Sunucu bu anahtarı kabul etmedi. API_SHARED_SECRET ile karşılaştırın.' : 'Anahtar girilmedi. Haberler okunur, canlı akış ve yazma işlemleri kapalıdır.' }
      : { tone: 'bad', text: 'Sunucuya ulaşılamıyor. Çalıştığını kontrol edin, bağlantı kendiliğinden yeniden denenir.' };

  return (
    <Section title="Operatör anahtarı">
      <p className="hint">
        Canlı akış, işaret koyma, kaydetme, ayar ve yedek bu anahtarı ister. Sunucudaki <code>API_SHARED_SECRET</code> değeridir; yalnız bu tarayıcıda saklanır.
      </p>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          useConnectionStore.getState().setProblem('none');
          useAuthStore.getState().setApiKey(key);
        }}
      >
        <label className="field field-key">
          <span className="sr-only">Operatör anahtarı</span>
          <input
            name="operator-key"
            type={visible ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            data-autofocus
            value={key}
            placeholder="Anahtarı yapıştırın"
            aria-describedby="key-status"
            onChange={(e) => setKey(e.target.value)}
          />
          <button type="button" className="icon-btn icon-btn-sm" aria-pressed={visible} aria-label={visible ? 'Anahtarı gizle' : 'Anahtarı göster'} onClick={() => setVisible((v) => !v)}>
            {visible ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
          </button>
        </label>
        <button type="submit" className="btn btn-primary" disabled={!changed}>
          {key.trim() || !apiKey ? 'Bağlan' : 'Anahtarı sil'}
        </button>
      </form>
      <p id="key-status" className="key-status" role="status" data-tone={changed ? undefined : status.tone}>
        {changed ? 'Değişiklik henüz uygulanmadı.' : status.text}
      </p>
    </Section>
  );
}

/* ── Sistem ve yedek ───────────────────────────────────────────────── */

interface Diagnostics {
  ok: boolean;
  uptimeSeconds?: number;
  database?: { ok: boolean; latencyMs: number };
  memory?: { rssMb: number; heapUsedMb: number };
  backups?: { total: number; lastBackupAt: string | null };
}

function formatUptime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} dk`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} sa ${minutes % 60} dk`;
  return `${Math.floor(minutes / 1440)} gün ${Math.floor((minutes % 1440) / 60)} sa`;
}

const decimal = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

function SystemTab() {
  const now = useNow();
  const pins = useMapStore((s) => s.pins);
  const [data, setData] = useState<Diagnostics | null>(null);
  const [failed, setFailed] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const load = () =>
    apiFetch('/api/diagnostics')
      .then(expectOk)
      .then((r) => r.json())
      .then((body: Diagnostics) => {
        setData(body);
        setFailed(false);
      })
      .catch(() => setFailed(true));

  useEffect(() => {
    void load();
  }, []);

  const backUp = async () => {
    setBackingUp(true);
    try {
      const response = await expectOk(await apiFetch('/api/backup/create', { method: 'POST' }));
      const { sizeBytes } = (await response.json()) as { sizeBytes: number };
      showToast(`Yedek alındı, ${decimal.format(sizeBytes / 1_048_576)} MB. Bütünlük denetiminden geçti.`, 'success');
      void load();
    } catch (error) {
      reportFailure('Yedek alınamadı', error);
    } finally {
      setBackingUp(false);
    }
  };

  const clearPins = async () => {
    const confirmed = await confirmAction({
      title: `${pins.length} işaret silinsin mi?`,
      body: 'Elle koyduğunuz bütün işaretler haritadan ve sunucudan silinir, geri alınamaz. Haber noktaları kalır.',
      confirmLabel: 'Hepsini sil'
    });
    if (!confirmed) return;
    try {
      const deleted = await useMapStore.getState().clearPins();
      showToast(`${deleted} işaret silindi.`, 'success');
    } catch (error) {
      reportFailure('İşaretler silinemedi', error);
    }
  };

  const facts: Array<[string, string]> = [
    ['Sunucu', failed ? 'Ulaşılamıyor' : data ? (data.ok ? 'Çalışıyor' : 'Veritabanı yanıt vermiyor') : '…'],
    ['Çalışma süresi', data?.uptimeSeconds === undefined ? '–' : formatUptime(data.uptimeSeconds)],
    ['Veritabanı yanıtı', data?.database ? `${decimal.format(data.database.latencyMs)} ms` : '–'],
    ['Bellek', data?.memory ? `${decimal.format(data.memory.rssMb)} MB` : '–'],
    ['Yedekler', data?.backups ? `${data.backups.total} adet` : '–'],
    ['Son yedek', data?.backups?.lastBackupAt ? formatAgo(data.backups.lastBackupAt, now) : data ? 'henüz yok' : '–']
  ];

  return (
    <>
      <Section title="Sunucu">
        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Yedek">
        <Row label="Veritabanını şimdi yedekle" hint="Sunucu çalışırken alınır, bütünlüğü ve SHA-256 özeti doğrulanır.">
          <button type="button" className="btn btn-sm" disabled={backingUp} onClick={() => void backUp()}>
            {backingUp ? 'Alınıyor…' : 'Yedek al'}
          </button>
        </Row>
      </Section>
      <Section title="Silme">
        <Row label="Elle konan bütün işaretleri sil" hint={pins.length === 0 ? 'Haritada elle konan işaret yok.' : `Haritada ${pins.length} işaret var. Geri alınamaz.`}>
          <button type="button" className="btn btn-sm btn-danger" disabled={pins.length === 0} onClick={() => void clearPins()}>
            İşaretleri sil
          </button>
        </Row>
      </Section>
    </>
  );
}

/* ── Pencere ───────────────────────────────────────────────────────── */

const readSettings = (): ServerSettings => {
  const { rssInterval, autoSummarize, aiModel, threatSound } = useSettingsStore.getState();
  return { rssInterval, autoSummarize, aiModel, threatSound };
};

function SettingsWindow() {
  const { openTab, setOpen, save } = useSettingsStore();
  const [tab, setTab] = useState<SettingsTab>(openTab);
  // A draft: closing the window without saving leaves everything as it was.
  const [draft, setDraft] = useState(readSettings);
  const [saving, setSaving] = useState(false);
  const close = () => setOpen(false);
  const ref = useDialog<HTMLDivElement>(true, close);
  const current = readSettings();
  const dirty = (Object.keys(draft) as Array<keyof ServerSettings>).filter((key) => draft[key] !== current[key]);

  const submit = async () => {
    setSaving(true);
    try {
      await save(Object.fromEntries(dirty.map((key) => [key, draft[key]])));
      close();
      showToast('Ayarlar kaydedildi.', 'success');
    } catch (error) {
      reportFailure('Ayarlar kaydedilemedi', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={ref} className="settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="page-head">
          <h2 id="settings-title">Ayarlar</h2>
          <button type="button" className="icon-btn" aria-label="Ayarları kapat" onClick={close}>
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>
        <nav className="set-tabs" role="tablist" aria-label="Ayar bölümleri">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} type="button" role="tab" id={`set-tab-${id}`} aria-selected={tab === id} aria-controls="set-panel" onClick={() => setTab(id)}>
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        <div className="set-body" id="set-panel" role="tabpanel" aria-labelledby={`set-tab-${tab}`} key={tab}>
          {tab === 'general' ? <GeneralTab draft={draft} change={(partial) => setDraft((d) => ({ ...d, ...partial }))} /> : null}
          {tab === 'intelligence' ? <WatchTab /> : null}
          {tab === 'security' ? <AccessTab /> : null}
          {tab === 'diagnostics' ? <SystemTab /> : null}
        </div>
        {dirty.length > 0 ? (
          <footer className="set-foot">
            <p className="hint">Kaydedilmemiş değişiklik var.</p>
            <button type="button" className="btn" onClick={() => setDraft(current)}>
              Vazgeç
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void submit()}>
              {saving ? 'Kaydediliyor…' : 'Ayarları kaydet'}
            </button>
          </footer>
        ) : null}
      </div>
    </div>
  );
}

function SettingsDialog() {
  const open = useSettingsStore((s) => s.open);
  return open ? <SettingsWindow /> : null;
}

export default SettingsDialog;
