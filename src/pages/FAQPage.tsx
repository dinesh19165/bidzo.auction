import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { SectionShell } from '../components/SectionShell';
import { getPublishedFaqs, type PublicFaq } from '../api/cmsApi';

const BIDZO_FAQS: PublicFaq[] = [
  { id: 'q1', category: 'General Platform', question: 'What is Bidzo?', answer: 'Bidzo is an online auction platform where buyers and sellers participate in auctions for different types of products and assets.' },
  { id: 'q2', category: 'General Platform', question: 'What types of products are available on Bidzo?', answer: 'Bidzo supports auctions for new, used and refurbished products, electronics and gadgets, cars and bikes, furniture and home appliances, agricultural products, industrial machinery and equipment, and other permitted goods and assets.' },
  { id: 'q3', category: 'General Platform', question: 'Who can use Bidzo?', answer: 'Individuals, businesses, dealers, traders, manufacturers and eligible organizations can use Bidzo, subject to registration requirements and applicable terms.' },
  { id: 'q4', category: 'General Platform', question: 'Is Bidzo an online shopping platform?', answer: 'Bidzo is primarily an auction platform where users compete by placing bids rather than purchasing products at a fixed price.' },
  { id: 'q5', category: 'General Platform', question: 'How do I create an account on Bidzo?', answer: 'Visit Bidzo, register with the required personal or business details, complete account verification if required, and finish the registration process.' },
  { id: 'q6', category: 'Buyer', question: 'How can I participate in an auction?', answer: 'Register on Bidzo, find an auction, review the product details and auction terms, and place your bid before the auction closes.' },
  { id: 'q7', category: 'Buyer', question: 'How do I find products on Bidzo?', answer: 'Browse or search by product category, brand or product name, new, used or refurbished condition, price range, auction status, and location where available.' },
  { id: 'q8', category: 'Buyer', question: 'Can I place multiple bids?', answer: 'Yes, if the auction rules permit it, you can increase your bid during the auction period.' },
  { id: 'q9', category: 'Buyer', question: 'What is the starting price?', answer: 'The starting price is the initial amount from which bidding begins.' },
  { id: 'q10', category: 'Buyer', question: 'What is the minimum bid increment?', answer: 'It is the minimum amount by which a new bid must exceed the current highest bid, as specified in the auction.' },
  { id: 'q11', category: 'Buyer', question: 'How will I know if I win an auction?', answer: 'You will be notified through the platform or the contact method specified in the auction terms.' },
  { id: 'q12', category: 'Buyer', question: 'Can I cancel my bid after placing it?', answer: 'Generally, bids are binding and cannot be cancelled after submission. Refer to the specific auction rules and platform terms.' },
  { id: 'q13', category: 'Buyer', question: "What happens if I don't win the auction?", answer: 'You will not be required to purchase the item. Any refundable deposit will be handled according to the applicable auction terms.' },
  { id: 'q14', category: 'Seller', question: 'How can I sell products through Bidzo?', answer: 'Register as a seller, provide the required details, submit product information and images, and follow the listing and approval process.' },
  { id: 'q15', category: 'Seller', question: 'What products can I list for auction?', answer: 'Eligible new, used and refurbished goods, electronics, vehicles, furniture, agricultural products, industrial equipment and other permitted assets can be listed.' },
  { id: 'q16', category: 'Seller', question: 'Can I sell used or refurbished products?', answer: 'Yes. Eligible used and refurbished products can be listed when their condition is accurately described.' },
  { id: 'q17', category: 'Seller', question: 'Can I upload product images?', answer: 'Yes. Sellers should upload clear and genuine product images to help buyers understand the item and its condition.' },
  { id: 'q18', category: 'Seller', question: 'Can I decide the starting price?', answer: 'Starting-price and reserve-price options depend on the platform seller rules and auction settings.' },
  { id: 'q19', category: 'Seller', question: 'Can I remove my product after listing it?', answer: 'This depends on the auction status and applicable cancellation rules. Contact support if you need assistance.' },
  { id: 'q20', category: 'Payment and Transaction', question: 'What payment methods are accepted?', answer: 'Available payment methods should be checked during checkout or in the specific auction payment instructions.' },
  { id: 'q21', category: 'Payment and Transaction', question: 'What is a winning bid?', answer: "A winning bid is the highest eligible bid accepted when the auction closes, subject to the auction terms and any reserve-price conditions." },
  { id: 'q22', category: 'Payment and Transaction', question: 'When should the winner make payment?', answer: 'The winner must complete payment within the deadline specified in the auction details.' },
  { id: 'q23', category: 'Payment and Transaction', question: 'Are there any additional charges?', answer: 'Additional charges may include platform fees, applicable taxes, delivery charges, handling fees, or other charges disclosed in the auction terms.' },
  { id: 'q24', category: 'Payment and Transaction', question: 'Is the payment refundable?', answer: 'Refund eligibility depends on the payment type, auction terms, and applicable cancellation or refund policy.' },
  { id: 'q25', category: 'Product and Delivery', question: 'Can I inspect a product before bidding?', answer: 'Where inspection is available, review the inspection details and arrange an inspection before placing a bid.' },
  { id: 'q26', category: 'Product and Delivery', question: 'Are used products tested before listing?', answer: 'Inspection or testing depends on the seller and the specific auction. Buyers should verify the product condition before bidding.' },
  { id: 'q27', category: 'Product and Delivery', question: 'Who is responsible for delivery?', answer: 'Delivery and transportation responsibilities depend on the individual auction terms and seller arrangements.' },
  { id: 'q28', category: 'Product and Delivery', question: 'Can I return a purchased product?', answer: 'Auction purchases may have different return conditions from regular online shopping. Review the specific auction and return policy before bidding.' },
  { id: 'q29', category: 'Product and Delivery', question: 'What if the product received is damaged?', answer: 'Contact the seller or Bidzo customer support immediately and follow the complaint process applicable to that auction.' },
  { id: 'q30', category: 'Account and Support', question: 'I forgot my password. What should I do?', answer: 'Use the Forgot Password option on the login page and follow the password-reset instructions.' },
  { id: 'q31', category: 'Account and Support', question: 'Can I update my account details?', answer: 'Yes, subject to the platform account verification and update procedures.' },
  { id: 'q32', category: 'Account and Support', question: 'How can I contact Bidzo customer support?', answer: 'Use the official support or contact section on the Bidzo website for assistance.' },
  { id: 'q33', category: 'Account and Support', question: 'What should I do if I face a technical issue while bidding?', answer: 'Take a screenshot, note the auction ID, and contact customer support immediately.' },
  { id: 'q34', category: 'Account and Support', question: 'How can I report a suspicious seller or listing?', answer: 'Report the listing through the available reporting or customer support channels and provide relevant details.' },
];

