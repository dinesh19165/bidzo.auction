import { Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Layout } from './components/Layout';
import { AuthProvider, getPortalHome, isAdminUser, isFranchiseAdminUser, useAuth, type UserType } from './context/AuthContext';
import { UserProvider, CartProvider, WalletProvider, NotificationProvider, ThemeProvider, LocaleProvider, WishlistProvider } from './context';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { FAQPage } from './pages/FAQPage';
import { BlogPage } from './pages/BlogPage';
import { PolicyPage } from './pages/PolicyPage';
import { HelpCenterPage } from './pages/HelpCenterPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SellerProfilePage } from './pages/SellerProfilePage';
import { WishlistPage } from './pages/WishlistPage';
import { AuctionsPage } from './pages/AuctionsPage';
import { AuctionDetailPage } from './pages/AuctionDetailPage';
import { LoginPage, RegisterPage, CustomerRegisterPage, VendorRegisterPage, OTPPage, ForgotPasswordPage, ResetPasswordPage, KYCPage, RegistrationFeePage } from './pages/AuthPages';
import OnboardingWizard from './pages/OnboardingWizard';
import { CustomerWelcome, VendorWelcome } from './pages/WelcomePages';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { CustomerRewardsPage } from './pages/CustomerRewardsPage';
import { CustomerWalletPage } from './pages/CustomerWalletPage';
import { AdminRewardsSettingsPage } from './pages/AdminRewardsSettingsPage';
import { VendorDashboardPage } from './pages/VendorDashboardPage';
import { VendorLiveSellingPage } from './pages/VendorLiveSellingPage';
import { VendorLiveSellingFormPage, VendorLiveSellingSessionPage } from './pages/VendorLiveSellingSessionPage';
import { VendorLiveBroadcastPage } from './pages/VendorLiveBroadcastPage';
import { VendorLiveSellingBroadcastPage } from './pages/VendorLiveSellingBroadcastPage';
import { CustomerLiveShoppingPage, LiveSellingDiscoveryPage } from './pages/CustomerLiveShoppingPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { DeliveryPage } from './pages/DeliveryPage';
import { DeliverySharePage } from './pages/DeliverySharePage';
import { DELIVERY_SHARE_ROUTE_PATH } from './utils/deliveryShareLink';
import { WalletPage } from './pages/WalletPage';
import { ChatPage } from './pages/ChatPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { NotFoundPage, MaintenancePage, ComingSoonPage, NewsletterPage, PressPage } from './pages/extra/ExtraPages';
import { CategoriesPage, SubCategoriesPage, SearchResultsPage, RecommendedPage } from './pages/extra/MarketplaceExtras';
import { LiveAuctionsPage, UpcomingAuctionsPage, EndedAuctionsPage, WinnerScreenPage } from './pages/extra/AuctionExtras';
import {
  CustomerSearchPage,
  CustomerFilterPage,
  CustomerCategoryPage,
  CustomerProductPage,
  CustomerSellerPage,
  CustomerWishlistPage,
  CustomerWatchAuctionPage,
  CustomerPlaceBidPage,
  CustomerBidConfirmationPage,
  CustomerWalletPaymentPage,
  CustomerAuctionLivePage,
  CustomerWinnerPage,
  CustomerCheckoutPage,
  CustomerAddressPage,
  CustomerShippingPage,
  CustomerPaymentPage,
  CustomerOrderSuccessPage,
  CustomerInvoicePage,
  CustomerTrackOrderPage,
  CustomerDeliveredPage,
  CustomerReviewPage,
  VendorCreateProductWizardPage,
  VendorEditProductWizardPage,
  VendorCreateAuctionWizardPage,
} from './pages/extra/FlowPages';
import { SupportTicketsPage, InvoicesPage, DownloadsPage } from './pages/extra/DashboardExtras';
import { CommissionSettingsPage, RefundsPage, RolesPage } from './pages/extra/AdminExtras';
import { AddMoneyPage, WithdrawPage } from './pages/extra/WalletExtras';
import { AdminChatPage, SupportChatPage } from './pages/extra/ChatExtras';
import { OrganizationHierarchyPage, FranchiseManagementPage, LocationManagementPage, RolePermissionPage, FranchiseDashboardPage as LegacyFranchiseDashboardPage } from './pages/extra/OrganizationExtras';
import { SuperAdminDashboardPage, FranchiseDashboardAdminPage, RolePermissionMatrixPage, ApprovalCenterPage, SystemSettingsPage, CMSPage, ReportsPage, AdminLoginPage, FranchiseManagementAdminPage, VendorManagementAdminPage, OrdersManagementAdminPage, DeliveryManagementAdminPage, WalletManagementAdminPage, AuctionManagementAdminPage, ContentManagementAdminPage, CMSBannersPage, CMSCategoriesPage, CMSFaqPage, CMSBlogPage, CMSTestimonialsPage, CMSNewsletterPage, CMSPagesPage, SettingsGeneralPage, SettingsAuctionRulesPage, SettingsRegistrationFeePage, SettingsCommissionRulesPage, SettingsPlatformChargesPage, SettingsShippingRulesPage, SettingsTaxPage, SettingsEmailPage, SettingsSmsPage, SettingsNotificationTemplatesPage, SettingsSecurityPage, SettingsLocalizationPage, ApprovalVendorsPage, ApprovalFranchisesPage, ApprovalProductsPage, ApprovalAuctionsPage, ApprovalKycPage, PermissionsRolesPage, PermissionsRoleCreatePage, PermissionsRoleDetailPage, PermissionsMatrixPage, ReportsSalesPage, ReportsRevenuePage, ReportsAuctionsPage, ReportsVendorsPage, ReportsCustomersPage, ReportsOrdersPage, ReportsDeliveryPage, ReportsWalletPage, ReportsCommissionPage, ReportsFranchisePage, FranchiseDetailPage as AdminFranchiseDetailPage, FranchiseCreatePage as AdminFranchiseCreatePage, FranchiseEditPage as AdminFranchiseEditPage, FranchiseVendorsPage as AdminFranchiseVendorsPage, FranchiseOrdersPage as AdminFranchiseOrdersPage, FranchisePerformancePage as AdminFranchisePerformancePage, VendorDetailPage as AdminVendorDetailPage, VendorEditPage as AdminVendorEditPage, VendorProductsPage as AdminVendorProductsPage, VendorAuctionsPage as AdminVendorAuctionsPage, VendorOrdersPage as AdminVendorOrdersPage, VendorWalletPage as AdminVendorWalletPage, VendorKycPage as AdminVendorKycPage, VendorPerformancePage as AdminVendorPerformancePage, AdminOrderDetailPage, DeliveryPartnersPage, DeliveryPartnerDetailPage, DeliveryAssignmentsPage, DeliveryPerformancePage, WalletTransactionsPage, WalletWithdrawalsPage, WalletRefundsPage, WalletSettlementsPage, WalletCommissionsPage, WalletTransactionDetailPage, AuctionLivePage, AuctionUpcomingPage, AuctionCompletedPage, AuctionPendingPage, AuctionDetailAdminPage, AuctionBidHistoryPage, ContentCategoriesPage, ContentBannersPage, ContentAnnouncementsPage, ContentNotificationsPage, ContentFaqPage, ContentHelpPage } from './pages/extra/EnterpriseAdminPages';
import { CustomerProfilePage, CustomerOrdersPage, CustomerAuctionsPage, CustomerBidsPage, CustomerWonAuctionsPage, CustomerRecentlyViewedPage, CustomerWatchlistPage, CustomerSavedSearchesPage, CustomerTransactionsPage, CustomerAddressesPage, CustomerMessagesPage, CustomerReviewsPage, CustomerSupportPage, CustomerInvoicesPage, CustomerSettingsPage, CustomerOrderDetailPage, CustomerAuctionDetailPage, VendorBusinessInfoPage, VendorGstPage, VendorBankPage, VendorIdentityPage, VendorStoreVerificationPage, VendorStoreProfilePage, VendorStoreSettingsPage, VendorSubscriptionPage, VendorWalletPage, VendorWithdrawPage, VendorSalesAnalyticsPage, VendorOrdersPage, VendorCustomersPage, VendorInventoryPage, VendorProductsPage, VendorProductVariantsPage, VendorCreateProductPage, VendorEditProductPage, VendorDeleteProductPage, VendorCreateAuctionPage, VendorEditAuctionPage, VendorAuctionAnalyticsPage, VendorAuctionAnalyticsDetailPage, VendorMessagesPage, VendorNotificationsPage, VendorReviewsPage, VendorSupportTicketsPage, VendorReportsPage } from './pages/extra/CustomerVendorExtras';
import { BuyNowConfirmPage, BuyNowPaymentPage, BuyNowOrderSuccessPage, BuyNowInvoicePage } from './pages/extra/BuyNowFlowPages';
import { AdminDashboardApiPage, AdminReportApiPage, AdminResourceDetailPage, AdminResourcePage } from './pages/admin/AdminApiPages';
import { AdminContactMessagesPage } from './pages/admin/AdminContactMessagesPage';
import { CustomerCartPage } from './pages/CustomerCartPage';
import { PromotionalBannersAdminPage } from './pages/PromotionalBannersAdminPage';
import { OffersAdminPage } from './pages/OffersAdminPage';
import { CustomerOffersPage } from './pages/CustomerOffersPage';
import { VendorOffersPage } from './pages/VendorOffersPage';
import { AdminAdvertisementDetailPage, AdminAdvertisementPage, FranchiseAdvertisementDetailPage, FranchiseAdvertisementPage, VendorAdvertisementCreatePage, VendorAdvertisementDetailPage, VendorAdvertisementPage } from './pages/AdvertisementPages';
import { getStoredAuthToken, handleUnauthorized, isJwtExpired } from './api/apiClient';
import { getVendorVerificationStatus } from './api/vendorVerificationApi';
import { FranchiseAdminCreatePage } from './pages/extra/EnterpriseAdminPages';
import { FranchiseAnalyticsPage, FranchiseCustomersPage, FranchiseDashboardPage, FranchiseEntityDetailPage, FranchiseOrdersPage, FranchiseProductsPage, FranchiseUnavailablePage, FranchiseVendorsPage } from './pages/FranchiseAdminPages';

function AppRouteGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { user, authReady } = useAuth();
  const pathname = location.pathname;
  const isCustomerRoute = pathname === '/dashboards/customer' || pathname.startsWith('/customer');
  const isVendorRoute = pathname === '/dashboards/vendor' || pathname.startsWith('/vendor');
  const isVendorDashboardRoute = pathname === '/dashboards/vendor' || pathname === '/vendor/dashboard';
  const isAdminRoute = pathname === '/dashboards/admin' || pathname.startsWith('/admin');
  const isFranchiseCreateRoute = pathname === '/admin/franchise/create';
  const isFranchiseAdminCreateRoute = pathname === '/admin/franchise/admins/create';
  const isFranchiseEditRoute = pathname.startsWith('/admin/franchise/') && pathname.endsWith('/edit');
  const isFranchiseRoute = pathname === '/franchise' || pathname.startsWith('/franchise/');
  const isAdminLoginRoute = pathname === '/admin/login';
  const isKycRoute = pathname === '/kyc';

  const storedToken = user ? getStoredAuthToken() : null;
  const expiredSession = Boolean(storedToken && isJwtExpired(storedToken));
  const [vendorKycCheck, setVendorKycCheck] = useState<'idle' | 'checking' | 'complete' | 'incomplete' | 'error'>('idle');

  useEffect(() => {
    if (!isVendorDashboardRoute || user?.type !== 'vendor') {
      setVendorKycCheck('idle');
      return;
    }

    let active = true;
    setVendorKycCheck('checking');
    getVendorVerificationStatus()
      .then((verification) => {
        if (!active) return;
        const status = String(verification.identityVerification?.status ?? '').toUpperCase();
        setVendorKycCheck(['COMPLETE', 'COMPLETED', 'VERIFIED', 'APPROVED'].includes(status) ? 'complete' : 'incomplete');
      })
      .catch(() => {
        if (active) setVendorKycCheck('error');
      });

    return () => {
      active = false;
    };
  }, [isVendorDashboardRoute, user?.token, user?.type]);

  useEffect(() => {
    if (!expiredSession) return;
    handleUnauthorized();
  }, [expiredSession]);

  if (!authReady) {
    return null;
  }

  if (expiredSession) return null;

  if (isAdminLoginRoute && user) {
    return <Navigate to={getPortalHome(user)} replace />;
  }

  if (isFranchiseRoute) {
    if (!user) return <Navigate to="/admin/login" replace />;
    if (!isFranchiseAdminUser(user)) return <Navigate to={getPortalHome(user)} replace />;
  }

  if (isAdminRoute && !isAdminLoginRoute) {
    if (!user) {
      return <Navigate to="/admin/login" replace />;
    }
    if (!isAdminUser(user)) {
      return <Navigate to={getPortalHome(user)} replace />;
    }
    if ((isFranchiseCreateRoute || isFranchiseAdminCreateRoute || isFranchiseEditRoute) && user.role !== 'SUPER_ADMIN') {
      return <Navigate to={getPortalHome(user)} replace />;
    }
    if (isFranchiseAdminUser(user)) return <Navigate to="/franchise/dashboard" replace />;
  }
  const isAuthEntryRoute = ['/login', '/register', '/register/customer', '/register/vendor', '/onboarding'].includes(pathname);

  if (isAuthEntryRoute && user) {
    return <Navigate to={getPortalHome(user)} replace />;
  }

  if (isCustomerRoute) {
    if (!user) {
      return <Navigate to="/login" replace state={{ role: 'customer', returnTo: `${location.pathname}${location.search}` }} />;
    }

    if (user.type !== 'customer') {
      return <Navigate to={getPortalHome(user)} replace />;
    }
  }

  if (isVendorRoute) {
    if (!user) {
      return <Navigate to="/login" replace />;
    }

    if (user.type !== 'vendor') {
      return <Navigate to={getPortalHome(user)} replace />;
    }

    if (isVendorDashboardRoute && vendorKycCheck === 'checking') {
      return <div className="flex min-h-screen items-center justify-center bg-[var(--app-bg)] px-4 text-center text-[var(--text-secondary)]">Checking vendor verification status...</div>;
    }

    if (isVendorDashboardRoute && vendorKycCheck === 'incomplete') {
      return <Navigate to="/kyc" replace state={{ from: location.pathname }} />;
    }

    if (isVendorDashboardRoute && vendorKycCheck === 'error') {
      return <div className="flex min-h-screen items-center justify-center bg-[var(--app-bg)] px-4 text-center text-[var(--text-secondary)]">Unable to verify vendor KYC status. Please try again.</div>;
    }
  }

  if (isKycRoute) {
    if (!user) return <Navigate to="/login" replace state={{ role: 'vendor' }} />;
    if (user.type !== 'vendor') return <Navigate to={getPortalHome(user)} replace />;
  }

  return <>{children}</>;
}

function RouteScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const initialRender = useRef(true);

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'auto';

    if (initialRender.current || navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      initialRender.current = false;
    }

    return () => {
      window.history.scrollRestoration = previousRestoration;
    };
  }, [location.pathname, location.search, location.hash, navigationType]);

  return null;
}

