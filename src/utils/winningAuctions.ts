export type WinningAuctionPaymentStatus = 'completed' | 'pending' | 'failed' | 'refunded' | 'unavailable';

export interface WinningAuctionSummaryItem {
  finalPrice: string | number;
  paymentStatus: WinningAuctionPaymentStatus;
}

export function filterUnpaidWinningAuctions<T extends { paymentStatus: WinningAuctionPaymentStatus }>(
  items: T[],
): Array<T & { paymentStatus: 'pending' | 'failed' }> {
  return items.filter(
    (item): item is T & { paymentStatus: 'pending' | 'failed' } => item.paymentStatus === 'pending' || item.paymentStatus === 'failed',
  );
}

export function parseWinningAmount(value: string | number): number | null {
  const rawValue = String(value).trim();
  if (!rawValue) return null;

  const numericValue = rawValue.replace(/[^0-9.-]/g, '');
  if (!numericValue) return null;

  const amount = Number(numericValue);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function summarizeWinningAuctions(items: WinningAuctionSummaryItem[]) {
  const summary = items.reduce(
    (summary, item) => {
      const amount = parseWinningAmount(item.finalPrice);
      if (amount !== null) {
        summary.totalWinningValue += amount;
      } else summary.hasInvalidAmount = true;
      if (item.paymentStatus === 'completed') summary.paymentCompletedCount += 1;
      if (item.paymentStatus === 'pending') summary.paymentPendingCount += 1;
      if (item.paymentStatus === 'failed') summary.paymentFailedCount += 1;
      return summary;
    },
    {
      totalWinningValue: 0,
      hasInvalidAmount: false,
      paymentPendingCount: 0,
      paymentFailedCount: 0,
      paymentCompletedCount: 0,
    },
  );

  return {
    totalWinningValue: items.length > 0 && !summary.hasInvalidAmount ? summary.totalWinningValue : null,
    paymentPendingCount: summary.paymentPendingCount,
    paymentFailedCount: summary.paymentFailedCount,
    paymentCompletedCount: summary.paymentCompletedCount,
  };
}

export function firstAvailableImage(...candidates: Array<string | null | undefined>): string {
  return candidates.find((candidate) => Boolean(candidate?.trim()))?.trim() || '/logo.png';
}

export function paginateItems<T>(items: T[], page: number, pageSize: number): T[] {
  const safePage = Math.max(1, Math.floor(page));
  const safePageSize = Math.max(1, Math.floor(pageSize));
  return items.slice((safePage - 1) * safePageSize, safePage * safePageSize);
}