export function FAQPage() {
  const [faqs, setFaqs] = useState<PublicFaq[]>(BIDZO_FAQS);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    getPublishedFaqs()
      .then((items) => {
        if (active && items.length > 0) setFaqs(items);
      })
      .catch(() => {
        if (active) setError(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredFaqs = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return faqs;
    return faqs.filter((item) => `${item.question} ${item.answer}`.toLowerCase().includes(normalizedQuery));
  }, [faqs, query]);

  return (
    <SectionShell title="Support" subtitle="Frequently Asked Questions">
      <div className="mx-auto max-w-3xl">
        <label className="mb-5 flex min-h-12 items-center gap-3 border border-white/10 bg-slate-900/70 px-4 focus-within:border-blue-400/60 focus-within:ring-2 focus-within:ring-blue-400/15">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search FAQs" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500" />
        </label>
        {loading ? <p className="py-8 text-center text-sm text-slate-400">Loading FAQs...</p> : error ? <p role="alert" className="border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">Unable to load FAQs. Please try again later.</p> : filteredFaqs.length === 0 ? <p className="border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">No FAQs are available right now.</p> : <div className="space-y-3">
          {filteredFaqs.map((item) => <details key={item.id} className="border border-white/10 bg-slate-900/70 px-4 py-4">
            <summary className="cursor-pointer list-none text-sm font-semibold text-white marker:hidden">{item.question}{item.category ? <span className="ml-2 text-xs font-normal text-slate-500">{item.category}</span> : null}</summary>
            <p className="mt-3 text-sm leading-6 text-slate-300">{item.answer}</p>
          </details>)}
        </div>}
      </div>
    </SectionShell>
  );
}
