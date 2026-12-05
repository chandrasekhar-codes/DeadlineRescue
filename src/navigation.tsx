import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {LiquidNavbar,NimbusIcons,type LiquidNavItem} from '@/components/ui/liquid-glass-navbar';
import '@/styles/interface-glass.css';
import '@/styles/clean-layout.css';
import '@/styles/card-hover.css';
import '@/styles/workspace-layout.css';
import '@/styles/controls-motion.css';
import '@/styles/vibrant-theme.css';
import {AuthComponent} from '@/components/ui/sign-up';
const pages=['dashboard','tasks','calendar','capture','resources','insights','settings'];
const icon=(body:React.ReactNode)=><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>;
const items:LiquidNavItem[]=[{label:'Home',icon:NimbusIcons.home,fx:'glow'},{label:'Deadlines',icon:icon(<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 13 2 2 5-5M9 3h6"/></>),fx:'pop'},{label:'Calendar',icon:icon(<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></>),fx:'pop'},{label:'Capture',icon:NimbusIcons.plane,fx:'pop'},{label:'Resources',icon:icon(<><path d="M6 3h12v18l-6-4-6 4Z"/></>),fx:'pop'},{label:'Insights',icon:icon(<><path d="M4 20V4m0 16h16M8 16v-4m4 4V8m4 8V5"/></>),fx:'pop'},{label:'Settings',icon:icon(<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>),fx:'pop'}];
function Navigation(){const [page,setPage]=React.useState(document.body.dataset.page||'dashboard');const [tone,setTone]=React.useState<'light'|'dark'>(document.body.dataset.ambient==='night'?'dark':'light');React.useEffect(()=>{document.body.classList.add('liquid-nav-ready');const observer=new MutationObserver(()=>{setPage(document.body.dataset.page||'dashboard');setTone(document.body.dataset.ambient==='night'?'dark':'light')});observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-ambient']});return()=>{observer.disconnect();document.body.classList.remove('liquid-nav-ready')}},[]);return <LiquidNavbar items={items} active={Math.max(0,pages.indexOf(page))} tone={tone} sound={false} compact={false} onChange={index=>document.dispatchEvent(new CustomEvent('deadline:navigate',{detail:pages[index]}))}/>}
const mount=document.getElementById('liquidNavRoot');if(mount)createRoot(mount).render(<Navigation/>);

const accountMount = document.getElementById('accountRoot');
if (accountMount) {
  const authRoot = createRoot(accountMount);
  const signedIn = () => document.dispatchEvent(new Event('deadline:account-login'));
  let renderedPhase: string | undefined;
  let request: AbortController | undefined;

  async function renderEntry() {
    const phase = document.body.dataset.entry;
    if (renderedPhase === phase) return;
    renderedPhase = phase;
    request?.abort();
    if (phase !== 'sign-in') {
      authRoot.render(null);
      return;
    }

    const controller = new AbortController();
    request = controller;
    authRoot.render(<p role="status">Connecting to Google…</p>);
    const timer = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/api/account/config', {signal: controller.signal});
      if (!response.ok) throw new Error('Configuration unavailable');
      const {clientId} = await response.json();
      if (request === controller && renderedPhase === phase) {
        authRoot.render(<AuthComponent clientId={clientId} onSignedIn={signedIn}/>);
      }
    } catch {
      if (request === controller && renderedPhase === phase) {
        authRoot.render(<><p role="alert">Google sign-in is temporarily unavailable.</p><button className="btn secondary" onClick={() => { renderedPhase = undefined; void renderEntry(); }}>Try again</button></>);
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  const entryObserver = new MutationObserver(() => void renderEntry());
  entryObserver.observe(document.body, {attributes: true, attributeFilter: ['data-entry']});
  void renderEntry();
}
