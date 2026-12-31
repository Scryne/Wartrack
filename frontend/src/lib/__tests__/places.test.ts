import { describe, expect, it } from 'vitest';
import type { Event, NewsPin } from '../../types';
import { buildReports, groupPlaces, OFF_TOPIC_SUMMARY, placeTitle, tally } from '../places';

const pin = (over: Partial<NewsPin>): NewsPin =>
  ({ id: 1, title: 'Story', source: 'A', link: 'https://a.example/1', category: 'haber', pubDate: '2026-12-31T08:00:00.000Z', lat: 35.689, lng: 51.389, placeName: 'Tahran', placePrecision: 'place', aiSummary: null, ...over }) as NewsPin;
const event = (over: Partial<Event>): Event =>
  ({ id: 9, articleId: 1, title: 'Story', source: 'A', severity: '4', lat: 35.689, lng: 51.389, createdAt: '2026-12-31T08:00:00.000Z', ...over }) as Event;

describe('reports', () => {
  it('counts a story and the event made from it once, with the event severity', () => {
    const reports = buildReports([pin({})], [event({})]);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ articleId: 1, eventId: 9, level: 4 });
  });

  it('keeps an event whose story is not on the map', () => {
    expect(buildReports([pin({ id: 2 })], [event({})]).map((r) => r.key).sort()).toEqual(['a2', 'e9']);
  });

  it('does not pass the off-topic answer off as a summary', () => {
    expect(buildReports([pin({ aiSummary: OFF_TOPIC_SUMMARY })], [])[0].summary).toBeNull();
  });

  it('orders by time, oldest first, and drops unreadable dates', () => {
    const reports = buildReports([pin({ id: 1 }), pin({ id: 2, pubDate: '2026-12-31T06:00:00.000Z' }), pin({ id: 3, pubDate: 'yesterday' })], []);
    expect(reports.map((r) => r.articleId)).toEqual([2, 1]);
  });
});

describe('places', () => {
  it('keeps country-wide reports apart from a city on the same point', () => {
    const places = groupPlaces(buildReports([pin({ id: 1 }), pin({ id: 2, placeName: 'İran', placePrecision: 'country' })], []));
    expect(places.map(placeTitle).sort()).toEqual(['Tahran', 'İran geneli']);
  });

  it('takes the gravest severity in the place', () => {
    const [place] = groupPlaces(buildReports([pin({ id: 1 }), pin({ id: 2 })], [event({ articleId: 2, severity: '5' })]));
    expect(place.level).toBe(5);
    expect(tally(place.reports)).toEqual({ news: 1, event: 0, critical: 0, grave: 1 });
  });

  it('leaves out reports without a point', () => {
    expect(groupPlaces(buildReports([pin({ lat: null as never, lng: null as never })], []))).toEqual([]);
  });
});
