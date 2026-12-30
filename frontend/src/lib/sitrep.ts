import { apiFetch } from './api';
import { expectOk, reportFailure } from './failure';
import { showToast } from './toast';

async function fetchReport(): Promise<string> {
  const response = await expectOk(await apiFetch('/api/events/sitrep?hours=24&format=markdown'));
  return response.text();
}

export async function downloadSitRep(): Promise<void> {
  try {
    const url = URL.createObjectURL(new Blob([await fetchReport()], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `wartracker-durum-raporu-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    // Revoking in the same task can cancel the download it was made for.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    showToast('Son 24 saatin durum raporu indirildi.', 'success');
  } catch (error) {
    reportFailure('Durum raporu indirilemedi', error);
  }
}

export async function copySitRep(): Promise<void> {
  let report: string;
  try {
    report = await fetchReport();
  } catch (error) {
    reportFailure('Durum raporu alınamadı', error);
    return;
  }
  try {
    await navigator.clipboard.writeText(report);
    showToast('Son 24 saatin durum raporu panoya kopyalandı.', 'success');
  } catch {
    showToast('Tarayıcı panoya yazmaya izin vermedi. Raporu indirmeyi deneyin.', 'error');
  }
}
