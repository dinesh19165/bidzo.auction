import type { PromotionalBanner } from '../api/promotionalBannerApi';

export function getActivePromotionalBanners(banners: PromotionalBanner[]): PromotionalBanner[] {
  return banners
    .filter((banner) => (banner.isActive ?? banner.active) === true)
    .slice()
    .sort((first, second) => first.displayOrder - second.displayOrder);
}
