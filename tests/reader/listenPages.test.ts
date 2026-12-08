import { describe, expect, test } from 'vitest';
import { listenPages, shownListenPage } from '../../src/reader/listenPages';

describe('listenPages', () => {
  test('Videos, Podcasts and Lessons, in that order, each only while it is offered', () => {
    expect(listenPages({ videos: true, podcasts: true }, true)).toEqual(['videos', 'podcasts', 'lessons']);
    expect(listenPages({ videos: false, podcasts: true }, true)).toEqual(['podcasts', 'lessons']);
    expect(listenPages({ videos: true, podcasts: false }, false)).toEqual(['videos']);
    expect(listenPages({ videos: false, podcasts: false }, true)).toEqual(['lessons']);
    expect(listenPages({ videos: false, podcasts: false }, false)).toEqual([]);
  });
});

describe('shownListenPage', () => {
  test('opens on the page picked last', () => {
    expect(shownListenPage(['videos', 'podcasts', 'lessons'], 'podcasts')).toBe('podcasts');
    expect(shownListenPage(['videos', 'podcasts', 'lessons'], 'lessons')).toBe('lessons');
  });

  test('a page that is gone (its switch turned off) falls back to Lessons, else the first page', () => {
    expect(shownListenPage(['podcasts', 'lessons'], 'videos')).toBe('lessons');
    expect(shownListenPage(['videos', 'podcasts'], 'lessons')).toBe('videos');
    expect(shownListenPage(['podcasts'], 'videos')).toBe('podcasts');
    expect(shownListenPage([], 'videos')).toBeNull();
  });
});
