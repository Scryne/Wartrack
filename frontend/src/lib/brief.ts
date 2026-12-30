import type { Brief } from '../stores/useBriefStore';
import { hasDisallowedScript, sanitizeTextOutput } from './textGuard';

/**
 * Who wrote the situation brief, in words an operator can act on. The panel
 * used to show the raw provider id ("RULE", "OLLAMA"), which left open whether
 * a paragraph was model output or a count-based fallback.
 */
export function describeBriefSource({ model, modelName, modelFailed }: Pick<Brief, 'model' | 'modelName' | 'modelFailed'>): string {
  switch (model) {
    case 'ollama':
      return modelName ? `Yerel model, ${modelName}` : 'Yerel model';
    case 'gemini':
      return modelName ? `Gemini, ${modelName}` : 'Gemini';
    case 'rule':
      return modelFailed ? 'Model yanıt vermedi, olay sayımından yazıldı' : 'Model kapalı, olay sayımından yazıldı';
    case 'none':
      return 'Yazılacak veri yok';
    default:
      return model || 'Kaynak belirtilmedi';
  }
}

export interface BriefSection {
  key: 'summary' | 'critical' | 'trend';
  title: string;
  /** Lists come from the model or the counts; both send one point per line. */
  bullets: string[];
  paragraphs: string[];
}

const TITLES: Record<BriefSection['key'], string> = {
  summary: 'Son 6 saat',
  critical: 'Kritik gelişme',
  trend: 'Eğilim'
};

function headingKey(title: string): BriefSection['key'] | null {
  const normalized = title.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (normalized.includes('son 6 saat')) return 'summary';
  if (normalized.includes('kritik')) return 'critical';
  if (normalized.includes('trend')) return 'trend';
  return null;
}

export function parseBrief(markdown: string): BriefSection[] {
  const text = hasDisallowedScript(markdown) ? '' : sanitizeTextOutput(markdown);
  const sections = (Object.keys(TITLES) as BriefSection['key'][]).map((key): BriefSection => ({ key, title: TITLES[key], bullets: [], paragraphs: [] }));
  let current: BriefSection | undefined;

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      const key = headingKey(line.slice(3));
      current = sections.find((s) => s.key === key);
      continue;
    }
    const bullet = line.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
    if (bullet) current?.bullets.push(bullet[1]);
    else current?.paragraphs.push(line);
  }
  return sections;
}
