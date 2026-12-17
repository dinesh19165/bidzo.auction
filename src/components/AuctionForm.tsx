import React, { useEffect, useState } from 'react';

export interface AuctionFormData {
  title: string;
  productPrice?: number | string;
  categoryId?: number | string | null;
  reserve: string;
  durationDays: number;
  bidIncrement: string;
  description: string;
  startAt: string;
  endAt: string;
}

interface Props {
  initial?: Partial<AuctionFormData>;
  onChange?: (data: AuctionFormData) => void;
  onValidate?: (isValid: boolean) => void;
  variant?: 'default' | 'marketplace';
}

export const AuctionForm: React.FC<Props> = ({ initial, onChange, onValidate, variant = 'default' }) => {
  const marketplace = variant === 'marketplace';
  const [title, setTitle] = useState(initial?.title || '');
  const [reserve, setReserve] = useState(initial?.reserve || '');
  const [durationDays, setDurationDays] = useState(initial?.durationDays || 3);
  const [bidIncrement, setBidIncrement] = useState(initial?.bidIncrement || '₹5,000');
  const [description, setDescription] = useState(initial?.description || '');
  const [startDate, setStartDate] = useState(initial?.startAt || '');
  const [endDate, setEndDate] = useState(initial?.endAt || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');

  useEffect(() => {
    setTitle(initial?.title || '');
    setReserve(initial?.reserve || '');
    setDurationDays(initial?.durationDays || 3);
    setBidIncrement(initial?.bidIncrement || '₹5,000');
    setDescription(initial?.description || '');
    setStartDate(initial?.startAt || '');
    setEndDate(initial?.endAt || '');
  }, [initial]);

  useEffect(() => {
    onChange?.({ title, reserve, durationDays, bidIncrement, description, startAt: startDate, endAt: endDate });
  }, [title, reserve, durationDays, bidIncrement, description, startDate, endDate]);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Title is required';
    if (!reserve.trim()) next.reserve = 'Reserve price required';
    if (!description.trim()) next.description = 'Description is required';
    if (!bidIncrement.trim()) next.bidIncrement = 'Bid increment required';
    if (!startDate) next.startAt = 'Start time is required';
    if (!endDate) next.endAt = 'End time is required';
    if (startDate && endDate && new Date(startDate) >= new Date(endDate)) next.endDate = 'End date must be after start date';
    setErrors(next);
    onValidate?.(Object.keys(next).length === 0);
  }, [title, reserve, bidIncrement, description, startDate, endDate]);

  useEffect(() => {
    setAutosaveStatus('Autosaving...');
    const t = setTimeout(() => setAutosaveStatus('Saved'), 800);
    return () => clearTimeout(t);
  }, [title, reserve, durationDays, bidIncrement, description, startDate, endDate]);

  const inputClass = marketplace
    ? 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#155EEF] focus:ring-2 focus:ring-blue-100'
    : 'mt-2 w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-white';
  const labelClass = marketplace ? 'text-sm font-semibold text-slate-800' : 'text-sm text-slate-400';
  const helpClass = marketplace ? 'mt-1.5 text-xs leading-5 text-slate-500' : 'mt-1 text-xs text-slate-500';
  const errorClass = marketplace ? 'mt-1.5 text-xs font-medium text-rose-700' : 'mt-1 text-sm text-rose-400';
  const sectionClass = marketplace ? 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5' : '';

  return (
    <div className={`space-y-4 ${marketplace ? 'text-slate-900' : ''}`}>
      {(initial?.productPrice !== undefined || initial?.categoryId !== undefined) && (
        <div className={`rounded-2xl border p-4 text-sm ${marketplace ? 'border-blue-100 bg-blue-50 text-slate-700' : 'border-blue-400/20 bg-blue-500/10 text-slate-300'}`}>
          {initial?.productPrice !== undefined ? <p>Product price: {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(String(initial.productPrice).replace(/[^\d.]/g, '')) || 0)}</p> : null}
          {initial?.categoryId !== undefined ? <p className="mt-1">Category: {initial.categoryId ?? 'Not available'}</p> : null}
        </div>
      )}
      <section className={sectionClass}>
        <h2 className={`mb-4 text-base font-bold ${marketplace ? 'text-slate-950' : 'text-white'}`}>Auction listing</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="auction-title" className={labelClass}>Auction title <span className="text-rose-600">*</span></label>
            <input id="auction-title" required placeholder="e.g. Vintage Camera Kit (Lot #12)" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} aria-invalid={Boolean(errors.title)} />
            <p className={helpClass}>Use a clear title that accurately describes your item.</p>
            {errors.title && <div className={errorClass}>{errors.title}</div>}
          </div>
          <div>
            <label htmlFor="auction-description" className={labelClass}>Description <span className="text-rose-600">*</span></label>
            <textarea id="auction-description" required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the item, its condition, and notable details" className={`${inputClass} min-h-28 resize-y`} aria-invalid={Boolean(errors.description)} />
            {errors.description && <div className={errorClass}>{errors.description}</div>}
          </div>
        </div>
      </section>
      <section className={sectionClass}>
        <h2 className={`mb-4 text-base font-bold ${marketplace ? 'text-slate-950' : 'text-white'}`}>Bidding settings</h2>
        <div className="space-y-4">
          <div>
            <label htmlFor="auction-reserve" className={labelClass}>Starting price / reserve <span className="text-rose-600">*</span></label>
            <input id="auction-reserve" required inputMode="decimal" placeholder="₹0" value={reserve} onChange={(e) => setReserve(e.target.value)} className={inputClass} aria-invalid={Boolean(errors.reserve)} />
            <p className={helpClass}>The opening price buyers will see.</p>
            {errors.reserve && <div className={errorClass}>{errors.reserve}</div>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="auction-duration" className={labelClass}>Duration (days)</label>
              <input id="auction-duration" type="number" min="1" value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))} className={inputClass} />
            </div>
            <div>
              <label htmlFor="auction-increment" className={labelClass}>Bid increment <span className="text-rose-600">*</span></label>
              <input id="auction-increment" required value={bidIncrement} onChange={(e) => setBidIncrement(e.target.value)} className={inputClass} aria-invalid={Boolean(errors.bidIncrement)} />
              {errors.bidIncrement && <div className={errorClass}>{errors.bidIncrement}</div>}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="auction-start-time" className={labelClass}>Start time <span className="text-rose-600">*</span></label>
              <input id="auction-start-time" type="datetime-local" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} aria-invalid={Boolean(errors.startAt)} />
              {errors.startAt && <div className={errorClass}>{errors.startAt}</div>}
            </div>
            <div>
              <label htmlFor="auction-end-time" className={labelClass}>End time <span className="text-rose-600">*</span></label>
              <input id="auction-end-time" type="datetime-local" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} aria-invalid={Boolean(errors.endDate)} />
              {errors.endDate && <div className={errorClass}>{errors.endDate}</div>}
            </div>
          </div>
        </div>
      </section>

      <div className={`rounded-2xl border p-4 text-sm ${marketplace ? 'border-blue-100 bg-blue-50 text-slate-700' : 'border-white/10 bg-white/5 text-slate-300'}`}>
        <div className={`font-semibold ${marketplace ? 'text-slate-950' : 'text-white'}`}>Listing summary</div>
        <div className="mt-2">{title || 'Untitled auction'} · Reserve {reserve || 'Not set'} · {durationDays} days</div>
      </div>

      <div className={marketplace ? 'text-xs text-slate-500' : 'text-sm text-slate-400'}>Form status: {autosaveStatus}</div>
    </div>
  );
};

export default AuctionForm;
