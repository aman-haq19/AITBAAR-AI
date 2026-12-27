import { useEffect, useState } from 'react';
import type { Lang } from '../i18n';
import { BrandLogo } from './BrandLogo';

const copy = {
  en: {
    boot: 'Opening investigation workspace',
    run: 'Checking claims',
    refresh: 'Loading results',
    tagline: 'Every claim deserves a fair investigation.',
    help: 'Comparing submitted receipts with merchant ledger records and versioned offer terms.',
    wait: 'Still waiting for the server response. Keep this tab open.',
    queue: 'Loading claim records and checking service availability.',
  },
  ur: {
    boot: 'تحقیقاتی ورک اسپیس کھل رہی ہے',
    run: 'دعووں کی جانچ جاری ہے',
    refresh: 'نتائج لوڈ ہو رہے ہیں',
    tagline: 'ہر دعویٰ منصفانہ تحقیق کا مستحق ہے۔',
    help: 'رسیدوں کا موازنہ دکاندار کے ریکارڈ اور آفر کی شرائط سے ہو رہا ہے۔',
    wait: 'سرور کے جواب کا انتظار ہے۔ یہ ٹیب کھلا رکھیں۔',
    queue: 'دعووں کا ریکارڈ لوڈ ہو رہا ہے اور سروس کی دستیابی چیک ہو رہی ہے۔',
  },
  ps: {
    boot: 'د څېړنې کاري پاڼه پرانیستل کېږي',
    run: 'د غوښتنو ارزونه روانه ده',
    refresh: 'پایلې راځي',
    tagline: 'هره دعوه عادلانه څېړنه مستحقه ده.',
    help: 'رسیدونه د پلورونکي له اسنادو او د وړاندیز له شرطونو سره پرتله کېږي.',
    wait: 'د سرور ځواب ته انتظار دی. دا پاڼه خلاصه پرېږدئ.',
    queue: 'د غوښتنو ریکارډ راځي او د خدمت حالت کتل کېږي.',
  },
};

export function Progress({
  lang,
  stage,
}: {
  lang: Lang;
  stage: 'boot' | 'run' | 'refresh';
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - start) / 1000)),
      1000
    );
    return () => window.clearInterval(timer);
  }, []);
  const t = copy[lang];

  return (
    <section
      className={'progress-card ' + (stage === 'boot' ? 'boot' : '')}
      role="status"
      aria-live="polite"
    >
      <div className="mark">
        <BrandLogo variant="loader" size={stage === 'boot' ? 46 : 34} tone="dark" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <strong className="truncate">{t[stage]}</strong>
          <time dir="ltr" aria-live="off" className="font-mono text-xs opacity-90">
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:
            {String(seconds % 60).padStart(2, '0')}
          </time>
        </div>
        <p>{seconds >= 25 ? t.wait : stage === 'run' ? t.help : stage === 'boot' ? t.tagline : t.queue}</p>
        <div className="track" aria-hidden="true" />
      </div>
    </section>
  );
}
