import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToastStore } from '../../lib/toast';
import BriefPanel from '../../panels/BriefPanel';
import { useAuthStore } from '../../stores/useAuthStore';
import { useBriefStore } from '../../stores/useBriefStore';
import { useOverlayStore } from '../../stores/useOverlayStore';
import { useSettingsStore } from '../../stores/useSettingsStore';

describe('BriefPanel without an operator key', () => {
  beforeEach(() => {
    useBriefStore.setState({ brief: null, loading: false, error: null, needsKey: false });
    useToastStore.setState({ toasts: [] });
    useAuthStore.setState({ apiKey: '' });
    useOverlayStore.getState().setBriefOpen(true);
  });
  afterEach(() => {
    useOverlayStore.getState().setBriefOpen(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('says it once, leads to the key field, and asks again when a key arrives', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    const setOpen = vi.spyOn(useSettingsStore.getState(), 'setOpen').mockImplementation(() => undefined);
    render(<BriefPanel />);

    const button = await screen.findByRole('button', { name: 'Anahtarı gir' });
    expect(useToastStore.getState().toasts).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Yeniden yaz' })).toBeDisabled();
    fireEvent.click(button);
    expect(setOpen).toHaveBeenCalledWith(true, 'security');

    fetchMock.mockResolvedValue(new Response(JSON.stringify({ brief: 'Son 6 saat\nSakin.', model: 'x' }), { status: 200 }));
    useAuthStore.setState({ apiKey: 'yeni-anahtar' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Anahtarı gir' })).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Yeniden yaz' })).toBeEnabled());
  });
});
