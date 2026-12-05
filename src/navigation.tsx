import * as React from 'react';
import {createRoot} from 'react-dom/client';
import {LiquidNavbar,NimbusIcons,type LiquidNavItem} from '@/components/ui/liquid-glass-navbar';
import '@/styles/interface-glass.css';
import '@/styles/clean-layout.css';
const pages=['dashboard','tasks','calendar','capture','resources','insights','settings'];
const icon=(body:React.ReactNode)=><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>;
const items:LiquidNavItem[]=[{label:'Home',icon:NimbusIcons.home,fx:'glow'},{label:'Deadlines',icon:icon(<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="m8 13 2 2 5-5M9 3h6"/></>),fx:'pop'},{label:'Calendar',icon:icon(<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></>),fx:'pop'},{label:'Capture',icon:NimbusIcons.plane,fx:'pop'},{label:'Resources',icon:icon(<><path d="M6 3h12v18l-6-4-6 4Z"/></>),fx:'pop'},{label:'Insights',icon:icon(<><path d="M4 20V4m0 16h16M8 16v-4m4 4V8m4 8V5"/></>),fx:'pop'},{label:'Settings',icon:icon(<><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>),fx:'pop'}];
function Navigation(){const [page,setPage]=React.useState(document.body.dataset.page||'dashboard');const [tone,setTone]=React.useState<'light'|'dark'>(document.body.dataset.ambient==='night'?'dark':'light');React.useEffect(()=>{document.body.classList.add('liquid-nav-ready');const observer=new MutationObserver(()=>{setPage(document.body.dataset.page||'dashboard');setTone(document.body.dataset.ambient==='night'?'dark':'light')});observer.observe(document.body,{attributes:true,attributeFilter:['data-page','data-ambient']});return()=>{observer.disconnect();document.body.classList.remove('liquid-nav-ready')}},[]);return <LiquidNavbar items={items} active={Math.max(0,pages.indexOf(page))} tone={tone} sound={false} compact={false} onChange={index=>document.dispatchEvent(new CustomEvent('deadline:navigate',{detail:pages[index]}))}/>}
const mount=document.getElementById('liquidNavRoot');if(mount)createRoot(mount).render(<Navigation/>);

import {AuthComponent} from '@/components/ui/sign-up';

const accountDialog = document.querySelector<HTMLDialogElement>('#accountDialog');
if (accountDialog) {
  const authRoot = createRoot(accountDialog.querySelector('#accountRoot')!);
  const signedIn = () => {
    accountDialog.close();
    document.dispatchEvent(new Event('deadline:account-login'));
  };
  accountDialog.addEventListener('close', () => authRoot.render(null));
  document.addEventListener('deadline:account-open', async () => {
    accountDialog.showModal();
    authRoot.render(<p role="status">Loading Google sign-in…</p>);
    try {
      const response = await fetch('/api/account/config');
      if (!response.ok) throw new Error();
      const {clientId} = await response.json();
      if (accountDialog.open) authRoot.render(<AuthComponent clientId={clientId} onSignedIn={signedIn}/>);
    } catch {
      if (accountDialog.open) authRoot.render(<p role="alert">Google sign-in is temporarily unavailable.</p>);
    }
  });
}
