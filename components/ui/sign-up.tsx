import React, { useEffect, useRef, useState } from 'react';
import '@/styles/account.css';

type GoogleIdentity = {
  initialize(options: {client_id: string; nonce:string; callback: (result:{credential:string})=>void}):void;
  renderButton(container:HTMLElement, options:Record<string,string>):void;
};
export function AuthComponent({clientId,onSignedIn}:{clientId:string;onSignedIn:()=>void}) {
  const button = useRef<HTMLDivElement>(null);
  const [status,setStatus] = useState('');
  useEffect(()=>{
    let active=true;
    const initialize=async ()=>{
      if (!active || !button.current) return;
      const identity=(window as Window & {google?:{accounts:{id:GoogleIdentity}}}).google?.accounts.id;
      if (!identity) return;
      const challenge=await fetch('/api/account/challenge',{method:'POST'});
      if (!challenge.ok || !active) throw new Error();
      const {nonce}=await challenge.json();
      if (!active) return;
      identity.initialize({client_id:clientId,nonce,callback:async ({credential})=>{
        try {
          setStatus('Signing in…');
          const response=await fetch('/api/account/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential})});
          if (!response.ok) throw new Error();
          if (active) onSignedIn();
        } catch { if(active) setStatus('Sign-in failed. Please try again.'); }
      }});
      button.current.replaceChildren();
      identity.renderButton(button.current,{type:'standard',shape:'pill',text:'continue_with',theme:'outline'});
    };
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=()=>{ initialize().catch(()=>{ if(active) setStatus('Sign-in is temporarily unavailable.'); }); };
    script.onerror=()=>setStatus('Google sign-in could not load. Check your connection and reopen this panel.');
    document.head.appendChild(script);
    return ()=>{active=false;script.remove()};
  },[clientId,onSignedIn]);
  return <section className="account-glass" aria-label="Google sign-in"><h2>Save your workspace</h2><p>Sign in to open your deadlines on another device.</p><div ref={button}/><p role="status">{status}</p></section>;
}
