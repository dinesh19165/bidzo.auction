import { SectionShell } from '../components/SectionShell';
import { motion } from 'framer-motion';

export function AboutPage() {
  return (
    <SectionShell title="About Us" subtitle="A trusted marketplace for exciting auctions">
      <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[24px] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-bold text-[var(--heading-color)]">What is Bidzo?</h2>
            <div className="mt-4 space-y-4 text-sm leading-7 text-[var(--text-secondary)] sm:text-base">
              <p>
                Bidzo is a new-generation online auction platform designed to bring buyers and sellers together through an exciting and transparent bidding experience. We make auctions accessible, convenient, and enjoyable for everyone.
              </p>
              <p>
                As a newly launched digital marketplace, Bidzo connects buyers and sellers in one convenient place where users can explore unique products, place competitive bids, and discover great opportunities.
              </p>
              <p>
                We are committed to creating a user-friendly, secure, and transparent auction experience where everyone gets a fair chance to participate and win.
              </p>
            </div>
          </div>

          <div className="rounded-[24px] border border-[var(--border-color)] bg-gradient-to-br from-blue-600/15 to-amber-500/10 p-6 sm:p-8">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-600">Our Mission</p>
                <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
                  We provide a digital marketplace where users can discover products, participate in live or scheduled auctions, place bids, and purchase items at competitive prices.
                </p>
              </div>
              <div className="border-t border-[var(--border-color)] pt-5 lg:border-t">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-600">Our Vision</p>
                <p className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
                  Our vision is to simplify the traditional auction process and bring it to everyone’s fingertips, creating a platform where users can participate in auctions anytime and from anywhere.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[24px] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-[var(--heading-color)]">Why Choose Bidzo</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Easy Bidding', 'Simple, smooth participation from bid to win'],
              ['Transparency', 'Clear and fair bidding throughout every auction'],
              ['Wide Opportunities', 'Discover unique products and competitive deals'],
              ['User-Friendly', 'A convenient experience across all devices'],
              ['Trust & Reliability', 'Verified sellers and dependable marketplace tools'],
            ].map(([title, description]) => (
              <div key={title} className="rounded-2xl border border-[var(--border-color)] bg-[var(--surface-strong)] p-5">
                <h3 className="font-semibold text-[var(--heading-color)]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[24px] border border-[var(--border-color)] bg-[var(--card-bg)] p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-[var(--heading-color)]">Our Commitments</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              'Providing a smooth and easy-to-use auction platform',
              'Promoting fair and transparent bidding in live auctions',
              'Connecting buyers with verified sellers',
              'Offering 24/7 customer support',
            ].map((commitment) => (
              <div key={commitment} className="flex items-start gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--surface-strong)] p-4">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                <p className="text-sm font-medium text-[var(--text-secondary)]">{commitment}</p>
              </div>
            ))}
          </div>
        </section>
      </motion.div>
    </SectionShell>
  );
}
