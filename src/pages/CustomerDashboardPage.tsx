import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BellRing,
  CheckCircle2,
  FileText,
  Gavel,
  Heart,
  MessageCircleMore,
  PackageCheck,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  Wallet2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { SectionShell } from '../components/SectionShell';
import { getCustomerDashboard, type CustomerDashboardResponse } from '../api/customerApi';
import { getConversations, type ConversationResponse } from '../api/messageApi';
import { getRewardsSummary, type RewardsRecord } from '../api/rewardsApi';
import { useAuth } from '../context/AuthContext';
import { useNotificationContext } from '../context/NotificationContext';
import { NotificationList } from '../components/notifications/NotificationList';

function formatTimestamp(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatCurrency(value: number | string | null | undefined) {
  if (typeof value === 'number') return `₹${value.toLocaleString('en-IN')}`;
  if (typeof value === 'string') {
    const numericValue = Number(value);
    return value.trim() && Number.isFinite(numericValue) ? `₹${numericValue.toLocaleString('en-IN')}` : value || '—';
  }
  return '—';
}

function DashboardEmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="customer-dashboard-empty">
      <span><Icon aria-hidden="true" /></span>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

function DashboardSectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div className="customer-dashboard-section-title">
      <p>{eyebrow}</p>
      <h2>{title}</h2>
      {description ? <span>{description}</span> : null}
    </div>
  );
}

