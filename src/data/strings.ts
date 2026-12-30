import { EnemyArchetypeId, WeaponId } from '../core/types';

/**
 * Direct, clean, zero-fluff Arabic localization (Brotato style).
 */
export const STRINGS = {
  meta: {
    title: 'سرب الأعماق',
    description: 'لعبة بقاء وموجات بأسلوب سريع وتعدد أسلحة.',
  },
  start: {
    title: 'سرب الأعماق',
    play: 'ابدأ',
    soundOn: 'الصوت: شغال',
    soundOff: 'الصوت: مكتوم',
    fullscreen: 'ملء الشاشة',
  },
  hud: {
    arenaAria: 'ساحة اللعب',
    statusAria: 'الحالة',
    level: (lvl: number) => `مستوى ${lvl}`,
    levelUpBoost: (lvl: number) => `مستوى ${lvl}! +صحة +ضرر +سرعة`,
    wave: (w: number) => `الموجة ${w}`,
    pauseAria: 'إيقاف مؤقت',
    muteAria: 'الصوت',
    fullscreenAria: 'ملء الشاشة',
    dashAria: 'اندفاع',
  },
  shop: {
    aria: 'اختيار سلاح أو ترقية',
    title: 'اختر سلاح أو ترقية',
    weaponsCount: (cur: number, max: number) => `الأسلحة ${cur}/${max}`,
    meleeTag: 'سلاح قريب',
    rangedTag: 'سلاح بعيد',
    upgradeTag: 'ترقية',
    tierLabel: (tier: number) => `مستوى ${tier}`,
    buy: (cost: number) => `اختيار (${cost})`,
    mergeBuy: (nextTier: number, cost: number) => `دمج ← مستوى ${nextTier} (${cost})`,
    bought: 'تم الاختيار',
    slotsFull: 'الأسلحة مكتملة',
    notEnough: (cost: number) => `تحتاج ${cost}`,
    reroll: (cost: number) => `تبديل (${cost})`,
    nextWave: (nextW: number) => `الموجة ${nextW}`,
    sellHint: (refund: number) => `بيع (+${refund})`,
  },
  pause: {
    aria: 'إيقاف مؤقت',
    title: 'إيقاف مؤقت',
    resume: 'متابعة',
    restart: 'إعادة',
  },
  gameOver: {
    aria: 'انتهت الجولة',
    title: 'انتهت الجولة',
    statWave: 'الموجة',
    statTime: 'الوقت',
    statKills: 'القتل',
    statLevel: 'المستوى',
    retry: 'إعادة',
  },
  portraitHint: 'اقلب الشاشة بالعرض للعب',
  enemies: {
    swarmer: 'خنفساء',
    charger: 'جعل مدرّع',
    spitter: 'حشرة سم',
    burrower: 'نملة الأنفاق',
    flyer: 'دبور الجمر',
    drone: 'الدرون المفخّخ',
  } as Record<EnemyArchetypeId, string>,
  weapons: {
    mushroom_spear: 'عصا فطرية',
    bone_scythe: 'منجل عظمي',
    fast_claw: 'مخلب سريع',
    ember_launcher: 'قاذف جمر',
    spine_shooter: 'رامي شوك',
    venom_wand: 'عصا سم',
  } as Record<WeaponId, string>,
} as const;
