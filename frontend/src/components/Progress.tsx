import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { Lang } from '../i18n';

const copy = {
  en: { boot:'Opening your workspace', run:'Checking claims', refresh:'Loading results', help:'Comparing receipts with merchant records and offer terms.', wait:'Still waiting for the server. Keep this tab open.', queue:'Loading claims and recent activity.' },
  ur: { boot:'ورک اسپیس کھل رہی ہے', run:'دعووں کی جانچ جاری ہے', refresh:'نتائج لوڈ ہو رہے ہیں', help:'رسیدوں کا موازنہ دکاندار کے ریکارڈ اور آفر کی شرائط سے ہو رہا ہے۔', wait:'سرور کے جواب کا انتظار ہے۔ یہ ٹیب کھلا رکھیں۔', queue:'دعوے اور حالیہ سرگرمیاں لوڈ ہو رہی ہیں۔' },
  ps: { boot:'کاري پاڼه پرانیستل کېږي', run:'د غوښتنو ارزونه روانه ده', refresh:'پایلې راځي', help:'رسیدونه د پلورونکي له اسنادو او د وړاندیز له شرطونو سره پرتله کېږي.', wait:'د سرور ځواب ته انتظار دی. دا پاڼه خلاصه پرېږدئ.', queue:'غوښتنې او وروستي فعالیتونه راځي.' }
};

export function Progress({lang, stage}: {lang: Lang; stage: 'boot'|'run'|'refresh'}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((performance.now()-start)/1000)),1000);
    return () => window.clearInterval(timer);
  }, []);
  const t = copy[lang];
  return <section className={'progress-card '+(stage==='boot'?'boot':'')} role="status">
    <div className="mark"><ShieldCheck size={26} aria-hidden="true"/></div>
    <div className="flex-1">
      <div className="flex items-center justify-between gap-3">
        <strong>{t[stage]}</strong>
        <time dir="ltr" aria-live="off" className="font-mono text-xs">{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</time>
      </div>
      <p>{seconds>=25?t.wait:stage==='run'?t.help:t.queue}</p>
      <div className="track" aria-hidden="true"/>
    </div>
  </section>;
}