export function CustomerDashboardPage() {
  const [dashboardData, setDashboardData] = useState<CustomerDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [rewardsSummary, setRewardsSummary] = useState<RewardsRecord | null>(null);
  const { user } = useAuth();
  const { unreadCount } = useNotificationContext();

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const [dashboardResult, conversationsResult] = await Promise.allSettled([getCustomerDashboard(), getConversations()]);
        if (dashboardResult.status === 'rejected') throw dashboardResult.reason;
        setDashboardData(dashboardResult.value);
        if (conversationsResult.status === 'fulfilled') {
          setConversations(Array.isArray(conversationsResult.value) ? conversationsResult.value : []);
          setActivityError(null);
        } else {
          setActivityError('Unable to load messages right now.');
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Failed to load dashboard');
      } finally {
        setIsLoading(false);
      }
    };

    void loadDashboard();
  }, []);

  useEffect(() => {
    getRewardsSummary().then(setRewardsSummary).catch(() => setRewardsSummary(null));
  }, []);

  const profile = dashboardData?.profile ?? null;
  const activeBidsCount = dashboardData?.activeBidsCount ?? 0;
  const wonAuctionsCount = dashboardData?.wonAuctionsCount ?? 0;
  const wishlistCount = dashboardData?.wishlistCount ?? 0;
  const walletBalance = dashboardData?.walletBalance ?? 0;
  const recentTransactions = Array.isArray(dashboardData?.recentTransactions) ? dashboardData.recentTransactions : [];
  const recentOrders = Array.isArray(dashboardData?.recentOrders) ? dashboardData.recentOrders : [];
  const unreadMessageCount = dashboardData?.unreadMessageCount ?? 0;
  const pendingInvoicesCount = dashboardData?.pendingInvoicesCount ?? 0;
  const parsedCompletion = Number(dashboardData?.profileCompletionPercentage ?? 0);
  const profileCompletionPercentage = Number.isFinite(parsedCompletion) ? Math.min(100, Math.max(0, parsedCompletion)) : 0;
  const profileName = profile ? [profile.firstName, profile.lastName].filter(Boolean).join(' ') : '';
  const displayName = profileName || profile?.email || user?.name || user?.email || 'Customer';
  const rewardValue = (keys: string[]) => keys.map((key) => rewardsSummary?.[key]).find((value) => value !== undefined && value !== null && value !== '');
  const loyaltyPoints = rewardValue(['loyaltyPoints', 'availablePoints', 'points']);
  const loyaltyPointsLabel = loyaltyPoints === undefined
    ? '—'
    : Number.isFinite(Number(loyaltyPoints))
      ? Number(loyaltyPoints).toLocaleString('en-IN')
      : String(loyaltyPoints);
  const unreadConversations = conversations.filter((conversation) => conversation.unreadCount > 0);

  if (isLoading) {
    return (
      <SectionShell title="Customer dashboard" subtitle="Notifications & Updates" headingClassName="customer-dashboard-shell-heading">
        <div className="customer-dashboard-page">
          <div className="customer-dashboard-loading" role="status">
            <span />
            <p>Loading your dashboard…</p>
          </div>
        </div>
      </SectionShell>
    );
  }

  if (error) {
    return (
      <SectionShell title="Customer dashboard" subtitle="Notifications & Updates" headingClassName="customer-dashboard-shell-heading">
        <div className="customer-dashboard-page">
          <div className="customer-dashboard-error" role="alert">
            <p>We couldn’t load your dashboard.</p>
            <span>{error}</span>
            <button type="button" onClick={() => window.location.reload()}>Retry</button>
          </div>
        </div>
      </SectionShell>
    );
  }

  const stats: Array<{ label: string; value: string; icon: LucideIcon; route: string; tone: string }> = [
    { label: 'Active Bids', value: String(activeBidsCount), icon: Gavel, route: '/customer/bids', tone: 'blue' },
    { label: 'Won Auctions', value: String(wonAuctionsCount), icon: CheckCircle2, route: '/customer/auctions/won', tone: 'green' },
    { label: 'Wishlist', value: String(wishlistCount), icon: Heart, route: '/customer/wishlist', tone: 'rose' },
    { label: 'Wallet Balance', value: formatCurrency(walletBalance), icon: Wallet2, route: '/customer/wallet', tone: 'blue' },
  ];

  return (
    <SectionShell title="Customer overview" subtitle={`Welcome back, ${displayName}`} headingClassName="customer-dashboard-shell-heading">
      <div className="customer-dashboard-page">
        <section className="customer-dashboard-updates-section">
          <DashboardSectionTitle eyebrow="CUSTOMER DASHBOARD" title="Notifications & Updates" description="Stay updated with your auctions, messages and invoices." />
          <div className="customer-dashboard-intro">
            <div>
              <p>Your BIDZO activity, all in one place.</p>
              <span>Updates for auctions, messages and invoices.</span>
            </div>
            <div className="customer-dashboard-intro-icon" aria-hidden="true"><BellRing /></div>
          </div>

          <div className="customer-dashboard-notifications" aria-label="Notifications and updates">
          <article className="customer-dashboard-card customer-dashboard-notification-card">
            <header className="customer-dashboard-card-heading">
              <span className="customer-dashboard-icon blue"><BellRing aria-hidden="true" /></span>
              <h2>Notifications</h2>
              <span className="customer-dashboard-count">{unreadCount}</span>
              <Link to="/customer/notifications" aria-label="View all notifications" className="customer-dashboard-heading-link"><ArrowRight aria-hidden="true" /></Link>
            </header>
            <div className="customer-dashboard-notification-content">
              <NotificationList compact limit={3} variant="dashboard" />
            </div>
          </article>

          <article className="customer-dashboard-card">
            <header className="customer-dashboard-card-heading">
              <span className="customer-dashboard-icon blue"><MessageCircleMore aria-hidden="true" /></span>
              <h2>Unread messages</h2>
              <Link to="/customer/messages" aria-label="Open messages" className="customer-dashboard-heading-link"><ArrowRight aria-hidden="true" /></Link>
            </header>
            <div className="customer-dashboard-count-strip">
              <MessageCircleMore aria-hidden="true" />
              <span>{unreadMessageCount} unread {unreadMessageCount === 1 ? 'message' : 'messages'}</span>
            </div>
            {activityError ? (
              <p className="customer-dashboard-inline-error">{activityError}</p>
            ) : unreadMessageCount > 0 ? (
              unreadConversations.length > 0 ? (
                <div className="customer-dashboard-unread-list">
                  {unreadConversations.slice(0, 2).map((conversation) => (
                    <Link to="/customer/messages" key={conversation.id} className="customer-dashboard-unread-item">
                      <span className="customer-dashboard-icon small blue"><MessageCircleMore aria-hidden="true" /></span>
                      <span className="customer-dashboard-unread-copy">
                        <strong>{conversation.participantName}</strong>
                        <span>{conversation.lastMessage || 'Open your conversation'}</span>
                      </span>
                      <b>{conversation.unreadCount}</b>
                    </Link>
                  ))}
                </div>
              ) : (
                <DashboardEmptyState icon={MessageCircleMore} title="Unread messages" description="Open your inbox to read your latest messages." />
              )
            ) : (
              <DashboardEmptyState icon={MessageCircleMore} title="No unread messages" description="Your conversations will appear here." />
            )}
          </article>

          <article className="customer-dashboard-card">
            <header className="customer-dashboard-card-heading">
              <span className="customer-dashboard-icon blue"><ReceiptText aria-hidden="true" /></span>
              <h2>Pending invoices</h2>
              <Link to="/customer/invoices" aria-label="Open invoices" className="customer-dashboard-heading-link"><ArrowRight aria-hidden="true" /></Link>
            </header>
            <div className="customer-dashboard-count-strip">
              <FileText aria-hidden="true" />
              <span>{pendingInvoicesCount} pending {pendingInvoicesCount === 1 ? 'invoice' : 'invoices'}</span>
            </div>
            {pendingInvoicesCount > 0 ? (
              <DashboardEmptyState icon={ReceiptText} title="Invoices to review" description="Open your invoices to view payment details." />
            ) : (
              <DashboardEmptyState icon={ReceiptText} title="No pending invoices" description="Your invoice details will appear here." />
            )}
          </article>
          </div>
        </section>

        <section className="customer-dashboard-section customer-dashboard-activity-section">
          <DashboardSectionTitle eyebrow="YOUR BIDZO ACTIVITY" title="Customer activity & quick access" />
          <div className="customer-dashboard-activity-layout">
            <div className="customer-dashboard-activity-column">
              <article className="customer-dashboard-card customer-dashboard-activity-card">
                <header className="customer-dashboard-card-heading">
                  <span className="customer-dashboard-icon blue"><ShoppingBag aria-hidden="true" /></span>
                  <div><h3>Recent purchases</h3><span>Order updates and history</span></div>
                  <Link to="/customer/orders" aria-label="View purchases" className="customer-dashboard-heading-link"><ArrowRight aria-hidden="true" /></Link>
                </header>
                {recentOrders.length > 0 ? (
                  <div className="customer-dashboard-order-list">
                    {recentOrders.slice(0, 3).map((order, index) => (
                      <Link key={String(order.id ?? index)} to={`/customer/orders/${order.id ?? index}`} className="customer-dashboard-order-item">
                        <span className="customer-dashboard-icon small orange"><PackageCheck aria-hidden="true" /></span>
                        <span className="customer-dashboard-order-copy">
                          <strong>{order.orderNumber || 'Order'}</strong>
                          <span>{order.status || 'Processing'}{order.createdAt ? ` · ${formatTimestamp(order.createdAt)}` : ''}</span>
                        </span>
                        <b>{formatCurrency(order.totalAmount)}</b>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <DashboardEmptyState icon={ShoppingBag} title="No recent purchases" description="Your order updates will appear here." />
                )}
              </article>

              <article className="customer-dashboard-card customer-dashboard-activity-card">
                <header className="customer-dashboard-card-heading">
                  <span className="customer-dashboard-icon orange"><Gavel aria-hidden="true" /></span>
                  <div><p className="customer-dashboard-accent-label">ACTIVE BIDS</p><h3>Auction momentum</h3></div>
                  <Link to="/customer/auctions/live" className="customer-dashboard-text-link">View auctions <ArrowRight aria-hidden="true" /></Link>
                </header>
                {activeBidsCount > 0 ? (
                  <div className="customer-dashboard-momentum">
                    <span className="customer-dashboard-momentum-icon"><Gavel aria-hidden="true" /></span>
                    <div><strong>{activeBidsCount} active {activeBidsCount === 1 ? 'bid' : 'bids'}</strong><p>Keep an eye on your auctions to stay ahead.</p></div>
                    <b>{activeBidsCount}</b>
                  </div>
                ) : (
                  <DashboardEmptyState icon={Gavel} title="No active bids" description="Your live auction activity will appear here." />
                )}
              </article>

              <article className="customer-dashboard-card customer-dashboard-activity-card">
                <header className="customer-dashboard-card-heading">
                  <span className="customer-dashboard-icon blue"><MessageCircleMore aria-hidden="true" /></span>
                  <div><h3>Recent conversations</h3><span>Messages from your marketplace</span></div>
                  <Link to="/customer/messages" className="customer-dashboard-text-link">View all <ArrowRight aria-hidden="true" /></Link>
                </header>
                {activityError && conversations.length === 0 ? (
                  <p className="customer-dashboard-inline-error">{activityError}</p>
                ) : conversations.length > 0 ? (
                  <div className="customer-dashboard-conversation-list">
                    {conversations.slice(0, 3).map((conversation) => (
                      <Link to="/customer/messages" key={conversation.id} className="customer-dashboard-conversation-item">
                        <span className="customer-dashboard-avatar">{conversation.participantName?.trim().charAt(0).toUpperCase() || <MessageCircleMore aria-hidden="true" />}</span>
                        <span className="customer-dashboard-conversation-copy">
                          <strong>{conversation.participantName}</strong>
                          <span>{conversation.lastMessage || 'No messages yet.'}</span>
                        </span>
                        <time>{formatTimestamp(conversation.lastMessageAt || conversation.updatedAt || conversation.createdAt)}</time>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <DashboardEmptyState icon={MessageCircleMore} title="No conversations yet" description="Your recent messages will appear here." />
                )}
              </article>
            </div>

            <aside className="customer-dashboard-quick-column">
              <article className="customer-dashboard-card customer-dashboard-wallet-card">
                <header className="customer-dashboard-card-heading">
                  <span className="customer-dashboard-icon blue"><Wallet2 aria-hidden="true" /></span>
                  <div><h3>Available balance</h3><span>Customer wallet</span></div>
                  <Link to="/customer/wallet" aria-label="Manage wallet" className="customer-dashboard-heading-link"><ArrowRight aria-hidden="true" /></Link>
                </header>
                <p className="customer-dashboard-wallet-amount">{formatCurrency(walletBalance)}</p>
                <div className="customer-dashboard-wallet-status">
                  <span><Wallet2 aria-hidden="true" /> Wallet status</span>
                  <b className={walletBalance > 0 ? 'is-active' : ''}>{walletBalance > 0 ? 'Active' : 'Empty'}</b>
                </div>
              </article>

              <article className="customer-dashboard-card customer-dashboard-quick-card">
                <header className="customer-dashboard-card-heading">
                  <span className="customer-dashboard-icon blue"><Sparkles aria-hidden="true" /></span>
                  <h3>Quick access</h3>
                </header>
                <div className="customer-dashboard-quick-grid">
                  {[
                    { label: 'Wishlist', value: `${wishlistCount} items`, icon: Heart, route: '/customer/wishlist', tone: 'orange' },
                    { label: 'Messages', value: `${unreadMessageCount} unread`, icon: MessageCircleMore, route: '/customer/messages', tone: 'blue' },
                    { label: 'Notifications', value: `${unreadCount} unread`, icon: BellRing, route: '/customer/notifications', tone: 'orange' },
                    { label: 'Invoices', value: `${pendingInvoicesCount} pending`, icon: ReceiptText, route: '/customer/invoices', tone: 'blue' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link key={item.label} to={item.route} className="customer-dashboard-quick-link">
                        <span className={`customer-dashboard-icon small ${item.tone}`}><Icon aria-hidden="true" /></span>
                        <span><strong>{item.label}</strong><small>{item.value}</small></span>
                      </Link>
                    );
                  })}
                </div>
              </article>
            </aside>
          </div>
        </section>

        <section className="customer-dashboard-section customer-dashboard-overview-section">
          <p className="customer-dashboard-overview-intro">A snapshot of your bids, rewards and account activity.</p>
          <div className="customer-dashboard-stat-grid">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <Link key={stat.label} to={stat.route} className="customer-dashboard-stat">
                  <span className={`customer-dashboard-icon ${stat.tone}`}><Icon aria-hidden="true" /></span>
                  <span><small>{stat.label}</small><strong>{stat.value}</strong></span>
                </Link>
              );
            })}
          </div>

          <Link to="/customer/rewards#loyalty" className="customer-dashboard-loyalty">
            <span className="customer-dashboard-icon orange"><Award aria-hidden="true" /></span>
            <span><small>Loyalty points</small><strong>{loyaltyPointsLabel}</strong></span>
            <span className="customer-dashboard-loyalty-link">View rewards <ArrowRight aria-hidden="true" /></span>
          </Link>

          <div className="customer-dashboard-overview-grid">
            <article className="customer-dashboard-card customer-dashboard-profile-card">
              <header className="customer-dashboard-card-heading">
                <div><p className="customer-dashboard-accent-label">PROFILE COMPLETION</p><h3>{profileCompletionPercentage}% complete</h3></div>
                <span className="customer-dashboard-profile-mark"><CheckCircle2 aria-hidden="true" /></span>
              </header>
              <div className="customer-dashboard-progress" role="progressbar" aria-label="Profile completion" aria-valuenow={profileCompletionPercentage} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${profileCompletionPercentage}%` }} />
              </div>
              <p className="customer-dashboard-profile-description">Complete your profile to get verified badges, faster checkout, and personalized recommendations.</p>
              <Link to="/customer/profile" className="customer-dashboard-primary-link">Complete profile <ArrowRight aria-hidden="true" /></Link>
            </article>

            <article className="customer-dashboard-card customer-dashboard-transactions-card">
              <header className="customer-dashboard-card-heading">
                <div><p className="customer-dashboard-accent-label">RECENT TRANSACTIONS</p></div>
                <Link to="/customer/transactions" className="customer-dashboard-text-link">All <ArrowRight aria-hidden="true" /></Link>
              </header>
              {recentTransactions.length > 0 ? (
                <div className="customer-dashboard-transaction-list">
                  {recentTransactions.slice(0, 4).map((transaction, index) => (
                    <div key={String(transaction.id ?? index)} className="customer-dashboard-transaction-item">
                      <span className="customer-dashboard-icon small blue"><ReceiptText aria-hidden="true" /></span>
                      <span><strong>{transaction.type || 'Transaction'}</strong><small>{transaction.status || 'Pending'}{transaction.createdAt ? ` · ${formatTimestamp(transaction.createdAt)}` : ''}</small></span>
                      <b>{formatCurrency(transaction.amount)}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <DashboardEmptyState icon={ReceiptText} title="No recent transactions" description="Your transactions will appear here." />
              )}
            </article>
          </div>
        </section>
      </div>
    </SectionShell>
  );
}
