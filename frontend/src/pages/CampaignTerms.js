import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { campaignAPI } from '../services/campaignAPI';
import { offerDates } from '../components/CampaignOfferPopup';
export default function CampaignTerms() {
  const { campaignId } = useParams();
  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let mounted = true;
    setLoading(true); setError(false);
    campaignAPI.publicList().then(items => { if (mounted) setCampaign(items.find(c => c.campaign_id === campaignId) || null); })
      .catch(() => { if (mounted) setError(true); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [campaignId]);
  return <main className="min-h-screen bg-[#faf9f4] px-5 py-10 sm:py-16">
    <article className="mx-auto max-w-3xl rounded-3xl border border-[#e5e7dc] bg-white p-6 shadow-sm sm:p-10">
      <Link to="/" className="text-sm font-bold text-[#285446]">← X-Space360 Home</Link>
      {loading ? <p role="status" className="mt-8">Loading offer terms...</p> : error ? <p role="alert" className="mt-8">Could not load these terms. Please refresh.</p> : !campaign ? <p className="mt-8">This offer has ended or is currently unavailable.</p> : <>
        <p className="mt-8 text-xs font-bold uppercase tracking-widest text-[#687965]">Offer terms & conditions</p>
        <h1 className="mt-3 break-words font-serif text-3xl text-[#24483d] sm:text-4xl">{campaign.name}</h1>
        <div className="my-6 rounded-2xl bg-[#f0f4e9] p-4 text-[#354b42]"><p className="font-bold">{campaign.discount_percent}% off</p><p className="mt-1 text-sm">Event Dates: {offerDates(campaign)}</p></div>
        <div className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-700">{campaign.terms}</div>
        <Link to={'/offers/'+encodeURIComponent(campaign.campaign_id)} className="mt-8 inline-block rounded-xl bg-[#285446] px-6 py-3 font-bold text-white">Explore properties</Link>
      </>}
    </article>
  </main>;
}
