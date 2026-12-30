import { PIN_CATEGORIES, NEWS_CATEGORIES } from '../data/categories';
import { SEVERITY_LABEL, THREAT_LABEL, type ThreatLevel } from '../lib/threat';
import { useThemeStore } from '../stores/useThemeStore';

const LEVELS: ThreatLevel[] = [1, 2, 3, 4, 5];
const SURFACES = ['--paper', '--sheet', '--well', '--line', '--line-strong', '--ink', '--ink-2', '--ink-3', '--sea', '--sea-wash', '--ok', '--bad'];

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
            <span className="tokens-swatch" style={{ background: `var(--sev-${level})` }} />
            <span className="sev" data-level={level}>
              {SEVERITY_LABEL[level]}
            </span>
            {THREAT_LABEL[level]}
          </li>
        ))}
      </ul>

      <h2>Harita işaretleri</h2>
      <ul className="tokens-grid">
        {NEWS_CATEGORIES.map((c) => (
          <li key={c.key}>
            <span className="mk-dot" style={{ '--c': c.color } as React.CSSProperties} /> {c.label}
          </li>
        ))}
        {PIN_CATEGORIES.map(({ key, label, Icon }) => (
          <li key={key}>
            <Icon size={16} strokeWidth={2} /> {label}
          </li>
        ))}
      </ul>

      <h2>Yazı</h2>
      <p className="situation-title">Son 24 saatte 17 kritik olay, çoğu Levant’ta</p>
      <p className="card-title" lang="en">
        Kaynağın sözü serif yazılır: Tehran says talks will resume
      </p>
      <p>Panonun sözü Archivo ile yazılır. Rakamlar eşit genişliktedir: 1.284, 09:41, %61.</p>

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
