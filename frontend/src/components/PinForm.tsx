import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { PIN_CATEGORIES } from '../data/categories';
import { useDialog } from '../hooks/useDialog';
import { reportFailure } from '../lib/failure';
import { showToast } from '../lib/toast';
import { useMapStore } from '../stores/useMapStore';
import type { PinCategory } from '../types';

const EMPTY = { title: '', description: '', category: 'info' as PinCategory };

function PinForm() {
  const { pinFormOpen, editingPin, draft, closePinForm, createPin, updatePin } = useMapStore();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);
  // Not trapped: the operator may still move the point on the map.
  const ref = useDialog<HTMLDivElement>(pinFormOpen, closePinForm, { trap: false });

  useEffect(() => {
    if (!pinFormOpen) return;
    setTitleError(false);
    setForm(editingPin ? { title: editingPin.title, description: editingPin.description ?? '', category: editingPin.category } : EMPTY);
  }, [pinFormOpen, editingPin]);

  if (!pinFormOpen) return null;

  const save = async () => {
    const title = form.title.trim();
    if (!title) {
      setTitleError(true);
      document.getElementById('pin-title')?.focus();
      return;
    }
    const data = { title, description: form.description.trim(), category: form.category };
    setSaving(true);
    try {
      if (editingPin) await updatePin(editingPin.id, data);
      else if (draft) await createPin({ ...data, lat: draft[0], lng: draft[1] });
      closePinForm();
      showToast(editingPin ? 'İşaret güncellendi.' : 'İşaret haritaya eklendi.', 'success');
    } catch (error) {
      reportFailure('İşaret kaydedilemedi', error);
    } finally {
      setSaving(false);
    }
  };

  const at = editingPin ? [editingPin.lat, editingPin.lng] : draft;

  return (
    <div ref={ref} className="drawer drawer-pin" role="dialog" aria-labelledby="pin-form-title">
      <div className="drawer-head">
        <h2 id="pin-form-title">{editingPin ? 'İşareti düzenle' : 'Yeni işaret'}</h2>
        <button type="button" className="icon-btn" aria-label="Kapat" onClick={closePinForm}>
          <X size={17} strokeWidth={1.75} />
        </button>
      </div>
      <form
        className="drawer-body form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="hint">
          {at ? (
            <>
              <span className="num">
                {at[0].toFixed(3)}° K, {at[1].toFixed(3)}° D
              </span>
              {editingPin ? null : <span className="desk-only">. Başka bir nokta için haritaya basın.</span>}
            </>
          ) : (
            'Haritada bir noktaya basın.'
          )}
        </p>
        <label className="field">
          <span>Başlık</span>
          <input
            id="pin-title"
            data-autofocus
            name="title"
            autoComplete="off"
            maxLength={200}
            value={form.title}
            placeholder="Örnek: Hayfa limanı, hava savunma hareketliliği"
            aria-invalid={titleError}
            aria-describedby={titleError ? 'pin-title-error' : undefined}
            onChange={(e) => {
              setForm({ ...form, title: e.target.value });
              if (e.target.value.trim()) setTitleError(false);
            }}
          />
          {titleError ? (
            <span id="pin-title-error" className="field-error">
              Başlık yazın, işaret haritada bu adla görünür.
            </span>
          ) : null}
        </label>
        <fieldset className="field">
          <legend>Tür</legend>
          <div className="choice-grid">
            {PIN_CATEGORIES.map(({ key, label, Icon }) => (
              <label key={key} className="choice">
                <input type="radio" name="pin-category" checked={form.category === key} onChange={() => setForm({ ...form, category: key })} />
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>Not (isteğe bağlı)</span>
          <textarea
            name="description"
            rows={4}
            maxLength={2000}
            value={form.description}
            placeholder="Kaynak, saat ya da gözlem ayrıntısı"
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={saving || (!editingPin && !draft)}>
          {saving ? 'Kaydediliyor…' : editingPin ? 'Değişikliği kaydet' : 'İşareti kaydet'}
        </button>
      </form>
    </div>
  );
}

export default PinForm;
