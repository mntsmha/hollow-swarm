import { EnemyArchetypeId, UpgradeId } from '../core/types';

/**
 * Centralized Arabic localization for Hollow Swarm (سِرب الأعماق).
 * Concise, atmospheric Classical/Modern Standard Arabic tailored to a dark subterranean world.
 */
export const STRINGS = {
  meta: {
    title: 'سِرب الأعماق — صيد الكهوف المظلمة',
    description: 'سِرب الأعماق — لعبة بقاءٍ وموجاتٍ سوداوية في كهوف الحشرات المدرّعة.',
  },
  start: {
    kicker: 'ساحة الكهوف السفلية',
    title: 'سِرب الأعماق',
    tagline: 'اصمُد أمام موجات الحشرات المدرّعة، وانتزع آثار العظم بين كل غارة.',
    cta: 'ابدأ الصيد',
    controlMove: 'التحرك: WASD أو الإبهام الأيسر',
    controlDash: 'الاندفاع: SPACE أو اليمين',
    controlAim: 'تصويبٌ تلقائي نحو الأقرب',
  },
  hud: {
    arenaAria: 'ساحة معركة سرب الأعماق',
    statusAria: 'حالة القتال',
    masksAria: 'أقنعة الصحة العظمية',
    relicsAria: 'الآثار النشطة',
    xpAria: 'تقدّم الخبرة',
    killsTitle: 'الحشرات المصطادة',
    muteAria: 'كتم أو تشغيل الصوت',
    fullscreenAria: 'ملء الشاشة',
    pauseAria: 'إيقاف مؤقت',
    dashLabel: 'اندفاع',
    dashAria: 'اندفاع سريع',
    rankLabel: (level: number) => `رتبة ${level}`,
    waveShort: (wave: number) => `الموجة ${wave}`,
    waveBanner: (wave: number, subtitle: string) => `الموجة ${wave} — ${subtitle}`,
    waveCleared: (wave: number) => `انقشعت الموجة ${wave}`,
  },
  upgrade: {
    aria: 'اختيار أثر عظمي',
    subtitle: (clearedWave: number) =>
      `انقشعت الموجة ${clearedWave} — استعدّ للموجة ${clearedWave + 1}`,
    title: 'اختر أثراً عظميّاً',
    newRelic: 'أثرٌ جديد',
    nextRank: (rank: number) => `المستوى ${rank}`,
    pipTitle: (name: string, rank: number) => `${name} (المستوى ${rank})`,
  },
  pause: {
    aria: 'توقف اللعب مؤقتاً',
    kicker: 'توقّفَ الصيد',
    title: 'استراحةٌ في الكهف',
    resume: 'مواصلة الصيد',
    restart: 'إعادة الهبوط',
  },
  gameOver: {
    aria: 'نهاية الجولة',
    kicker: 'تَهشّمت القِشرة',
    title: 'ابتلعكَ السِّرب',
    statWave: 'الموجة',
    statSurvived: 'البقاء',
    statKills: 'الصيد',
    statRank: 'الرتبة',
    retry: 'عُد إلى الصيد',
  },
  portraitHint: 'أدِرْ الشاشة للوضع العرضي لتجربة الكهف الكاملة',
  enemies: {
    swarmer: 'قُراد الجُحور',
    charger: 'الجالوت المُقرَّن',
    spitter: 'نافثة السُّموم',
  } as Record<EnemyArchetypeId, string>,
  weapon: {
    chitinNeedle: 'مِنجل العَظْم',
  },
  waves: {
    subtitles: [
      'زحفُ الجُحور',
      'طليعةُ الجالوت',
      'طوقُ السُّموم',
      'كمينُ الكمّاشة',
      'حصارُ القُشور',
    ] as readonly string[],
    endlessSubtitle: (wave: number) => `هاويةُ الأعماق ${wave}`,
  },
  upgrades: {
    split_volley: {
      name: 'وابلُ الإِبَر',
      epithet: 'نِصالُ العَظْم',
      shortEffect: '+1 إبرة عظمية',
      description: (nextStack: number) =>
        `تُطلق إبرةً إضافيةً في قوسٍ مروحيٍّ حاد (${nextStack + 1} إبر بكل ضربة).`,
    },
    ember_wake: {
      name: 'أثَرُ الجَمْر',
      epithet: 'خُطى اللَّهَب',
      shortEffect: 'شقوقُ جمرٍ بالاندفاع',
      description: (nextStack: number) =>
        nextStack === 1
          ? 'يشقّ الاندفاعُ أرضَ الكهف بشقوق جمرٍ تُحرق كل حشرةٍ تعبرها.'
          : `يوسّع شقوقَ الجمر ويُضاعف مدةَ الاحتراق والضرر (+45%).`,
    },
    rapid_stinger: {
      name: 'لَسْعَةٌ خاطفة',
      epithet: 'وَتَرٌ مشدود',
      shortEffect: '+24% سرعة الضرب',
      description: (nextStack: number) =>
        `يرفع وتيرةَ الضربات +24% وسرعةَ الإبر +12% (الإجمالي +${nextStack * 24}%).`,
    },
    volatile_ichor: {
      name: 'عُصارةٌ مُنفجِرة',
      epithet: 'قشرةٌ متصدّعة',
      shortEffect: 'انفجارٌ عند القتل',
      description: (nextStack: number) =>
        nextStack === 1
          ? 'تتفجّر الحشراتُ المقتولة بعصارةٍ ضاغطةٍ تُمزّق السرب المجاور.'
          : 'يوسّع نطاق الانفجار ويُضاعف ضررَ السلسلة المتفجّرة.',
    },
    abyssal_pull: {
      name: 'جَذْبُ الهاوية',
      epithet: 'حَجَرُ الجَذْب',
      shortEffect: '+55% مدى الجَذْب',
      description: (nextStack: number) =>
        `يمدّ مدى جذبِ الشظايا +55% ويمنح +15% خبرةً إضافية (المستوى ${nextStack}).`,
    },
    carapace_surge: {
      name: 'دِرْعُ القَشْرة',
      epithet: 'قشرةٌ مُصلّبة',
      shortEffect: '+1 قناع و+14% سرعة',
      description: () =>
        'يُضيف قناعَ صحةٍ جديداً ويُرمّم قشرتك، مع +14% سرعة واندفاع أسرع.',
    },
    piercing_fang: {
      name: 'النّابُ الثّاقب',
      epithet: 'نصلٌ مُسنّن',
      shortEffect: '+1 اختراق و+12% ضرر',
      description: (nextStack: number) =>
        `تخترق الإبرُ حشرةً إضافية (${nextStack} اختراق) مع +12% ضررٍ أساسي.`,
    },
    orbital_wisps: {
      name: 'مناجلُ المَدار',
      epithet: 'نصالٌ دائرة',
      shortEffect: '+1 منجلٌ دوّار',
      description: (nextStack: number) =>
        nextStack === 1
          ? 'يدور منجلٌ عظميٌّ حولك ليحصدَ كل حشرةٍ تقترب منك.'
          : `يُضيف منجلاً جديداً (${nextStack} مناجل) بدورانٍ أسرع وحصدٍ أقوى.`,
    },
  } as Record<
    UpgradeId,
    {
      name: string;
      epithet: string;
      shortEffect: string;
      description: (nextStack: number) => string;
    }
  >,
} as const;
