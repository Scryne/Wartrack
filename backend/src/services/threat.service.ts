import db from "../db";
import { sqliteIsoNow } from "../lib/time";
import { clusterRecentEvents, isCorroborated } from "./corroboration.service";

export interface ThreatDriver {
  factor: string;
  weight: number;
  description: string;
}

export interface ExplainableThreatAnalysis {
  threatLevel: 1 | 2 | 3 | 4 | 5;
  threatLabel: "DÜŞÜK" | "KONTROL ALTINDA" | "GERİLİM" | "YÜKSEK RİSK" | "KRİTİK ALARM";
  confidence: "HIGH" | "MEDIUM" | "LOW";
  drivers: ThreatDriver[];
  metrics: {
    criticalEventsLast1h: number;
    criticalEventsLast24h: number;
    totalEventsLast24h: number;
    recent6hCount: number;
    prior6hCount: number;
    activeHotspotsCount: number;
    corroboratedClustersCount: number;
  };
  temporalTrend: "ESCALATING" | "STABLE" | "DE-ESCALATING";
  calculatedAt: string;
}

const THREAT_LABELS: Record<number, ExplainableThreatAnalysis["threatLabel"]> = {
  1: "DÜŞÜK",
  2: "KONTROL ALTINDA",
  3: "GERİLİM",
  4: "YÜKSEK RİSK",
  5: "KRİTİK ALARM"
};

export function computeExplainableThreat(): ExplainableThreatAnalysis {
  const crit1h = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM events
         WHERE CAST(severity AS INTEGER) >= 4 AND createdAt > ${sqliteIsoNow("-1 hour")}`
      )
      .get() as { cnt: number }
  ).cnt;

  const crit24h = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM events
         WHERE CAST(severity AS INTEGER) >= 4 AND createdAt > ${sqliteIsoNow("-24 hours")}`
      )
      .get() as { cnt: number }
  ).cnt;

  const total24h = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM events WHERE createdAt > ${sqliteIsoNow("-24 hours")}`)
      .get() as { cnt: number }
  ).cnt;

  const recent6h = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM events WHERE createdAt > ${sqliteIsoNow("-6 hours")}`)
      .get() as { cnt: number }
  ).cnt;

  const prior6h = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt FROM events
         WHERE createdAt > ${sqliteIsoNow("-12 hours")} AND createdAt <= ${sqliteIsoNow("-6 hours")}`
      )
      .get() as { cnt: number }
  ).cnt;

  const distinctLocations = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT ROUND(lat, 1) || ':' || ROUND(lng, 1)) as cnt
         FROM events
         WHERE lat IS NOT NULL AND lng IS NOT NULL AND createdAt > ${sqliteIsoNow("-24 hours")}`
      )
      .get() as { cnt: number }
  ).cnt;

  const clusters = clusterRecentEvents(24);
  // Two independent sources or more: a lone report from a well-known
  // organisation used to count as "corroborated by several sources".
  const corroborated = clusters.filter(isCorroborated);

  const drivers: ThreatDriver[] = [];

  // Determine Level & Drivers
  let threatLevel = 1;
  if (crit1h > 10) {
    threatLevel = 5;
    drivers.push({
      factor: "CRITICAL_BURST_1H",
      weight: 5,
      description: `Son 1 saatte ${crit1h} kritik olay`
    });
  } else if (crit1h > 5) {
    threatLevel = 4;
    drivers.push({
      factor: "HIGH_SEVERITY_1H",
      weight: 4,
      description: `Son 1 saatte ${crit1h} kritik olay`
    });
  } else if (crit1h > 2 || crit24h > 8) {
    threatLevel = 3;
    drivers.push({
      factor: "ELEVATED_CONFLICT",
      weight: 3,
      description:
        crit1h > 2
          ? `Son 1 saatte ${crit1h} kritik olay`
          : `Son 24 saatte ${crit24h} kritik olay`
    });
  } else if (crit1h > 0 || crit24h > 2) {
    threatLevel = 2;
    drivers.push({
      factor: "MONITORED_TENSION",
      weight: 2,
      description: crit1h > 0 ? `Son 1 saatte ${crit1h} kritik olay` : `Son 24 saatte ${crit24h} kritik olay`
    });
  } else {
    drivers.push({
      factor: "BASELINE_ACTIVITY",
      weight: 1,
      description: crit24h > 0 ? `Son 24 saatte yalnız ${crit24h} kritik olay` : "Son 24 saatte kritik olay yok"
    });
  }

  // Temporal Trend Driver
  let temporalTrend: ExplainableThreatAnalysis["temporalTrend"] = "STABLE";
  if (recent6h > prior6h * 1.5 && recent6h >= 4) {
    temporalTrend = "ESCALATING";
    drivers.push({
      factor: "FREQUENCY_SPIKE",
      weight: 2,
      description: `Olaylar sıklaşıyor: son 6 saatte ${recent6h}, önceki 6 saatte ${prior6h}`
    });
  } else if (recent6h < prior6h * 0.5 && prior6h >= 4) {
    temporalTrend = "DE-ESCALATING";
    drivers.push({
      factor: "ACTIVITY_DOWNTREND",
      weight: -1,
      description: `Olaylar seyrekleşiyor: son 6 saatte ${recent6h}, önceki 6 saatte ${prior6h}`
    });
  }

  // Geographic Spread Driver
  if (distinctLocations >= 4) {
    drivers.push({
      factor: "GEOGRAPHIC_DISPERSION",
      weight: 2,
      description: `Olaylar ${distinctLocations} ayrı noktada`
    });
  }

  // Evidence Confidence
  let confidence: ExplainableThreatAnalysis["confidence"] = "LOW";
  if (corroborated.length >= 3 || (crit1h >= 2 && corroborated.length >= 1)) {
    confidence = "HIGH";
    drivers.push({
      factor: "CORROBORATED_EVIDENCE",
      weight: 2,
      description: `${corroborated.length} olay birden fazla bağımsız kaynakta`
    });
  } else if (corroborated.length >= 1 || total24h >= 5) {
    confidence = "MEDIUM";
  }

  return {
    threatLevel: threatLevel as 1 | 2 | 3 | 4 | 5,
    threatLabel: THREAT_LABELS[threatLevel] ?? "DÜŞÜK",
    confidence,
    drivers,
    metrics: {
      criticalEventsLast1h: crit1h,
      criticalEventsLast24h: crit24h,
      totalEventsLast24h: total24h,
      recent6hCount: recent6h,
      prior6hCount: prior6h,
      activeHotspotsCount: distinctLocations,
      corroboratedClustersCount: corroborated.length
    },
    temporalTrend,
    calculatedAt: new Date().toISOString()
  };
}
