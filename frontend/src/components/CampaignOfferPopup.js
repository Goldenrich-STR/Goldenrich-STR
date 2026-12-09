import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { campaignAPI } from '../services/campaignAPI';
import { getImageUrl } from '../services/api';
import { isChristmasSeason, SnowFall } from './ChristmasTheme';
import './CampaignOfferPopup.css';
export const offerDates = c => `${new Date(c.start_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})} – ${new Date(c.end_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}`;
export default function CampaignOfferPopup() {
  const [campaign, setCampaign] = useState(null);
  // The login/signup sheet opens over the landing page; the offer popup must stay out of its way.
  // (useLocation reports the background route here, so read the real URL.)
  const pathname = typeof window === 'undefined' ? '' : window.location.pathname;
  const onAuthRoute = /^\/(login|register|host\/register|admin\/login|md\/login)/.test(pathname);
  const dialog = useRef(null);
  const dismiss = useCallback(() => {
    if (campaign) { try { sessionStorage.setItem('offer:'+JSON.stringify(campaign), 'seen'); } catch {} }
    setCampaign(null);
  }, [campaign]);
  useEffect(()=>{
    if (onAuthRoute) return undefined;
    let mounted=true;
    campaignAPI.publicList().then(items=>{
      if (!mounted) return;
      const available=items.find(c=>{try{return !sessionStorage.getItem('offer:'+JSON.stringify(c));}catch{return true;}});
      if(available) setCampaign(available);
    }).catch(()=>{});
    return ()=>{mounted=false;};
  },[onAuthRoute]);
  useEffect(()=>{
    if(!campaign || onAuthRoute) return;
    const previous=document.activeElement, overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';dialog.current?.querySelector('button')?.focus();
    const key=e=>{
      if(e.key==='Escape'){e.preventDefault();dismiss();}
      if(e.key==='Tab'){
        const nodes=dialog.current?.querySelectorAll('button,a[href]');if(!nodes?.length)return;
        const first=nodes[0],last=nodes[nodes.length-1];
        if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key);
    return ()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus?.();};
  },[campaign, dismiss, onAuthRoute]);
  useEffect(() => {
    if (!campaign || !dialog.current) return;
    const panel = dialog.current;
    let stopped = false;
    const fit = () => {
      if (stopped) return;
      const viewport = window.visualViewport;
      const height = viewport?.height || window.innerHeight;
      const width = viewport?.width || window.innerWidth;
      const availableHeight = Math.max(1, height - 24);
      const availableWidth = Math.max(1, width - 24);
      const scale = Math.min(1, availableHeight / Math.max(1, panel.offsetHeight), availableWidth / Math.max(1, panel.offsetWidth));
      // Responsive layout handles normal screens. Scaling is a last resort for
      // unusually short viewports, enlarged text or long configured names.
      panel.style.transform = `scale(${scale})`;
    };
    fit();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    observer?.observe(panel);
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    document.fonts?.ready?.then(fit);
    return () => {
      stopped = true;
      observer?.disconnect();
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    };
  }, [campaign]);
  if(!campaign || onAuthRoute)return null;
  const rawImage = campaign.properties?.flatMap(p => p.images || []).map(image => typeof image === 'string' ? image : image?.url || image?.image_url).find(Boolean);
  const fallbackImage = '/videos/Discover our collection/Villas/Bellissimo Villa4 (1).jpg';
  const isXmasOffer = /christmas|xmas/i.test(campaign.name || '');
  const photo = getImageUrl(rawImage) || fallbackImage;
  return <div className="campaign-offer-overlay fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/40 backdrop-blur-sm" onClick={dismiss}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="campaign-offer-title" className="campaign-offer-dialog relative w-full max-w-lg" onClick={e=>e.stopPropagation()}>
      <button type="button" aria-label="Close offer" onClick={dismiss} className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-2xl text-slate-800 shadow">×</button>
      <div className="campaign-offer-photo relative">
        <div className="relative h-full overflow-hidden rounded-[16px]">
          <img src={photo} alt={rawImage ? 'A property included in this offer' : 'A featured X-Space360 villa'} className="campaign-offer-image w-full object-cover" onError={e=>{if(e.currentTarget.getAttribute('src')!==fallbackImage)e.currentTarget.src=fallbackImage;}} />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
          {isXmasOffer && isChristmasSeason() && <SnowFall count={26} />}
        </div>
      </div>
      <div className="campaign-offer-body text-center">
        <p className="campaign-offer-eyebrow">Limited time offer</p>
        <div className="campaign-offer-discount"><span>{campaign.discount_percent}% OFF</span></div>
        <h2 id="campaign-offer-title" className="campaign-offer-name break-words font-serif font-semibold leading-tight">{campaign.name}</h2>
        <p className="campaign-offer-dates-label">Event Dates</p>
        <p className="campaign-offer-dates">{offerDates(campaign)}</p>
        <Link to={'/offers/'+encodeURIComponent(campaign.campaign_id)+'/terms'} onClick={dismiss} className="campaign-offer-terms inline-block text-xs underline underline-offset-4">Terms & conditions</Link>
        <Link to={'/offers/'+encodeURIComponent(campaign.campaign_id)} onClick={dismiss} className="campaign-offer-explore block rounded-xl px-5 font-bold text-white transition">Explore properties</Link>
      </div>
    </section>
  </div>;
}
