import assert from 'node:assert/strict';
import test from 'node:test';
import type { PromotionalBanner } from '../src/api/promotionalBannerApi';
import { getActivePromotionalBanners } from '../src/utils/homePromotionalBanners';

const banner = (id: number, displayOrder: number, active: boolean): PromotionalBanner => ({
  id,
  title: `Banner ${id}`,
  imageUrl: `/banner-${id}.jpg`,
  displayOrder,
  active,
});

test('filters inactive banners and sorts active banners by display order', () => {
  const banners = [banner(3, 3, true), banner(2, 2, false), banner(1, 1, true)];

  assert.deepEqual(getActivePromotionalBanners(banners).map(({ id }) => id), [1, 3]);
});

test('supports the isActive API field without mutating the response order', () => {
  const banners: PromotionalBanner[] = [
    { ...banner(2, 2, false), isActive: true },
    { ...banner(1, 1, true), isActive: false },
  ];

  assert.deepEqual(getActivePromotionalBanners(banners).map(({ id }) => id), [2]);
  assert.deepEqual(banners.map(({ id }) => id), [2, 1]);
});
