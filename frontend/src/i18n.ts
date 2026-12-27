export type Lang = 'en' | 'ur' | 'ps';

export interface Translations {
  brandSubtitle: string;
  syntheticDemo: string;
  investigateBtn: string;
  investigating: string;
  resetSession: string;
  exportReport: string;
  scanReceipt: string;
  navQueue: string;
  navReview: string;
  navGroups: string;
  navAudit: string;
  statInvestigated: string;
  statClear: string;
  statReview: string;
  statNeedsEv: string;
  statIneligible: string;
  statReuseGroups: string;
  searchPlaceholder: string;
  filterAll: string;
  filterReview: string;
  filterClear: string;
  filterNeedsEv: string;
  filterIneligible: string;
  filterFamily: string;
  sidebarNoticeTitle: string;
  sidebarNoticeBody: string;
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  en: {
    brandSubtitle: 'Fair Claim Investigation',
    syntheticDemo: 'Synthetic Demo · 30 Mock Claims',
    investigateBtn: 'Investigate 30 claims',
    investigating: 'Investigating...',
    resetSession: 'Reset Session',
    exportReport: 'Export Report',
    scanReceipt: 'Scan Receipt',
    navQueue: 'Claim Queue',
    navReview: 'Review Center',
    navGroups: 'Linked Groups',
    navAudit: 'Tool Activity',
    statInvestigated: 'Investigated',
    statClear: 'Clear',
    statReview: 'Human Review',
    statNeedsEv: 'Needs Evidence',
    statIneligible: 'Ineligible',
    statReuseGroups: 'Reuse Groups',
    searchPlaceholder: 'Search claim, account, merchant, TXN...',
    filterAll: 'All',
    filterReview: 'Review',
    filterClear: 'Clear',
    filterNeedsEv: 'Needs Ev.',
    filterIneligible: 'Ineligible',
    filterFamily: 'Family',
    sidebarNoticeTitle: 'Synthetic Demo',
    sidebarNoticeBody:
      'Every claim deserves a fair investigation. No real payouts, messages, or personal data.',
  },
  ur: {
    brandSubtitle: 'منصفانہ دعویٰ تحقیقات',
    syntheticDemo: 'مصنوعی ڈیمو · 30 فرضی دعوے',
    investigateBtn: '30 دعووں کی تحقیق کریں',
    investigating: 'تحقیق جاری ہے...',
    resetSession: 'سیشن ری سیٹ کریں',
    exportReport: 'رپورٹ ڈاؤن لوڈ',
    scanReceipt: 'رسید اسکین کریں',
    navQueue: 'دعووں کی قطار',
    navReview: 'جائزہ مرکز',
    navGroups: 'منسلک گروپس',
    navAudit: 'ٹول سرگرمی',
    statInvestigated: 'تحقیق شدہ',
    statClear: 'منظور / صاف',
    statReview: 'انسانی جائزہ',
    statNeedsEv: 'مزید ثبوت درکار',
    statIneligible: 'نااہل',
    statReuseGroups: 'دوبارہ استعمال گروپس',
    searchPlaceholder: 'دعویٰ، اکاؤنٹ، دکان یا TXN تلاش کریں...',
    filterAll: 'سب',
    filterReview: 'جائزہ',
    filterClear: 'صاف',
    filterNeedsEv: 'ثبوت درکار',
    filterIneligible: 'نااہل',
    filterFamily: 'خاندان',
    sidebarNoticeTitle: 'مصنوعی ڈیمو',
    sidebarNoticeBody:
      'ہر دعویٰ منصفانہ تحقیق کا مستحق ہے۔ اس ڈیمو میں کوئی حقیقی ادائیگی یا ذاتی ڈیٹا شامل نہیں ہے۔',
  },
  ps: {
    brandSubtitle: 'عادلانه د دعوې څېړنه',
    syntheticDemo: 'مصنوعي ډیمو · 30 فرضي دعوې',
    investigateBtn: 'د 30 دعوو څېړنه وکړئ',
    investigating: 'څېړنه روانه ده...',
    resetSession: 'سیشن بیا پیل کړئ',
    exportReport: 'راپور ډاونلوډ',
    scanReceipt: 'رسید سکین کړئ',
    navQueue: 'د دعوو لست',
    navReview: 'د بیاکتنې مرکز',
    navGroups: 'تړلي ګروپونه',
    navAudit: 'د وسیلو فعالیت',
    statInvestigated: 'څېړل شوي',
    statClear: 'پاک / تایید',
    statReview: 'انساني بیاکتنه',
    statNeedsEv: 'نور شواهد',
    statIneligible: 'ناوړه / بې صلاحیته',
    statReuseGroups: 'بیا کارول شوي ګروپونه',
    searchPlaceholder: 'دعوه، حساب، پلورنځی یا TXN ولټوئ...',
    filterAll: 'ټول',
    filterReview: 'بیاکتنه',
    filterClear: 'پاک',
    filterNeedsEv: 'شواهد',
    filterIneligible: 'ناوړه',
    filterFamily: 'کورنۍ',
    sidebarNoticeTitle: 'مصنوعي ډیمو',
    sidebarNoticeBody:
      'هره دعوه عادلانه څېړنه مستحقه ده. پدې ډیمو کې هیڅ اصلي تادیه یا شخصي معلومات نشته.',
  },
};

export function isRtl(lang: Lang): boolean {
  return lang === 'ur' || lang === 'ps';
}