function App() {
  return (
    <AuthProvider>
    <UserProvider>
      <CartProvider>
        <WalletProvider>
          <NotificationProvider>
            <WishlistProvider>
              <LocaleProvider>
                <ThemeProvider>
                <RouteScrollManager />
                <Layout>
                <AnimatePresence mode="wait">
                  <AppRouteGuard>
                  <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path={DELIVERY_SHARE_ROUTE_PATH} element={<DeliverySharePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/faq" element={<FAQPage />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/privacy" element={<PolicyPage title="PRIVACY POLICY" subtitle="Your Privacy Matters" intro="Your privacy is very important to us. We do not publish, sell, or rent your personal information to third parties for marketing purposes without your explicit consent. This Privacy Policy applies to services available under BIDZO.AUCTION and its subdomains." sections={[
              { title: 'Privacy Commitment', body: [
                'Bidzo.auction is committed to protecting your privacy and earning your trust.',
                'By accepting the Privacy Policy and User Agreement during registration, you consent to the use and disclosure of your personal information as described here.',
                'This Privacy Policy is incorporated into and subject to the User Agreement and becomes effective upon acceptance during registration.'
              ]},
              { title: 'Bidzo Privacy Guarantee', body: 'Bidzo.auction does not sell or rent personal information to third parties for marketing purposes without explicit consent. From time to time, Bidzo may publish general statistical information about visitors or purchases, but it will not disclose personal information for third-party marketing without consent.' },
              { title: 'Personal Information Collected', body: [
                'When you use Bidzo, we may collect your full name, mobile number, email address, residential address, date of birth, profile photograph, and government-issued identification details such as Aadhaar.',
                'To fully use the site, you may be asked to provide your name, date of birth, contact number, email address, user ID, password, residence or business information, billing and shipping information, bank account details, and other requested registration information.',
                'Required fields are identified in relevant forms. Browsing is generally available without registration, but registered account services require personal information.'
              ]},
              { title: 'Device and Browsing Information', body: 'Bidzo may collect browser type, IP address, referring URL, next-visited URL, and aggregated usage, demographic, interest, and behavior information. Cookies or similar technologies may be placed by Bidzo or third parties on applicable pages.' },
              { title: 'Account Information', body: 'Bidzo may collect usernames, account credentials, login history, registration details, account activity, account status, authentication records, and verification records to secure accounts and manage services.' },
              { title: 'Auction and Bidding Information', body: [
                'For auction participation, Bidzo may collect auction IDs, product details, bid amounts, bid dates and times, bidding history, winning and unsuccessful bid records, participation fees or deposits, eligibility status, transaction history, and order history.',
                'This information is used to operate auctions, maintain accurate records, verify participation, prevent fraud, resolve disputes, and complete successful transactions.'
              ]},
              { title: 'Payment Information', body: [
                'Bidzo may collect payment transaction IDs, payment status and amount, payment method, payment gateway references, refunds, and settlement information.',
                'Payments may be processed through third-party payment gateways.',
                'Bidzo does not intend to store complete debit or credit card numbers, CVV codes, or internet banking passwords on its own servers.'
              ]},
              { title: 'How Bidzo Uses Information', body: [
                'Create and manage accounts, verify identities and contact details, and enable auction participation.',
                'Process participation fees, deposits, payments, and refunds.',
                'Facilitate real-time bidding, record and verify transactions, and identify winning bidders.',
                'Communicate auction results, order updates, payment confirmations, and notifications.',
                'Coordinate buyers, sellers, delivery, and successful transactions.',
                'Prevent fraudulent bidding, fake accounts, duplicate transactions, and unauthorized activities.',
                'Resolve complaints and disputes, improve application performance and user experience, comply with legal obligations, and communicate important service or policy changes.'
              ]},
              { title: 'Live Auction and Bidding Privacy', body: [
                'Bid amounts and timestamps may be recorded for transparency, verification, and dispute resolution.',
                'Auction participation records may be stored and certain bidding information may be displayed to other auction participants.',
                'Registered mobile numbers, email addresses, private account details, account credentials, and complete payment details will not be intentionally disclosed through public auction interfaces.',
                'Auction administrators may access relevant bidding records for monitoring and investigations.'
              ]},
              { title: 'Minimum Participation Fees and Deposits', body: 'Certain auctions may require a minimum participation fee of 10% of the starting bidding amount, a registration fee, or a refundable or non-refundable deposit. Applicable amounts and payment conditions are communicated before payment. Transaction information may be used to confirm eligibility, verify payments, prevent duplicate or unauthorized transactions, maintain refund records, process eligible refunds, and resolve disputes. Refund, deduction, forfeiture, and settlement terms are governed by the auction terms disclosed to users.' },
              { title: 'Sharing with Third Parties', body: [
                'Payment gateway providers may receive information needed to process payments, verify transactions, manage refunds, and complete settlements.',
                'Sellers and vendors may receive only reasonably necessary information to complete successful auctions, deliver products, fulfill orders, and communicate with customers.',
                'Delivery and logistics partners may receive information needed for pickup, shipment, and delivery.',
                'Technology and cloud providers may receive information needed for hosting, databases, infrastructure, security, analytics, and communications.',
                'Legal or government authorities may receive information when required by law, court order, regulation, or lawful government request.',
                'Fraud prevention and security partners may receive relevant information to investigate suspicious bidding, payment manipulation, or unauthorized account access.'
              ]},
              { title: 'Data Security', body: 'Bidzo uses reasonable technical and organizational measures to protect personal information, which may include encryption, access controls, authentication, secure servers, monitoring, and regular security reviews. No online platform or electronic transmission can guarantee absolute security. Users are responsible for protecting passwords and login credentials.' },
              { title: 'Data Retention', body: 'Bidzo retains personal information only as necessary for the purposes described in this policy or to comply with applicable legal requirements. Records may include accounts, auction participation, bidding history, transactions, payment confirmations, refunds, settlements, complaints, disputes, security investigations, and fraud records. Some information may be retained after account deletion for legal, financial, tax, regulatory, or dispute-resolution purposes. Information no longer required will be securely deleted or anonymized, subject to retention obligations.' },
              { title: 'Cookies and Tracking Technologies', body: 'Bidzo may use cookies, analytics tools, and similar technologies to improve functionality, remember preferences, analyze usage, monitor performance, improve security, and identify technical issues. Users can manage cookies through browser settings where available. Disabling some cookies may affect website or application functionality.' },
              { title: 'User Rights and Privacy Choices', body: [
                'Subject to applicable law, users may request information about their personal data, correction or completion of inaccurate information, or deletion of personal data.',
                'Users may withdraw consent where processing is consent-based, raise grievances, or nominate another individual to exercise applicable rights in the event of death or incapacity.',
                'Requests may be made through the contact details in this policy. Withdrawal of consent may affect account or auction features.'
              ]},
              { title: 'Children’s Privacy', body: 'Bidzo is intended for individuals legally eligible to participate in auctions. Users under 18 must not independently register, make payments, or participate unless a legally compliant arrangement allows participation through a parent or lawful guardian. Bidzo will take appropriate action if it becomes aware that a child’s information was collected without required authorization.' },
              { title: 'Location Information', body: 'Bidzo may request device location for location-based auction listings, seller discovery, pickup arrangements, or delivery. Location access depends on device permissions and may be disabled through device settings. Some location-based features may not work without permission.' },
              { title: 'Third-Party Websites and Services', body: 'The platform may contain links or integrations with third-party websites, payment gateways, logistics providers, and external platforms. Bidzo is not responsible for their privacy practices, security policies, or content. Users should review third-party privacy policies before sharing information.' },
              { title: 'Marketing and Notifications', body: [
                'Bidzo may send account verification, OTP and login, auction start and end, bid status, winning bid, payment, refund, policy, and security notifications.',
                'Promotional communications may be sent where permitted by law and user preferences.',
                'Users may opt out of promotional communications through available controls. Essential transactional and security notifications may continue.'
              ]},
              { title: 'Account Deletion', body: 'Users may request account deletion through the application or by contacting customer support. Valid requests will be processed according to applicable law and retention obligations. Certain auction, payment, tax, security, transaction, and dispute records may be retained. Account deletion does not automatically cancel existing auction obligations, outstanding payments, or completed transactions.' },
              { title: 'Changes to This Privacy Policy', body: 'Bidzo may update this Privacy Policy to reflect new features, auction functionality, legal or regulatory changes, payment processing changes, security improvements, or operational requirements. Updated policies will be published on the website or mobile application with a revised effective date.' },
              { title: 'Grievance Redressal and Contact Information', body: [
                'Platform Name: Bidzo',
                'Legal Entity: Rabbit Soft Solutions Pvt Ltd',
                'Registered Office: Hyderabad',
                'Email: hello@bidzo.com',
                'Privacy / Grievance Contact: 6309032186',
                'Website: https://bidzo.auction',
                'Privacy-related complaints will be acknowledged and addressed within timelines prescribed by applicable law.'
              ]},
              { title: 'Governing Law and Jurisdiction', body: 'This Privacy Policy is governed by applicable laws of India, including the Digital Personal Data Protection Act, 2023, applicable rules, and other relevant laws and regulations. Privacy disputes shall be subject to the competent courts in Hyderabad City and Telangana State, India, subject to applicable law.' },
              { title: 'Your Acceptance', body: 'By registering, accessing, or using the Bidzo website or mobile application, you acknowledge that you have read and understood this Privacy Policy. Where legally required, Bidzo will obtain consent through an appropriate mechanism.' },
            ]} />} />
            <Route path="/terms" element={<PolicyPage title="TERMS & CONDITIONS" subtitle="Bidzo Auction Terms" intro="These terms govern registration, bidding, EMD deposits, auction approval, sale orders, lifting of goods, communications, and participation on Bidzo.auction." sections={[
              { title: 'Registration and EMD', body: [
                'Bidders must complete the registration form and submit it, together with the Earnest Money Deposit (EMD) by bank DD, NEFT, or RTGS and self-attested copies of the required documents, to the auctioneer or seller by the stated deadline.',
                'Bidders must register on Bidzo.auction before the last date for submission of the tender form.',
                'To qualify for an auction, bidders must submit the completed auction form, required documents, and EMD.',
                'After document and EMD verification and approval, Bidzo or the authorized seller will activate the bidder account for bidding.'
              ]},
              { title: 'Inspection and Bidder Acceptance', body: 'Participation and bidding are conclusive evidence that the bidder has inspected the auction property and related documents and is satisfied with its quantity, quality, condition, taxes, duties, and other relevant factors. The principle of caveat emptor applies. The bidder confirms that they have carefully reviewed and understood all applicable auction terms and amendments.' },
              { title: 'Auction Property and Complaints', body: 'Seller or any entity associated with the salvage-disposal process will not entertain complaints or objections after the auction event is completed.' },
              { title: 'EMD Approval and Retention', body: [
                'Approved EMD amounts may be retained and adjusted or transferred directly to the seller at the time of final lifting.',
                'The EMD of the second-highest and third-highest bidders will remain with Bidzo or the authorized party for 20 working days.',
                'Second-highest bidders must honor the deal at their bid amount. If they refuse, their EMD will be forfeited and the third-highest bidder may be asked to honor the deal.',
                'If the third-highest bidder refuses, their EMD will also be forfeited.',
                'The EMD of other bidders will be returned within 7 working days after completion of the bidding event. EMD will not attract interest.'
              ]},
              { title: 'Validity of Bids', body: 'The bids of H1, H2, and H3 bidders will remain valid for 20 days.' },
              { title: 'EMD for Successful Bidders', body: 'The EMD must equal 10% of the total salvage value bid by the successful bidder. The EMD paid during registration is a security deposit enabling participation in the auction. The successful bidder must deposit the remaining balance of the 10% EMD, calculated as 10% of the bid amount less the amount already deposited, within 2 working days after the auction. Failure may result in cancellation of the bid and forfeiture of the security deposit.' },
              { title: 'No Warranty or Guarantee', body: 'The seller does not give any warranty or guarantee regarding the quality, quantity, measurement, condition, chemical composition, end use, or fitness of individual items or lots for a particular purpose. Sale is on an “AS IS WHERE IS,” “WHATEVER IT IS,” and “NO COMPLAINT” basis.' },
              { title: 'Acceptance of Bids', body: 'The highest bidder or offeror does not obtain an automatic right to acceptance. In consultation with the insurer where applicable, the seller reserves the right to accept, reject, or cancel any bid and withdraw any portion of the auction property at any stage, including after acceptance, issuance of a delivery order or release order, or deposit of the full value, without assigning a reason. If auction property is withdrawn or cancelled after payment, the seller will refund the value paid. The seller will not be responsible for damages or losses arising from such withdrawal.' },
              { title: 'Payments and Lifting', body: [
                'Lifting must be conducted according to instructions given by the seller. More damaged material may be lifted first.',
                'The purchaser must make advance payment, including applicable GST and TCS, before the due date.',
                'Failure to pay or remove the goods by the due date may result in automatic termination of the contract and forfeiture of the EMD.',
                'Purchasers must follow all safety rules applicable to the seller’s site.'
              ]},
              { title: 'Removal and Delay Charges', body: 'Bidders must complete all work and remove the products within 15 days from issuance of the sale order. Delays may attract charges of ₹2,000 per day until the entire products are removed, unless otherwise agreed by the seller in consultation with Bidzo customer support.' },
              { title: 'Failure to Fulfil or Lift', body: 'If a successful bidder fails to fulfil contractual obligations, the seller may debar that bidder from participating in future auctions conducted on behalf of the seller. If the highest bidder fails to lift or withdraws from lifting the product, the remaining products or complete lot may, at the seller’s discretion, be disposed of at the bidder’s risk and responsibility. The seller will not be responsible for material remaining at the site after issuance of the sale order.' },
              { title: 'Bid Withdrawal and Misdescription', body: 'The bidder has no right to withdraw, modify, or question the sale after submitting a bid due to any misdescription, error, defect, or other reason.' },
              { title: 'Authorized Representatives', body: 'A purchaser wishing to use an authorized representative must issue a signed letter of authority signed by the person who signed the tender. The seller may refuse to accept or recognize the authorization and may deliver goods only to the purchaser. Delivery to an authorized representative will be at the purchaser’s responsibility, and no claim shall lie against the seller for loss or damage, including delivery to the wrong person. Delivery documents, including gate passes and delivery challans, will ordinarily be in the purchaser’s name.' },
              { title: 'Damage to Goods and Equipment', body: 'Any damage to products, machinery, electrical equipment, fittings, or assets belonging to the seller must be handled according to applicable auction terms. Where the seller determines that the product was damaged, the seller may compensate or charge the purchaser as specified in the approved transaction process.' },
              { title: 'Notices and Communications', body: 'Any notice or communication posted, emailed, sent by WhatsApp, or otherwise delivered to the address or contact details provided in the tender form will be deemed received and accepted by the bidder.' },
              { title: 'Bidding Instructions', body: [
                'Participants must register on Bidzo.auction before the last date for submission of the tender form.',
                'All participants must submit the completed auction form, required documents, and EMD to qualify.',
                'After verification and approval, the bidder account will be activated.',
                'Unregistered bidders must register on Bidzo.auction.',
                'If a successful bid is placed during the final five minutes, the auction end time will automatically extend by five minutes.'
              ]},
              { title: 'Result Declaration and Sale Order', body: 'After result declaration, the successful bidder receives a sale order if the seller approves it in consultation with Rabbit Soft Solutions Pvt Ltd.' },
              { title: 'Balance Payment and Collection', body: [
                'Within 5 working days after receiving the sale order, the successful bidder must submit the balance amount other than the EMD.',
                'The successful bidder must lift the complete salvage within 15 working days after depositing the full payment.'
              ]},
              { title: 'Government Guidelines', body: 'Auctions must be conducted according to applicable government guidelines.' },
              { title: 'Changes to Terms', body: 'Bidzo may update these terms when necessary to reflect changes to applicable laws, platform operations, auction procedures, or policies.' },
            ]} />} />
            <Route path="/refund" element={<PolicyPage title="REFUND POLICY" subtitle="Refund, Return & Cancellation Policy" intro="This policy explains the conditions applicable to auction participation fees, winning-bidder deposits and payments, product cancellations, returns, refunds, seller settlements, and disputes on Bidzo." sections={[
              { title: 'Payment Structure', body: [
                'Bidzo operates a paid auction participation model and a centralized payment collection model.',
                'Users may be required to pay 10% of the bidding price or the specified participation fee before auction access is activated.',
                'The participation fee enables eligibility for an individual auction but does not guarantee winning.',
                'The participation fee is separate from the product purchase price and is not automatically adjusted against the winning purchase amount.',
                'Platform, transaction, convenience, delivery, and other disclosed charges are shown before payment.'
              ]},
              { title: 'Winning Bidder Deposit', body: [
                'Depending on the auction conditions, Bidzo may collect a separate winning-bidder deposit.',
                'The deposit is adjusted against the final winning purchase price. For example, on a ₹50,000 winning price, a ₹5,000 deposit leaves ₹45,000 payable.',
                'The remaining balance must be paid within 2 working days or the deadline communicated by Bidzo.',
                'The deposit is an advance payment towards the purchase and not an additional participation fee.'
              ]},
              { title: 'Final Winning Purchase Payment', body: 'The winning bidder must complete the remaining purchase payment within the specified deadline. Bidzo verifies the transaction and coordinates the order, seller fulfilment, and delivery.' },
              { title: 'Auction Participation Fee', body: [
                'Once auction participation access is provided, the participation fee is generally non-refundable.',
                'Not winning, changing plans, leaving a live auction, not placing bids, personal inability to attend, or voluntarily withdrawing does not ordinarily qualify for a participation-fee refund.',
                'Bidzo may refund or review the fee if the auction is cancelled before participation access is provided, a verified technical failure prevents participation, a charge is incorrect, a duplicate fee is collected, Bidzo cannot provide paid access, or a refund is required by applicable consumer law.'
              ]},
              { title: 'Auction Cancellation or Postponement', body: [
                'Bidzo may cancel, postpone, suspend, or reschedule an auction due to technical failure, server or application issues, payment failure, seller withdrawal, incorrect auction information, fraud or bidding manipulation, legal restrictions, or operational and security reasons.',
                'If an auction is cancelled before participation access is provided, Bidzo will review the fee and initiate an appropriate refund where applicable.',
                'If access was already provided, the fee will be reviewed considering whether the auction occurred, whether the bidder received the paid service, whether substantial platform failure occurred, and whether cancellation was caused by Bidzo or the seller.',
                'If an auction is postponed, Bidzo may notify registered bidders, provide a revised date and time, preserve registrations, and offer an appropriate refund where the revised arrangement materially affects the paid service or required by law.'
              ]},
              { title: 'Winning Bidder Payment', body: [
                'Bidzo declares the eligible winning bidder, sends a payment notification, adjusts applicable deposits, communicates the remaining balance, and verifies the transaction before fulfilment.',
                'Failure to pay the remaining balance may result in payment default, loss of purchase rights, forfeiture or retention of a deposit only where expressly disclosed and legally permissible, offer of the product to another bidder, relisting, or restriction of future auction access.'
              ]},
              { title: 'Winning Bidder Cancellation', body: 'Once the auction is completed and a winning bidder is declared, the bidder cannot withdraw merely because of a change of mind. Cancellation requests are reviewed according to auction conditions and applicable consumer rights.' },
              { title: 'Refund Policy for Non-Winning Bidders', body: [
                'Unsuccessful bidders ordinarily do not receive a refund of the participation fee after deduction merely because they did not win.',
                'Winning purchase deposits are collected only from winning bidders where applicable and adjusted against the purchase price.',
                'Final purchase amounts are payable by winning bidders.',
                'Other refundable amounts and their conditions are disclosed in the relevant auction terms.'
              ]},
              { title: 'Product Return and Refund Eligibility', body: [
                'Bidzo may host new, used, refurbished, electronic, vehicle, furniture, agricultural, industrial, and other permitted goods.',
                'Return and refund eligibility varies by product category and auction listing.',
                'A buyer may complain if the delivered product is materially different from the auction listing, including incorrect model or specifications, materially different condition, missing major components, undisclosed damage, misrepresented features, or authenticity concerns.',
                'Supporting photographs, videos, invoices, inspection reports, serial numbers, or manufacturer documents may be requested.'
              ]},
              { title: 'Damaged or Incorrect Product', body: [
                'Damaged-product complaints must be notified promptly and within the applicable 2-day complaint period after delivery.',
                'Supporting documents may include the order ID, auction ID, photographs, unboxing video, packaging photographs, delivery confirmation, and damage description.',
                'After verification, Bidzo may coordinate a product return, replacement, full or partial refund, or another mutually agreed remedy.',
                'If the seller delivers a product different from the auction-winning product, Bidzo may investigate and arrange a return, replacement, or refund.'
              ]},
              { title: 'Used, Refurbished, and Authenticity Complaints', body: [
                'Used and refurbished products may have disclosed wear, cosmetic damage, or limitations that do not automatically qualify for a refund.',
                'Materially misleading descriptions or undisclosed defects may be reviewed for an appropriate remedy.',
                'Where originality or authenticity was expressly represented, Bidzo may investigate suspected counterfeit or misrepresented products under applicable law.'
              ]},
              { title: 'Change of Mind', body: 'A refund cannot automatically be demanded solely because the buyer no longer wants the product, finds a lower price, regrets the bid, misunderstands disclosed conditions, or changes preferences. This restriction does not override mandatory statutory consumer rights.' },
              { title: 'Seller Cancellation or Non-Fulfilment', body: [
                'Sellers must fulfil successful transactions according to the seller agreement.',
                'If a seller refuses or cancels a confirmed transaction without valid grounds, fails to deliver, provides incorrect product information, or provides a materially different product, Bidzo may investigate and restrict seller activity, hold settlements, facilitate a buyer refund, suspend or terminate the account, or recover amounts where legally and contractually permissible.',
                'Where a seller fails to fulfil a valid transaction, an eligible buyer refund may be processed through Bidzo payment and refund arrangements.'
              ]},
              { title: 'Failed and Duplicate Payments', body: [
                'If payment is deducted but auction registration fails, Bidzo verifies the status with the payment gateway. Reversal or refund of an unsuccessful or uncaptured payment is initiated after verification.',
                'If a participation fee is charged more than once for the same auction registration, the additional verified payment is eligible for refund.',
                'If a winning bidder accidentally pays the purchase amount multiple times, additional verified payments are refunded after verification.',
                'If a transaction remains pending, users should avoid repeated payments until status confirmation.',
                'Incorrect amounts caused by verified technical or processing errors are investigated and corrected or refunded after verification.'
              ]},
              { title: 'Refund Eligibility Summary', body: [
                'Participation fee after access is provided: generally non-refundable.',
                'Bidder does not win: refund treatment may allow an applicable amount after deduction, as disclosed.',
                'Voluntary withdrawal: ordinarily no participation-fee refund.',
                'Duplicate participation fee: extra verified payment eligible for refund.',
                'Auction cancelled before paid access: eligible for appropriate refund.',
                'Major platform failure preventing paid participation: reviewed for refund.',
                'Winning purchase deposit: adjusted against the winning purchase price.',
                'Remaining winning payment: subject to purchase refund conditions.',
                'Seller non-fulfilment or material product mismatch: eligible buyer remedy after verification.',
                'Damaged product or duplicate winning payment: reviewed or refunded after verification.'
              ]},
              { title: 'Refund Request Procedure', body: [
                'Submit a request through the Bidzo application, website, or official customer support email.',
                'Provide full name, registered mobile number and email address, auction ID, order ID, transaction ID, payment date, amount paid, refund reason, and supporting documents.',
                'Bidzo verifies the transaction and reviews auction, payment, seller, and delivery records.',
                'Bidzo may contact the seller, payment gateway, logistics provider, or other relevant service provider.',
                'Bidzo communicates whether the request is approved, rejected, or requires additional information.',
                'Once approved, the eligible refund is initiated through the original payment method wherever possible.',
                'A refund reference or transaction confirmation is provided where available.'
              ]},
              { title: 'Refund Processing Timeline', body: [
                'Bidzo aims to initiate approved and verified refunds within 3–5 business days from refund approval.',
                'Duplicate participation fees and duplicate purchase payments: target 5–7 business days.',
                'Failed auction registration payments: 3–5 business days after verification.',
                'Eligible auction cancellations: 3–5 business days after approval.',
                'Eligible product refunds: 3–5 business days after final approval.',
                'Seller non-fulfilment refunds: 3–5 business days after verification and approval.',
                'Bank, gateway, and payment-method processing times may affect when the amount appears in the user account. These targets do not override shorter statutory obligations.'
              ]},
              { title: 'Refund Payment Method', body: 'Approved refunds are generally processed through UPI, debit card, credit card, net banking, or another original authorized payment method. If the original method is unavailable, Bidzo may coordinate an alternative lawful arrangement after verification. Bidzo will never request a UPI PIN, OTP, CVV, or internet banking password to issue a refund.' },
              { title: 'Non-Refundable Charges', body: 'Auction participation fees, completed registration services, disclosed platform service charges, convenience charges for completed services, and charges expressly identified as non-refundable may remain non-refundable where the relevant service is provided. This does not exclude a refund or remedy required by consumer protection law.' },
              { title: 'Fraudulent or Misuse-Related Requests', body: 'Bidzo may investigate false damage claims, fake receipts, duplicate or manipulated records, false delivery complaints, fraudulent seller-buyer arrangements, misrepresented product condition, and repeated abusive requests. Where fraud is established, Bidzo may restrict accounts, review transactions, and report unlawful conduct to appropriate authorities.' },
              { title: 'Dispute Resolution', body: 'A user who disagrees with a refund decision may submit a formal grievance containing registered account information, auction or order IDs, payment reference, issue description, evidence, and requested resolution. Users may also approach appropriate consumer authorities, payment providers, or competent courts under applicable law.' },
              { title: 'Force Majeure', body: 'Bidzo will take reasonable steps to manage transactions affected by natural disasters, government restrictions, banking interruptions, payment gateway failures, internet or server outages, cybersecurity incidents, and other events beyond its reasonable control. Force majeure does not automatically remove a refund obligation under applicable law or transaction terms.' },
              { title: 'Policy Modifications', body: 'Bidzo may update this policy to reflect changes in auction operations, payment arrangements, refund mechanisms, product categories, technology, or applicable laws. Updated versions are published on the Bidzo website and mobile application, with material changes notified where required.' },
              { title: 'Governing Law and Jurisdiction', body: 'This policy is governed by applicable Indian laws, including the Consumer Protection Act, 2019, Consumer Protection (E-Commerce) Rules, 2020, applicable payment and financial regulations, and other relevant laws. Any disputes are subject to the jurisdiction of competent courts in Hyderabad, Telangana, India, subject to applicable law.' },
              { title: 'Customer Support and Grievance Contact', body: [
                'Platform: Bidzo – Online Auction Platform',
                'Website: https://bidzo.auction',
                'Customer Support and Refund Email: hello@bidzo.com',
                'Contact Number: 6309032186',
                'Registered Office: Hyderabad, Telangana',
                'Support Hours: 9:00 am to 6:00 pm',
                'Bidzo will acknowledge and address consumer grievances within timelines prescribed under applicable law.'
              ]},
              { title: 'User Acknowledgement', body: 'By registering, paying participation fees, placing bids, or purchasing on Bidzo, users acknowledge that they have access to this Refund, Return and Cancellation Policy and are responsible for reviewing auction fees, auction terms, product descriptions, payment requirements, deposit conditions, delivery conditions, and return or refund eligibility. Nothing in this policy excludes mandatory rights available to consumers under applicable Indian law.' },
            ]} />} />
            <Route path="/seller-policy" element={<PolicyPage title="Seller Policy" subtitle="Seller obligations and standards" body="Sellers must maintain accurate listings, fulfill obligations, and abide by the marketplace's quality and conduct guidelines." />} />
            <Route path="/auction-rules" element={<PolicyPage title="Auction Rules" subtitle="Rules governing bidding" body="Users must review reserve prices, bid increments, and auction timing before placing a bid or entering a live auction." />} />
            <Route path="/help" element={<HelpCenterPage />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/product/:id" element={<ProductDetailPage />} />
            <Route path="/marketplace/:id" element={<ProductDetailPage />} />
            <Route path="/auction/:id" element={<AuctionDetailPage />} />
            <Route path="/seller/:id" element={<SellerProfilePage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/auctions" element={<AuctionsPage />} />
            <Route path="/auctions/:id" element={<AuctionDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/onboarding" element={<OnboardingWizard />} />
            <Route path="/welcome/customer" element={<CustomerWelcome />} />
            <Route path="/welcome/vendor" element={<VendorWelcome />} />
            <Route path="/register/customer" element={<CustomerRegisterPage />} />
            <Route path="/register/vendor" element={<VendorRegisterPage />} />
            <Route path="/otp" element={<OTPPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/kyc" element={<KYCPage />} />
            <Route path="/registration-fee" element={<RegistrationFeePage />} />
            <Route path="/customer/registration-fee" element={<RegistrationFeePage />} />
            <Route path="/dashboards/customer" element={<CustomerDashboardPage />} />
            <Route path="/customer/dashboard" element={<CustomerDashboardPage />} />
            <Route path="/customer/profile" element={<CustomerProfilePage />} />
            <Route path="/customer/orders" element={<CustomerOrdersPage />} />
            <Route path="/customer/orders/:id" element={<CustomerOrderDetailPage />} />
            <Route path="/customer/auctions/live" element={<CustomerAuctionsPage />} />
            <Route path="/customer/auctions/upcoming" element={<CustomerAuctionsPage />} />
            <Route path="/customer/auctions/won" element={<CustomerWonAuctionsPage />} />
            <Route path="/customer/auctions/:id/pay" element={<CustomerAuctionDetailPage />} />
            <Route path="/customer/auctions" element={<CustomerAuctionsPage />} />
            <Route path="/customer/auctions/:id" element={<CustomerAuctionDetailPage />} />
            <Route path="/customer/wallet" element={<CustomerWalletPage />} />
            <Route path="/customer/wallet/transactions" element={<CustomerTransactionsPage />} />
            <Route path="/customer/bids" element={<CustomerBidsPage />} />
            <Route path="/customer/won" element={<CustomerWonAuctionsPage />} />
            <Route path="/customer/wishlist" element={<CustomerWishlistPage />} />
            <Route path="/customer/recently-viewed" element={<CustomerRecentlyViewedPage />} />
            <Route path="/customer/saved-searches" element={<CustomerSavedSearchesPage />} />
            <Route path="/customer/transactions" element={<CustomerTransactionsPage />} />
            <Route path="/customer/addresses" element={<CustomerAddressesPage />} />
            <Route path="/customer/messages" element={<CustomerMessagesPage />} />
            <Route path="/customer/notifications" element={<NotificationsPage />} />
            <Route path="/customer/rewards" element={<CustomerRewardsPage />} />
            <Route path="/customer/offers" element={<CustomerOffersPage />} />
            <Route path="/customer/reviews" element={<CustomerReviewsPage />} />
            <Route path="/customer/support" element={<CustomerSupportPage />} />
            <Route path="/customer/invoices" element={<CustomerInvoicesPage />} />
            <Route path="/customer/settings" element={<CustomerSettingsPage />} />
            <Route path="/customer/search-products" element={<CustomerSearchPage />} />
            <Route path="/customer/filter-products" element={<CustomerFilterPage />} />
            <Route path="/customer/category" element={<CustomerCategoryPage />} />
            <Route path="/customer/product/:id" element={<CustomerProductPage />} />
            <Route path="/customer/seller/:id" element={<CustomerSellerPage />} />
            <Route path="/customer/watch-auction" element={<CustomerWatchAuctionPage />} />
            <Route path="/customer/place-bid" element={<CustomerPlaceBidPage />} />
            <Route path="/customer/bid-confirmation" element={<CustomerBidConfirmationPage />} />
            <Route path="/customer/wallet-payment" element={<CustomerWalletPaymentPage />} />
            <Route path="/customer/auction-live" element={<CustomerAuctionLivePage />} />
            <Route path="/customer/winner" element={<CustomerWinnerPage />} />
            <Route path="/customer/checkout" element={<CustomerCheckoutPage />} />
            <Route path="/customer/cart" element={<CustomerCartPage />} />
            <Route path="/customer/address" element={<CustomerAddressPage />} />
            <Route path="/customer/shipping" element={<CustomerShippingPage />} />
            <Route path="/customer/payment" element={<CustomerPaymentPage />} />
            <Route path="/customer/order-success" element={<CustomerOrderSuccessPage />} />
            <Route path="/customer/invoice" element={<CustomerInvoicePage />} />
            <Route path="/customer/track-order" element={<CustomerTrackOrderPage />} />
            <Route path="/customer/delivered" element={<CustomerDeliveredPage />} />
            <Route path="/customer/review" element={<CustomerReviewPage />} />
            <Route path="/customer/buynow-confirm" element={<BuyNowConfirmPage />} />
            <Route path="/customer/buynow-payment" element={<BuyNowPaymentPage />} />
            <Route path="/customer/buynow-success" element={<BuyNowOrderSuccessPage />} />
            <Route path="/customer/buynow-invoice" element={<BuyNowInvoicePage />} />
            <Route path="/dashboards/vendor" element={<VendorDashboardPage />} />
            <Route path="/vendor/dashboard" element={<VendorDashboardPage />} />
            <Route path="/vendor/business-info" element={<VendorBusinessInfoPage />} />
            <Route path="/vendor/gst" element={<VendorGstPage />} />
            <Route path="/vendor/bank" element={<VendorBankPage />} />
            <Route path="/vendor/identity" element={<VendorIdentityPage />} />
            <Route path="/vendor/store-verification" element={<VendorStoreVerificationPage />} />
            <Route path="/vendor/store-profile" element={<VendorStoreProfilePage />} />
            <Route path="/vendor/store-settings" element={<VendorStoreSettingsPage />} />
            <Route path="/vendor/subscription" element={<VendorSubscriptionPage />} />
            <Route path="/vendor/wallet" element={<VendorWalletPage />} />
            <Route path="/vendor/withdraw" element={<VendorWithdrawPage />} />
            <Route path="/vendor/analytics" element={<VendorSalesAnalyticsPage />} />
            <Route path="/vendor/sales-analytics" element={<VendorSalesAnalyticsPage />} />
            <Route path="/vendor/orders" element={<VendorOrdersPage />} />
            <Route path="/vendor/customers" element={<VendorCustomersPage />} />
            <Route path="/vendor/inventory" element={<VendorInventoryPage />} />
            <Route path="/vendor/products" element={<VendorProductsPage />} />
            <Route path="/vendor/create-product" element={<VendorCreateProductPage />} />
            <Route path="/vendor/edit-product" element={<VendorEditProductPage />} />
            <Route path="/vendor/variants" element={<VendorProductVariantsPage />} />
            <Route path="/vendor/create-product" element={<VendorCreateProductPage />} />
            <Route path="/vendor/edit-product" element={<VendorEditProductPage />} />
            <Route path="/vendor/delete-product" element={<VendorDeleteProductPage />} />
            <Route path="/vendor/create-auction" element={<VendorCreateAuctionPage />} />
            <Route path="/vendor/create-product-wizard" element={<VendorCreateProductWizardPage />} />
            <Route path="/vendor/edit-product-wizard/:id" element={<VendorEditProductWizardPage />} />
            <Route path="/vendor/create-auction-wizard" element={<VendorCreateAuctionWizardPage />} />
            <Route path="/vendor/edit-auction" element={<VendorEditAuctionPage />} />
            <Route path="/vendor/auction-analytics" element={<VendorAuctionAnalyticsPage />} />
            <Route path="/vendor/auction-analytics/:auctionId" element={<VendorAuctionAnalyticsDetailPage />} />
            <Route path="/vendor/auctions/:auctionId/live-broadcast" element={<VendorLiveBroadcastPage />} />
            <Route path="/vendor/live-selling" element={<VendorLiveSellingPage />} />
            <Route path="/vendor/live-selling/create" element={<VendorLiveSellingFormPage />} />
            <Route path="/vendor/live-selling/:sessionId/edit" element={<VendorLiveSellingFormPage />} />
            <Route path="/vendor/live-selling/:sessionId/broadcast" element={<VendorLiveSellingBroadcastPage />} />
            <Route path="/vendor/live-selling/:sessionId" element={<VendorLiveSellingSessionPage />} />
            <Route path="/live-selling" element={<LiveSellingDiscoveryPage />} />
            <Route path="/live-selling/:sessionId" element={<CustomerLiveShoppingPage />} />
            <Route path="/vendor/offers" element={<VendorOffersPage />} />
            <Route path="/vendor/advertisements" element={<VendorAdvertisementPage />} />
            <Route path="/vendor/advertisements/create" element={<VendorAdvertisementCreatePage />} />
            <Route path="/vendor/advertisements/:id" element={<VendorAdvertisementDetailPage />} />
            <Route path="/vendor/messages" element={<VendorMessagesPage />} />
            <Route path="/vendor/notifications" element={<VendorNotificationsPage />} />
            <Route path="/vendor/reports" element={<VendorReportsPage />} />
            <Route path="/vendor/settings" element={<VendorStoreSettingsPage />} />
            <Route path="/vendor/reviews" element={<VendorReviewsPage />} />
            <Route path="/vendor/support" element={<VendorSupportTicketsPage />} />
            <Route path="/vendor/reports" element={<VendorReportsPage />} />
            <Route path="/dashboards/admin" element={<AdminDashboardApiPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardApiPage />} />
            <Route path="/franchise/dashboard" element={<FranchiseDashboardPage />} />
            <Route path="/franchise/vendors" element={<FranchiseVendorsPage />} />
            <Route path="/franchise/vendors/:id" element={<FranchiseEntityDetailPage resource="vendor" />} />
            <Route path="/franchise/products" element={<FranchiseProductsPage />} />
            <Route path="/franchise/products/:id" element={<FranchiseEntityDetailPage resource="product" />} />
            <Route path="/franchise/orders" element={<FranchiseOrdersPage />} />
            <Route path="/franchise/orders/:id" element={<FranchiseEntityDetailPage resource="order" />} />
            <Route path="/franchise/analytics" element={<FranchiseAnalyticsPage />} />
            <Route path="/franchise/customers" element={<FranchiseCustomersPage />} />
            <Route path="/franchise/product-inspections" element={<FranchiseUnavailablePage title="Product Inspection" description="A franchise-scoped product inspection endpoint is not exposed in the frontend API contract." />} />
            <Route path="/franchise/advertisements" element={<FranchiseAdvertisementPage />} />
            <Route path="/franchise/advertisements/:id" element={<FranchiseAdvertisementDetailPage />} />
            <Route path="/admin/organization-hierarchy" element={<OrganizationHierarchyPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/franchises" element={<FranchiseManagementPage />} />
            <Route path="/admin/locations" element={<LocationManagementPage />} />
            <Route path="/admin/roles" element={<RolePermissionPage />} />
            <Route path="/admin/franchise-dashboard" element={<LegacyFranchiseDashboardPage />} />
            <Route path="/admin/franchise" element={<FranchiseManagementAdminPage />} />
            <Route path="/admin/users" element={<AdminResourcePage resource="users" />} />
            <Route path="/admin/customers" element={<AdminResourcePage resource="customers" />} />
            <Route path="/admin/customers/:id" element={<AdminResourceDetailPage resource="customers" />} />
            <Route path="/admin/contact" element={<AdminContactMessagesPage />} />
            <Route path="/admin/products" element={<AdminResourcePage resource="products" />} />
            <Route path="/admin/payments" element={<AdminResourcePage resource="payments" />} />
            <Route path="/admin/vendors" element={<AdminResourcePage resource="vendors" />} />
            <Route path="/admin/orders" element={<AdminResourcePage resource="orders" />} />
            <Route path="/admin/delivery" element={<DeliveryManagementAdminPage />} />
            <Route path="/admin/wallet" element={<WalletManagementAdminPage />} />
            <Route path="/admin/auctions" element={<AdminResourcePage resource="auctions" />} />
            <Route path="/admin/content" element={<ContentManagementAdminPage />} />
            <Route path="/admin/super-dashboard" element={<AdminDashboardApiPage />} />
            <Route path="/admin/permissions" element={<RolePermissionMatrixPage />} />
            <Route path="/admin/approvals" element={<ApprovalCenterPage />} />
            <Route path="/admin/settings" element={<SystemSettingsPage />} />
            <Route path="/admin/cms" element={<CMSPage />} />
            <Route path="/admin/promotional-banners" element={<PromotionalBannersAdminPage />} />
            <Route path="/admin/advertisements" element={<AdminAdvertisementPage />} />
            <Route path="/admin/advertisements/:id" element={<AdminAdvertisementDetailPage />} />
            <Route path="/admin/offers" element={<OffersAdminPage />} />
            <Route path="/admin/cms/banners" element={<CMSBannersPage />} />
            <Route path="/admin/cms/categories" element={<CMSCategoriesPage />} />
            <Route path="/admin/cms/faq" element={<CMSFaqPage />} />
            <Route path="/admin/cms/blog" element={<CMSBlogPage />} />
            <Route path="/admin/cms/testimonials" element={<CMSTestimonialsPage />} />
            <Route path="/admin/cms/newsletter" element={<CMSNewsletterPage />} />
            <Route path="/admin/cms/pages" element={<CMSPagesPage />} />
            <Route path="/admin/settings" element={<SystemSettingsPage />} />
            <Route path="/admin/settings/general" element={<SettingsGeneralPage />} />
            <Route path="/admin/settings/auction-rules" element={<SettingsAuctionRulesPage />} />
            <Route path="/admin/settings/registration-fee" element={<SettingsRegistrationFeePage />} />
            <Route path="/admin/settings/commission-rules" element={<SettingsCommissionRulesPage />} />
            <Route path="/admin/settings/platform-charges" element={<SettingsPlatformChargesPage />} />
            <Route path="/admin/settings/shipping-rules" element={<SettingsShippingRulesPage />} />
            <Route path="/admin/settings/tax" element={<SettingsTaxPage />} />
            <Route path="/admin/settings/email" element={<SettingsEmailPage />} />
            <Route path="/admin/settings/sms" element={<SettingsSmsPage />} />
            <Route path="/admin/settings/notification-templates" element={<SettingsNotificationTemplatesPage />} />
            <Route path="/admin/settings/security" element={<SettingsSecurityPage />} />
            <Route path="/admin/settings/localization" element={<SettingsLocalizationPage />} />
            <Route path="/admin/settings/rewards" element={<AdminRewardsSettingsPage />} />
            <Route path="/admin/approvals" element={<ApprovalCenterPage />} />
            <Route path="/admin/approvals/vendors" element={<ApprovalVendorsPage />} />
            <Route path="/admin/approvals/franchises" element={<ApprovalFranchisesPage />} />
            <Route path="/admin/approvals/products" element={<ApprovalProductsPage />} />
            <Route path="/admin/approvals/auctions" element={<ApprovalAuctionsPage />} />
            <Route path="/admin/approvals/kyc" element={<ApprovalKycPage />} />
            <Route path="/admin/permissions" element={<RolePermissionMatrixPage />} />
            <Route path="/admin/permissions/roles" element={<PermissionsRolesPage />} />
            <Route path="/admin/permissions/roles/create" element={<PermissionsRoleCreatePage />} />
            <Route path="/admin/permissions/roles/:id" element={<PermissionsRoleDetailPage />} />
            <Route path="/admin/permissions/matrix" element={<PermissionsMatrixPage />} />
            <Route path="/admin/reports" element={<ReportsPage />} />
            <Route path="/admin/reports/sales" element={<ReportsSalesPage />} />
            <Route path="/admin/reports/revenue" element={<AdminReportApiPage report="revenue" />} />
            <Route path="/admin/reports/auctions" element={<AdminReportApiPage report="auctions" />} />
            <Route path="/admin/reports/vendors" element={<AdminReportApiPage report="users" />} />
            <Route path="/admin/reports/customers" element={<AdminReportApiPage report="users" />} />
            <Route path="/admin/reports/orders" element={<AdminReportApiPage report="orders" />} />
            <Route path="/admin/reports/payments" element={<AdminReportApiPage report="payments" />} />
            <Route path="/admin/reports/delivery" element={<ReportsDeliveryPage />} />
            <Route path="/admin/reports/wallet" element={<ReportsWalletPage />} />
            <Route path="/admin/reports/commission" element={<ReportsCommissionPage />} />
            <Route path="/admin/reports/franchise" element={<ReportsFranchisePage />} />
            <Route path="/admin/franchise" element={<FranchiseManagementAdminPage />} />
            <Route path="/admin/franchise/create" element={<AdminFranchiseCreatePage />} />
            <Route path="/admin/franchise/admins/create" element={<FranchiseAdminCreatePage />} />
            <Route path="/admin/franchise/:id" element={<AdminFranchiseDetailPage />} />
            <Route path="/admin/franchise/:id/edit" element={<AdminFranchiseEditPage />} />
            <Route path="/admin/franchise/:id/vendors" element={<AdminFranchiseVendorsPage />} />
            <Route path="/admin/franchise/:id/orders" element={<AdminFranchiseOrdersPage />} />
            <Route path="/admin/franchise/:id/performance" element={<AdminFranchisePerformancePage />} />
            <Route path="/admin/vendors" element={<AdminResourcePage resource="vendors" />} />
            <Route path="/admin/vendors/:id" element={<AdminResourceDetailPage resource="vendors" />} />
            <Route path="/admin/vendors/:id/edit" element={<AdminVendorEditPage />} />
            <Route path="/admin/vendors/:id/products" element={<AdminVendorProductsPage />} />
            <Route path="/admin/vendors/:id/auctions" element={<AdminVendorAuctionsPage />} />
            <Route path="/admin/vendors/:id/orders" element={<AdminVendorOrdersPage />} />
            <Route path="/admin/vendors/:id/wallet" element={<AdminVendorWalletPage />} />
            <Route path="/admin/vendors/:id/kyc" element={<AdminVendorKycPage />} />
            <Route path="/admin/vendors/:id/performance" element={<AdminVendorPerformancePage />} />
            <Route path="/admin/orders" element={<AdminResourcePage resource="orders" />} />
            <Route path="/admin/orders/:id" element={<AdminResourceDetailPage resource="orders" />} />
            <Route path="/admin/delivery" element={<DeliveryManagementAdminPage />} />
            <Route path="/admin/delivery/partners" element={<DeliveryPartnersPage />} />
            <Route path="/admin/delivery/partners/:id" element={<DeliveryPartnerDetailPage />} />
            <Route path="/admin/delivery/assignments" element={<DeliveryAssignmentsPage />} />
            <Route path="/admin/delivery/performance" element={<DeliveryPerformancePage />} />
            <Route path="/admin/wallet" element={<WalletManagementAdminPage />} />
            <Route path="/admin/wallet/transactions" element={<WalletTransactionsPage />} />
            <Route path="/admin/wallet/withdrawals" element={<WalletWithdrawalsPage />} />
            <Route path="/admin/wallet/refunds" element={<WalletRefundsPage />} />
            <Route path="/admin/wallet/settlements" element={<WalletSettlementsPage />} />
            <Route path="/admin/wallet/commissions" element={<WalletCommissionsPage />} />
            <Route path="/admin/wallet/transactions/:id" element={<WalletTransactionDetailPage />} />
            <Route path="/admin/auctions" element={<AdminResourcePage resource="auctions" />} />
            <Route path="/admin/auctions/live" element={<AuctionLivePage />} />
            <Route path="/admin/auctions/upcoming" element={<AuctionUpcomingPage />} />
            <Route path="/admin/auctions/completed" element={<AuctionCompletedPage />} />
            <Route path="/admin/auctions/pending" element={<AuctionPendingPage />} />
            <Route path="/admin/auctions/:id" element={<AdminResourceDetailPage resource="auctions" />} />
            <Route path="/admin/auctions/:id/bids" element={<AuctionBidHistoryPage />} />
            <Route path="/admin/content" element={<ContentManagementAdminPage />} />
            <Route path="/admin/content/categories" element={<ContentCategoriesPage />} />
            <Route path="/admin/content/banners" element={<ContentBannersPage />} />
            <Route path="/admin/content/announcements" element={<ContentAnnouncementsPage />} />
            <Route path="/admin/content/notifications" element={<ContentNotificationsPage />} />
            <Route path="/admin/notifications" element={<ContentNotificationsPage />} />
            <Route path="/admin/content/faq" element={<ContentFaqPage />} />
            <Route path="/admin/content/help" element={<ContentHelpPage />} />
            <Route path="/delivery" element={<DeliveryPage />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="/wallet/add-money" element={<AddMoneyPage />} />
            <Route path="/wallet/withdraw" element={<WithdrawPage />} />
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/admin" element={<AdminChatPage />} />
            <Route path="/chat/support" element={<SupportChatPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/categories/sub" element={<SubCategoriesPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/recommended" element={<RecommendedPage />} />
            <Route path="/auctions/live" element={<LiveAuctionsPage />} />
            <Route path="/auctions/upcoming" element={<UpcomingAuctionsPage />} />
            <Route path="/auctions/ended" element={<EndedAuctionsPage />} />
            <Route path="/auctions/winner" element={<WinnerScreenPage />} />
            <Route path="/support-tickets" element={<SupportTicketsPage />} />
            <Route path="/invoices" element={<InvoicesPage />} />
            <Route path="/downloads" element={<DownloadsPage />} />
            <Route path="/commission-settings" element={<CommissionSettingsPage />} />
            <Route path="/refunds" element={<RefundsPage />} />
            <Route path="/roles" element={<RolesPage />} />
            <Route path="/newsletter" element={<NewsletterPage />} />
            <Route path="/press" element={<PressPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/coming-soon" element={<ComingSoonPage />} />
            <Route path="/*" element={<NotFoundPage />} />
                  </Routes>
                  </AppRouteGuard>
                </AnimatePresence>
                </Layout>
                </ThemeProvider>
              </LocaleProvider>
            </WishlistProvider>
          </NotificationProvider>
        </WalletProvider>
      </CartProvider>
    </UserProvider>
    </AuthProvider>
  );
}

export default App;
