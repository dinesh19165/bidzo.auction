import { useEffect, useState } from 'react';
import { SectionShell } from '../components/SectionShell';
import { AuctionCard } from '../components/cards/MarketplaceCards';
import { getAuctions, getAuctionWinner, getEffectiveAuctionStatus, type AuctionListItem } from '../api/auctionApi';
import { getAuctionPaymentStates, type AuctionPaymentState } from '../api/orderApi';
import { EmptyState, ErrorState, SkeletonCard } from '../components/loading/LoadingComponents';
import { useAuth } from '../context/AuthContext';
import { filterCustomerAuctionListings, isExcludedCustomerAuctionStatus } from '../utils/customerAuctionListings';

type AuctionCardItem = AuctionListItem & {
  isWinner?: boolean;
  paymentStatus?: 'completed' | 'pending' | 'failed' | 'refunded' | 'unavailable';
};

type AuctionListingCandidate = AuctionCardItem & {
  effectiveStatus: ReturnType<typeof getEffectiveAuctionStatus>;
};

export function AuctionsPage() {
  const { user } = useAuth();
  const [auctions, setAuctions] = useState<AuctionCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadAuctions = async () => {
      setLoading(true);
      setError(null);
      try {
        const items = await getAuctions();
        const classifiedItems: AuctionListingCandidate[] = items.map((item) => ({
          ...item,
          effectiveStatus: getEffectiveAuctionStatus(item.backendStatus, item.startAt, item.endAt),
        }));
        const activeAuctions = classifiedItems.filter((item) => item.effectiveStatus === 'RUNNING');
        const endedAuctions = classifiedItems.filter((item) => (
          item.effectiveStatus === 'ENDED' && !isExcludedCustomerAuctionStatus(item.backendStatus)
        ));

        const endedWins = user?.id
          ? (await Promise.all(endedAuctions.map(async (item) => {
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

        const listings = [
          ...activeAuctions,
          ...endedWins.map((item) => {
            const paymentState = paymentStates.get(item.id);
            const paymentStatus: AuctionCardItem['paymentStatus'] = paymentState?.paymentStatus ?? 'unavailable';
            return {
              ...item,
              paymentStatus,
            };
          }),
        ];
        const visibleListings = filterCustomerAuctionListings(listings);
        if (!cancelled) {
          setAuctions(visibleListings);
        }
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Unable to load auctions');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadAuctions();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  return (
    <SectionShell title="Auctions" subtitle="Active live auctions and your unpaid winning auctions">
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
        <EmptyState title="No auctions found" description="There are no active live auctions or unpaid winning auctions right now." />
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
