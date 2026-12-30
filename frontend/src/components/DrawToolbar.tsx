import { Circle, Eraser, Pencil, Slash, Square, Trash2, Undo2, X } from 'lucide-react';
import { showToast } from '../lib/toast';
import { useDrawStore, type DrawColor, type DrawTool } from '../stores/useDrawStore';

const TOOLS: Array<{ key: DrawTool; label: string; hint: string; Icon: typeof Circle }> = [
  { key: 'pen', label: 'Serbest çizgi', hint: 'Basılı tutup çizin', Icon: Pencil },
  { key: 'line', label: 'Düz çizgi', hint: 'Sürükleyin ya da iki uca basın', Icon: Slash },
  { key: 'circle', label: 'Daire', hint: 'Merkezden dışa sürükleyin', Icon: Circle },
  { key: 'rectangle', label: 'Dikdörtgen', hint: 'Köşeden köşeye sürükleyin', Icon: Square },
  { key: 'erase', label: 'Silgi', hint: 'Silinecek çizime basın', Icon: Eraser }
];

const COLORS: Array<{ key: DrawColor; label: string }> = [
  { key: 'red', label: 'Kırmızı' },
  { key: 'blue', label: 'Mavi' },
  { key: 'green', label: 'Yeşil' },
  { key: 'ink', label: 'Mürekkep' }
];

function DrawToolbar() {
  const { active, tool, color, shapes, setTool, setColor, undoLast, clearAll, restore, toggle } = useDrawStore();
  if (!active) return null;

  const clear = () => {
    const cleared = clearAll();
    showToast(`${cleared.length} çizim silindi.`, 'info', { label: 'Geri al', run: () => restore(cleared) });
  };

  return (
    <div className="draw" role="toolbar" aria-label="Çizim">
      <div className="draw-row">
        {TOOLS.map(({ key, label, Icon }) => (
          <button key={key} type="button" className="icon-btn" aria-pressed={tool === key} aria-label={label} title={label} onClick={() => setTool(key)}>
            <Icon size={16} strokeWidth={1.75} />
          </button>
        ))}
        <span className="draw-sep" />
        {COLORS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className="draw-color"
            data-color={key}
            aria-pressed={color === key && tool !== 'erase'}
            aria-label={`${label} renk`}
            title={label}
            onClick={() => setColor(key)}
          />
        ))}
        <span className="draw-sep" />
        <button type="button" className="icon-btn" disabled={shapes.length === 0} aria-label="Son çizimi geri al" title="Son çizimi geri al" onClick={undoLast}>
          <Undo2 size={16} strokeWidth={1.75} />
        </button>
        <button type="button" className="icon-btn" disabled={shapes.length === 0} aria-label="Tüm çizimleri sil" title="Tüm çizimleri sil" onClick={clear}>
          <Trash2 size={16} strokeWidth={1.75} />
        </button>
        <button type="button" className="icon-btn" aria-label="Çizimi bitir" title="Çizimi bitir" onClick={toggle}>
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>
      <p className="draw-hint">
        {TOOLS.find((t) => t.key === tool)?.hint}. {shapes.length > 0 ? `${shapes.length} çizim bu tarayıcıda saklı.` : 'Çizimler bu tarayıcıda saklanır.'}
      </p>
    </div>
  );
}

export default DrawToolbar;
