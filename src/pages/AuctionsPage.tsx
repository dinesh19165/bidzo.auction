import { useEffect, useState } from 'react';
import { SectionShell } from '../components/SectionShell';
import { AuctionCard } from '../components/cards/MarketplaceCards';
import { getAuctions, getAuctionWinner, getEffectiveAuctionStatus, type AuctionListItem } from '../api/auctionApi';
import { getAuctionPaymentStates, type AuctionPaymentState } from '../api/orderApi';
import { EmptyState, ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import { useAuth } from '../context/AuthContext';

type AuctionCardItem = AuctionListItem & {
  isWinner?: boolean;
  paymentStatus?: 'completed' | 'pending' | 'failed' | 'refunded' | 'unavailable';
};

export function AuctionsPage() {
  const { user } = useAuth();
  const [auctions, setAuctions] = useState<AuctionCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadAuctions = async () => {
      setLoading(true);
      setError(null);
      try {
        const items = await getAuctions();
        const activeAuctions = items.filter((item) => {
          const status = getEffectiveAuctionStatus(item.backendStatus, item.startAt, item.endAt);
          return status === 'RUNNING' || status === 'SCHEDULED';
        });

        const endedWins = user?.id
          ? (await Promise.all(items
            .filter((item) => getEffectiveAuctionStatus(item.backendStatus, item.startAt, item.endAt) === 'ENDED')
            .map(async (item) => {
              try {
                const winner = await getAuctionWinner(item.id);
                return Number(winner.winnerId) === Number(user.id)
                  ? { ...item, winningAmount: winner.finalPrice ?? null, isWinner: true as const }
                  : null;
              } catch (winnerError) {
                const message = winnerError instanceof Error ? winnerError.message.toLowerCase() : '';
                if (!message.includes('not found') && !message.includes('404')) {
                  console.warn(`Could not load winner for ended auction ${item.id}`, winnerError);
                }
                return null;
              }
            }))).filter((item): item is NonNullable<typeof item> => item !== null)
          : [];

        let paymentStates = new Map<number, AuctionPaymentState | null>();
        if (endedWins.length > 0) {
          try {
            paymentStates = await getAuctionPaymentStates(endedWins);
          } catch (paymentError) {
            console.warn('Could not verify auction payment states', paymentError);
          }
        }

        setAuctions([
          ...activeAuctions,
          ...endedWins.map((item) => {
            const paymentState = paymentStates.get(item.id);
            return {
              ...item,
              paymentStatus: paymentState?.paymentStatus ?? 'unavailable',
            };
          }),
        ]);
      } catch (err: any) {
        setError(err?.message || 'Unable to load auctions');
      } finally {
        setLoading(false);
      }
    };

    loadAuctions();
  }, [user?.id]);

  return (
    <SectionShell title="Auctions" subtitle="Live, upcoming, and closed bidding">
      {loading ? (
        <div className="grid grid-cols-1 justify-items-center gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-sm">
              <SkeletonCard />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState title="Auction load failed" description={error} />
      ) : auctions.length === 0 ? (
        <EmptyState title="No auctions found" description="There are no auctions available right now. Please check back later." />
      ) : (
        <div className="grid grid-cols-1 justify-items-center gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
          {auctions.map((item) => (
            <AuctionCard
              key={item.id}
              id={item.id}
              title={item.title}
              image={item.image}
              status={item.status}
              currentBid={item.currentBid}
              winningAmount={item.winningAmount}
              isWinner={item.isWinner}
              paymentStatus={item.paymentStatus}
              startingPrice={item.startingPrice}
              startAt={item.startAt}
              endsIn={item.endsIn}
              seller={item.seller}
              verified={item.verified}
              watchers={item.watchers}
              participants={item.participants}
              condition={item.condition}
            />
          ))}
        </div>
      )}
    </SectionShell>
  );
}
