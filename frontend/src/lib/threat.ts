export type ThreatLevel = 1 | 2 | 3 | 4 | 5;

/** Same thresholds as backend/src/lib/severity.ts. */
export const EVENT_SEVERITY = 3;
export const CRITICAL_SEVERITY = 4;

/** Same words as backend/src/services/threat.service.ts, in sentence case. */
export const THREAT_LABEL: Record<ThreatLevel, string> = {
  1: 'Düşük',
  2: 'Kontrol altında',
  3: 'Gerilim',
  4: 'Yüksek risk',
  5: 'Kritik alarm'
};

export const TREND_LABEL: Record<'ESCALATING' | 'STABLE' | 'DE-ESCALATING', string> = {
  ESCALATING: 'Sıklaşıyor',
  STABLE: 'Yatay',
  'DE-ESCALATING': 'Seyrekleşiyor'
};

export const CONFIDENCE_LABEL: Record<'HIGH' | 'MEDIUM' | 'LOW', string> = {
  HIGH: 'yüksek',
  MEDIUM: 'orta',
  LOW: 'düşük'
};

/** What a severity means, so that a bare "4" never stands alone. */
export const SEVERITY_LABEL: Record<ThreatLevel, string> = {
  1: 'Haber',
  2: 'Askerî hareket',
  3: 'Olay',
  4: 'Kritik',
  5: 'Çok ağır'
};

export function toLevel(value: string | number | null | undefined): ThreatLevel {
  return Math.min(5, Math.max(1, Math.round(Number(value) || 1))) as ThreatLevel;
}
