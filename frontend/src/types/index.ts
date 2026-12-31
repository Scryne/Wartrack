export type PinCategory = 'strike' | 'movement' | 'nuclear' | 'naval' | 'air' | 'info';

export type ConfidenceLabel = 'Düşük' | 'Orta' | 'Yüksek';

export interface Article {
  id: number;
  guid: string;
  title: string;
  description: string;
  link: string;
  pubDate: string;
  source: string;
  category: string;
  /** Set when the gazetteer placed the story on the map. */
  lat?: number | null;
  lng?: number | null;
  /** The server's verdict: placed in the region *and* about the conflict. */
  inTheatre?: boolean;
  /** 1-5, read by the same rules as the event log; null outside the theatre. */
  severity?: number | null;
  /** Independent sources reporting the same event, this one included. */
  corroborationCount?: number;
  aiSummary?: string | null;
  reliabilityScore?: number;
  confidenceLabel?: ConfidenceLabel;
  /** What the gazetteer calls the point, and how closely the story names it. */
  placeName?: string | null;
  placePrecision?: 'place' | 'area' | 'country' | null;
  reliabilitySignals?: string[];
  insufficientData?: boolean;
}

/** An article the map can draw. */
export type NewsPin = Article & { lat: number; lng: number };

export interface Pin {
  id: number;
  lat: number;
  lng: number;
  title: string;
  description: string;
  category: PinCategory;
  createdAt: string;
  updatedAt: string;
}

export interface Event {
  id: number;
  articleId?: number | null;
  type: string;
  title: string;
  description: string;
  severity: string;
  source: string;
  link?: string | null;
  lat?: number | null;
  lng?: number | null;
  placeName?: string | null;
  placePrecision?: 'place' | 'area' | 'country' | null;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  center: [number, number];
  zoom: number;
  /** [[güney, batı], [kuzey, doğu]]: kadraj her panel genişliğinde bu kutuya sığdırılır. */
  bounds: [[number, number], [number, number]];
}
