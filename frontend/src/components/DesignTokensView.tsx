import { PIN_CATEGORIES } from '../data/categories';
import { SEVERITY_LABEL, THREAT_LABEL, type ThreatLevel } from '../lib/threat';
import { TallyBar } from '../panels/mapPanel/PlaceMarks';
import { useThemeStore } from '../stores/useThemeStore';
import { SlabSample } from './MapLegend';

const LEVELS: ThreatLevel[] = [1, 2, 3, 4, 5];
const SURFACES = ['--paper', '--well', '--line', '--ink', '--ink-2', '--deep', '--deep-2', '--pick', '--news', '--event', '--critical', '--grave', '--ok', '--bad'];

/** Every token and mark on one page, for checking a change against both themes. */
function DesignTokensView() {
  const { theme, setChoice } = useThemeStore();
  return (
    <main className="tokens">
      <header>
        <h1>Tasarım değerleri</h1>
        <button type="button" className="btn" onClick={() => setChoice(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
        </button>
        <a className="btn btn-primary" href="/">
          Panoya dön
        </a>
      </header>

      <h2>Yüzey ve mürekkep</h2>
      <ul className="tokens-grid">
        {SURFACES.map((name) => (
          <li key={name}>
            <span className="tokens-swatch" style={{ background: `var(${name})` }} />
            <code>{name}</code>
          </li>
        ))}
      </ul>

      <h2>Seviye ve şiddet</h2>
      <ul className="tokens-grid">
        {LEVELS.map((level) => (
          <li key={level}>
            <SlabSample level={level} />
            <span className="sev" data-level={level}>
              {SEVERITY_LABEL[level]}
            </span>
            {THREAT_LABEL[level]}
          </li>
        ))}
      </ul>

      <h2>Harita işaretleri</h2>
      <ul className="tokens-grid">
        <li>
          <TallyBar tally={{ news: 8, event: 4, critical: 2, grave: 1 }} width={90} /> Ülke geneli
        </li>
        {PIN_CATEGORIES.map(({ key, label, Icon }) => (
          <li key={key}>
            <Icon size={16} strokeWidth={2} /> {label}
          </li>
        ))}
      </ul>

      <h2>Yazı</h2>
      <p className="tokens-display">Son 24 saatte 17 kritik olay, çoğu Levant’ta</p>
      <p className="card-title" lang="en">
        Tehran says talks will resume
      </p>
      <p>Rakamlar eşit genişliktedir: 1.284, 09:41, %61.</p>

      <h2>Denetimler</h2>
      <p className="tokens-row">
        <button type="button" className="btn btn-primary">Durum özeti</button>
        <button type="button" className="btn">Tekrar dene</button>
        <button type="button" className="btn btn-danger">Sil</button>
        <button type="button" className="btn" disabled>Kapalı</button>
        <button type="button" className="chip">Reuters</button>
        <input type="checkbox" role="switch" className="switch" defaultChecked aria-label="Örnek anahtar" />
      </p>
    </main>
  );
}

export default DesignTokensView;
