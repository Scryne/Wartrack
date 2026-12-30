import { ApiKeyError } from './api';
import { showToast } from './toast';

/** An error the server explained; `status` lets callers tell 429 from 500. */
export class HttpError extends Error {
  constructor(readonly status: number, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.name = 'HttpError';
  }
}

/** Throws for a non-2xx answer, carrying the server's own message when it sent one. */
export async function expectOk(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body: unknown = await response.json().catch(() => null);
  const message = body && typeof body === 'object' && 'message' in body && typeof body.message === 'string' ? body.message : undefined;
  throw new HttpError(response.status, message);
}

export function describeFailure(error: unknown): string {
  if (error instanceof HttpError) {
    if (error.status === 429) return 'Çok sık istendi, bir dakika bekleyin.';
    if (error.status === 409) return 'Aynı iş zaten sürüyor, bitmesini bekleyin.';
    if (error.status === 404) return 'Kayıt sunucuda bulunamadı, silinmiş olabilir.';
    return `Sunucu isteği işleyemedi (HTTP ${error.status}).`;
  }
  return 'Sunucuya ulaşılamadı. Çalıştığını kontrol edip tekrar deneyin.';
}

/**
 * Tell the operator that `what` did not happen, and why. A refused key is
 * skipped: apiFetch has already said so.
 */
export function reportFailure(what: string, error: unknown): void {
  if (error instanceof ApiKeyError) return;
  showToast(`${what}. ${describeFailure(error)}`, 'error');
}
