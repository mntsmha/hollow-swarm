import {
  EnemyArchetypeId,
  HeroId,
  Language,
  MetaUpgradeId,
  StatLine,
  UpgradeId,
  WeaponId,
} from '../core/types';

export interface HeroStrings {
  name: string;
  shortName: string;
  tagline: string;
  perks: readonly StatLine[];
}

export interface MetaUpgradeStrings {
  name: string;
  effect: (level: number, maxLevel: number) => string;
  nextDelta: string;
}

export interface TranslationBundle {
  meta: {
    title: string;
    description: string;
    kicker: string;
  };
  start: {
    title: string;
    play: string;
    coop: string;
    upgrades: string;
    settings: string;
    fullscreen: string;
  };
  settings: {
    title: string;
    language: string;
    langAr: string;
    langEn: string;
    musicVolume: string;
    sfxVolume: string;
    joystickMode: string;
    joystickFree: string;
    joystickFixed: string;
    touchSize: string;
    touchNormal: string;
    touchLarge: string;
    screenShake: string;
    vibration: string;
    damageNumbers: string;
    showFps: string;
    on: string;
    off: string;
    close: string;
  };
  metaShop: {
    title: string;
    balanceLabel: string;
    sporesUnit: string;
    levelTag: (cur: number, max: number) => string;
    upgradeBtn: (cost: number) => string;
    maxed: string;
    notEnough: (cost: number) => string;
    back: string;
  };
  loadout: {
    title: string;
    chooseHero: string;
    chooseWeapon: string;
    startRun: string;
    back: string;
    locked: string;
    unlockBtn: (cost: number) => string;
    select: string;
    selected: string;
    p1Label: string;
    p2Label: string;
    friendPick: string;
  };
  coop: {
    title: string;
    createRoom: string;
    joinRoom: string;
    roomCodeLabel: string;
    enterCodeLabel: string;
    copy: string;
    copied: string;
    codePlaceholder: string;
    joinBtn: string;
    startRun: string;
    back: string;
    creating: string;
    waitingFriend: string;
    connectedHost: string;
    connecting: string;
    connectedGuest: string;
    invalidCode: string;
    connectError: string;
    disconnectTitle: string;
    continueSolo: string;
    backToMenu: string;
    teammateLabel: string;
    downedTag: string;
    revivingHint: string;
  };
  hud: {
    arenaAria: string;
    statusAria: string;
    level: (lvl: number) => string;
    wave: (w: number) => string;
    bossWaveTag: string;
    bossName: string;
    bossTierLabel: (tier: number) => string;
    pauseAria: string;
    muteAria: string;
    fullscreenAria: string;
    dashAria: string;
    shardsTitle: string;
    killsTitle: string;
    reviveSaved: string;
    bossChestToast: (shards: number, spores: number) => string;
  };
  shop: {
    aria: string;
    title: string;
    weaponsCount: (cur: number, max: number) => string;
    meleeTag: string;
    rangedTag: string;
    upgradeTag: string;
    tierLabel: (tier: number) => string;
    buy: (cost: number) => string;
    mergeBuy: (nextTier: number, cost: number) => string;
    bought: string;
    slotsFull: string;
    notEnough: (cost: number) => string;
    reroll: (cost: number) => string;
    nextWave: (nextW: number) => string;
    bossNextWave: (nextW: number) => string;
    ready: string;
    readyWaiting: string;
    friendReady: string;
    sellHint: (refund: number) => string;
  };
  pause: {
    aria: string;
    title: string;
    resume: string;
    settings: string;
    restart: string;
    mainMenu: string;
    confirmTitle: string;
    confirmSoloBody: string;
    confirmCoopBody: string;
    confirmLeave: string;
    confirmCancel: string;
  };
  gameOver: {
    aria: string;
    title: string;
    statWave: string;
    statTime: string;
    statKills: string;
    statLevel: string;
    sporesEarned: string;
    sporesTotal: string;
    bossesDefeated: string;
    retry: string;
    backToMenu: string;
    waitingHostRestart: string;
  };
  powerups: {
    stealth: string;
    clone: string;
    shield: string;
    mega_bomb: string;
  };
  portraitHint: string;
  enemies: Record<EnemyArchetypeId, string>;
  elites: {
    shielded: string;
    splitter: string;
    sniper: string;
  };
  layouts: {
    open: string;
    pillars: string;
    cross: string;
    pits: string;
  };
  biomes: {
    fungal: string;
    ember: string;
    venom: string;
  };
  weapons: Record<WeaponId, string>;
  weaponStats: {
    damage: (n: number) => string;
    cooldown: (s: number) => string;
    range: (r: number) => string;
    thrust: string;
    sweep: string;
    slash: string;
    ember: string;
    venom: string;
    spine: string;
  };
  upgrades: Record<UpgradeId, { name: string; stats: readonly StatLine[] }>;
  heroes: Record<HeroId, HeroStrings>;
  metaUpgrades: Record<MetaUpgradeId, MetaUpgradeStrings>;
}

const AR: TranslationBundle = {
  meta: {
    title: 'سرب الأعماق',
    description: 'لعبة بقاء وموجات سريعة في الأعماق الفطرية.',
    kicker: 'الأعماق الفطرية',
  },
  start: {
    title: 'سرب الأعماق',
    play: 'ابدأ اللعب',
    coop: 'لعب ثنائي',
    upgrades: 'التطوير الدائم',
    settings: 'الإعدادات',
    fullscreen: 'ملء الشاشة',
  },
  settings: {
    title: 'الإعدادات',
    language: 'اللغة',
    langAr: 'العربية',
    langEn: 'English',
    musicVolume: 'الموسيقى',
    sfxVolume: 'المؤثرات',
    joystickMode: 'وضع الجوي ستيك',
    joystickFree: 'حر',
    joystickFixed: 'ثابت',
    touchSize: 'حجم أزرار التاتش',
    touchNormal: 'عادي',
    touchLarge: 'كبير',
    screenShake: 'اهتزاز الشاشة',
    vibration: 'اهتزاز الموبايل',
    damageNumbers: 'أرقام الدمج',
    showFps: 'عداد FPS',
    on: 'تشغيل',
    off: 'إيقاف',
    close: 'حفظ ورجوع',
  },
  metaShop: {
    title: 'التطوير الدائم',
    balanceLabel: 'الأبواغ الذهبية',
    sporesUnit: 'بوغة',
    levelTag: (cur, max) => `مستوى ${cur}/${max}`,
    upgradeBtn: (cost) => `ترقية (${cost})`,
    maxed: 'مكتمل',
    notEnough: (cost) => `تحتاج ${cost}`,
    back: 'رجوع',
  },
  loadout: {
    title: 'تجهيز الجولة',
    chooseHero: 'اختر البطل الفطري',
    chooseWeapon: 'اختر سلاح البداية',
    startRun: 'ابدأ الجولة',
    back: 'رجوع',
    locked: 'مغلق',
    unlockBtn: (cost) => `فتح (${cost})`,
    select: 'اختيار',
    selected: 'مختار',
    p1Label: 'لاعب 1',
    p2Label: 'لاعب 2',
    friendPick: 'اختيار صديقك',
  },
  coop: {
    title: 'لعب ثنائي',
    createRoom: 'إنشاء غرفة',
    joinRoom: 'انضمام لغرفة',
    roomCodeLabel: 'كود الغرفة',
    enterCodeLabel: 'أدخل كود الغرفة',
    copy: 'نسخ',
    copied: 'تم النسخ!',
    codePlaceholder: 'ABCD',
    joinBtn: 'انضمام',
    startRun: 'ابدأ الجولة',
    back: 'رجوع',
    creating: 'جاري إنشاء الغرفة...',
    waitingFriend: 'في انتظار الصديق...',
    connectedHost: 'متصل! اختر بطلك وابدأ',
    connecting: 'جاري الاتصال...',
    connectedGuest: 'متصل! اختر بطلك وبانتظار المضيف...',
    invalidCode: 'اكتب كود من 4 حروف أو أرقام',
    connectError: 'تعذّر الاتصال بالغرفة، تأكد من الكود',
    disconnectTitle: 'انقطع الاتصال بالصديق',
    continueSolo: 'إكمال فردي',
    backToMenu: 'القائمة الرئيسية',
    teammateLabel: 'زميلك',
    downedTag: 'ساقط!',
    revivingHint: 'إنعاش...',
  },
  hud: {
    arenaAria: 'ساحة اللعب',
    statusAria: 'الحالة',
    level: (lvl) => `مستوى ${lvl}`,
    wave: (w) => `الموجة ${w}`,
    bossWaveTag: 'زعيم',
    bossName: 'ملكة الخنافس المدرّعة',
    bossTierLabel: (tier) => (tier > 1 ? `ملكة الخنافس المدرّعة ×${tier}` : 'ملكة الخنافس المدرّعة'),
    pauseAria: 'إيقاف مؤقت',
    muteAria: 'الصوت',
    fullscreenAria: 'ملء الشاشة',
    dashAria: 'اندفاع',
    shardsTitle: 'الشظايا',
    killsTitle: 'القتل',
    reviveSaved: 'إحياء!',
    bossChestToast: (shards, spores) => `+${shards} شظايا  +${spores} أبواغ`,
  },
  shop: {
    aria: 'اختيار سلاح أو ترقية',
    title: 'متجر الأعماق',
    weaponsCount: (cur, max) => `الأسلحة ${cur}/${max}`,
    meleeTag: 'سلاح قريب',
    rangedTag: 'سلاح بعيد',
    upgradeTag: 'ترقية',
    tierLabel: (tier) => `مستوى ${tier}`,
    buy: (cost) => `اختيار (${cost})`,
    mergeBuy: (nextTier, cost) => `دمج ← مستوى ${nextTier} (${cost})`,
    bought: 'تم الاختيار',
    slotsFull: 'الأسلحة مكتملة',
    notEnough: (cost) => `تحتاج ${cost}`,
    reroll: (cost) => `تبديل (${cost})`,
    nextWave: (nextW) => `الموجة ${nextW}`,
    bossNextWave: (nextW) => `موجة الزعيم ${nextW}`,
    ready: 'جاهز',
    readyWaiting: 'جاهز — بانتظار الصديق...',
    friendReady: 'الصديق جاهز!',
    sellHint: (refund) => `بيع (+${refund})`,
  },
  pause: {
    aria: 'إيقاف مؤقت',
    title: 'إيقاف مؤقت',
    resume: 'متابعة',
    settings: 'الإعدادات',
    restart: 'إعادة الجولة',
    mainMenu: 'القائمة الرئيسية',
    confirmTitle: 'الرجوع للقائمة الرئيسية؟',
    confirmSoloBody: 'ستنتهي الجولة الحالية ويفقد تقدمك داخلها.',
    confirmCoopBody: 'سيتم قطع الاتصال بالغرفة والعودة للقائمة الرئيسية.',
    confirmLeave: 'خروج',
    confirmCancel: 'إلغاء',
  },
  gameOver: {
    aria: 'انتهت الجولة',
    title: 'انتهت الجولة',
    statWave: 'الموجة',
    statTime: 'الوقت',
    statKills: 'القتل',
    statLevel: 'المستوى',
    sporesEarned: 'الأبواغ الذهبية المكتسبة',
    sporesTotal: 'الرصيد الإجمالي',
    bossesDefeated: 'الزعماء المهزومون',
    retry: 'إعادة اللعب',
    backToMenu: 'القائمة الرئيسية',
    waitingHostRestart: 'في انتظار المضيف...',
  },
  powerups: {
    stealth: 'تخفي',
    clone: 'نسخة قتالية',
    shield: 'درع واقي',
    mega_bomb: 'قنبلة انفجارية',
  },
  portraitHint: 'اقلب الشاشة بالعرض للعب',
  enemies: {
    swarmer: 'خنفساء',
    charger: 'جعل مدرّع',
    spitter: 'حشرة سم',
    burrower: 'نملة الأنفاق',
    flyer: 'دبور الجمر',
    drone: 'الدرون المفخّخ',
    boss_brood_queen: 'ملكة الخنافس المدرّعة',
  },
  elites: {
    shielded: 'نخبة مدرّعة',
    splitter: 'نخبة منقسمة',
    sniper: 'نخبة قنّاصة',
  },
  layouts: {
    open: 'ساحة مفتوحة',
    pillars: 'ساحة الأعمدة',
    cross: 'ممر الصليب',
    pits: 'الحُفر الخطرة',
  },
  biomes: {
    fungal: 'الأعماق الفطرية',
    ember: 'أعماق الجمر',
    venom: 'أعماق السم',
  },
  weapons: {
    mushroom_spear: 'عصا فطرية',
    bone_scythe: 'منجل عظمي',
    fast_claw: 'مخلب سريع',
    ember_launcher: 'قاذف جمر',
    spine_shooter: 'رامي شوك',
    venom_wand: 'عصا سم',
  },
  weaponStats: {
    damage: (n) => `الضرر: ${n}`,
    cooldown: (s) => `التهدئة: ${s} ث`,
    range: (r) => `المدى: ${r}`,
    thrust: 'طعنة مستقيمة',
    sweep: 'قوس عريض + دفع قوي',
    slash: 'هجوم قريب سريع جداً',
    ember: 'كرات جمر متفجرة',
    venom: 'انفجار سم مساحي',
    spine: 'شوكات سريعة ودقيقة',
  },
  upgrades: {
    attack_speed: {
      name: 'سرعة هجوم',
      stats: [{ text: '+15% سرعة هجوم', kind: 'pos' }],
    },
    max_hp: {
      name: 'صحة قصوى',
      stats: [
        { text: '+20 صحة قصوى', kind: 'pos' },
        { text: '+20 شفاء فوري', kind: 'pos' },
      ],
    },
    melee_power: {
      name: 'قوة القريب',
      stats: [
        { text: '+25% ضرر قريب', kind: 'pos' },
        { text: '-4% سرعة حركة', kind: 'neg' },
      ],
    },
    ranged_power: {
      name: 'قوة البعيد',
      stats: [
        { text: '+25% ضرر بعيد', kind: 'pos' },
        { text: '-5 صحة قصوى', kind: 'neg' },
      ],
    },
    swift_legs: {
      name: 'أرجل سريعة',
      stats: [
        { text: '+14% سرعة حركة', kind: 'pos' },
        { text: '-15% وقت الداش', kind: 'pos' },
      ],
    },
    shard_magnet: {
      name: 'جذب الشظايا',
      stats: [
        { text: '+50% مدى الجذب', kind: 'pos' },
        { text: '+20% خبرة وشظايا', kind: 'pos' },
      ],
    },
    piercing_shots: {
      name: 'اختراق الطلقات',
      stats: [
        { text: '+1 اختراق للطلقات', kind: 'pos' },
        { text: '+12% سرعة طلقات', kind: 'pos' },
      ],
    },
    all_damage: {
      name: 'غضب الفطر',
      stats: [
        { text: '+20% ضرر عام', kind: 'pos' },
        { text: '-5% سرعة هجوم', kind: 'neg' },
      ],
    },
    heal_potion: {
      name: 'جرعة شفاء',
      stats: [
        { text: '+45 شفاء فوري', kind: 'pos' },
        { text: '+10 صحة قصوى', kind: 'pos' },
      ],
    },
    reach_boost: {
      name: 'مدى إضافي',
      stats: [
        { text: '+15% مدى الأسلحة', kind: 'pos' },
        { text: '+10% سرعة هجوم', kind: 'pos' },
      ],
    },
  },
  heroes: {
    classic: {
      name: 'فُطر الأعماق الكلاسيكي',
      shortName: 'الفُطر الكلاسيكي',
      tagline: 'متوازن وثابت في كل الموجات',
      perks: [
        { text: 'صحة وسرعة متوازنة', kind: 'neutral' },
        { text: 'مفتوح من البداية', kind: 'pos' },
      ],
    },
    armored: {
      name: 'الفُطر المدرّع',
      shortName: 'الفُطر المدرّع',
      tagline: 'قشرة صخرية تتحمل الضربات',
      perks: [
        { text: '+35 صحة قصوى · 20% درع', kind: 'pos' },
        { text: '-8% سرعة حركة', kind: 'neg' },
      ],
    },
    swift: {
      name: 'فُطر الظل السريع',
      shortName: 'فُطر الظل السريع',
      tagline: 'حركة خاطفة وأبواغ سامة بالداش',
      perks: [
        { text: '+16% سرعة · -22% داش · أبواغ سامة', kind: 'pos' },
        { text: '-10 صحة قصوى', kind: 'neg' },
      ],
    },
  },
  metaUpgrades: {
    meta_max_hp: {
      name: 'الصحة المبدئية',
      effect: (lvl) => `+${lvl * 12} صحة قصوى`,
      nextDelta: '+12 صحة قصوى',
    },
    meta_damage: {
      name: 'قوة الدمج',
      effect: (lvl) => `+${lvl * 6}% ضرر عام`,
      nextDelta: '+6% ضرر عام',
    },
    meta_move_speed: {
      name: 'سرعة الحركة',
      effect: (lvl) => `+${lvl * 4}% سرعة حركة`,
      nextDelta: '+4% سرعة حركة',
    },
    meta_start_shards: {
      name: 'شظايا البداية',
      effect: (lvl) => `+${lvl * 15} شظية بالبداية`,
      nextDelta: '+15 شظية بالبداية',
    },
    meta_dash_cd: {
      name: 'تهدئة الداش',
      effect: (lvl) => `-${lvl * 6}% تهدئة الداش`,
      nextDelta: '-6% تهدئة الداش',
    },
    meta_revive: {
      name: 'فرصة إحياء',
      effect: (lvl) => (lvl > 0 ? 'إحياء تلقائي 1× في الجولة' : 'غير مفعّل'),
      nextDelta: 'إحياء مرة واحدة بـ 50% صحة',
    },
  },
};

const EN: TranslationBundle = {
  meta: {
    title: 'DEEP SWARM',
    description: 'Fast-paced survival arena shooter in the Fungal Depths.',
    kicker: 'FUNGAL DEPTHS',
  },
  start: {
    title: 'DEEP SWARM',
    play: 'Play',
    coop: 'Co-op',
    upgrades: 'Upgrades',
    settings: 'Settings',
    fullscreen: 'Fullscreen',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    langAr: 'العربية',
    langEn: 'English',
    musicVolume: 'Music',
    sfxVolume: 'SFX',
    joystickMode: 'Joystick Mode',
    joystickFree: 'Free',
    joystickFixed: 'Fixed',
    touchSize: 'Touch Size',
    touchNormal: 'Normal',
    touchLarge: 'Large',
    screenShake: 'Screen Shake',
    vibration: 'Vibration',
    damageNumbers: 'Damage Numbers',
    showFps: 'FPS Counter',
    on: 'On',
    off: 'Off',
    close: 'Save & Back',
  },
  metaShop: {
    title: 'Permanent Upgrades',
    balanceLabel: 'Golden Spores',
    sporesUnit: 'Spores',
    levelTag: (cur, max) => `Lv ${cur}/${max}`,
    upgradeBtn: (cost) => `Upgrade (${cost})`,
    maxed: 'MAX',
    notEnough: (cost) => `Need ${cost}`,
    back: 'Back',
  },
  loadout: {
    title: 'Run Loadout',
    chooseHero: 'Choose Fungal Hero',
    chooseWeapon: 'Choose Starting Weapon',
    startRun: 'Start Run',
    back: 'Back',
    locked: 'Locked',
    unlockBtn: (cost) => `Unlock (${cost})`,
    select: 'Select',
    selected: 'Selected',
    p1Label: 'P1',
    p2Label: 'P2',
    friendPick: 'Friend Pick',
  },
  coop: {
    title: '2P Co-op',
    createRoom: 'Create Room',
    joinRoom: 'Join Room',
    roomCodeLabel: 'Room Code',
    enterCodeLabel: 'Enter Room Code',
    copy: 'Copy',
    copied: 'Copied!',
    codePlaceholder: 'ABCD',
    joinBtn: 'Join',
    startRun: 'Start Run',
    back: 'Back',
    creating: 'Creating room...',
    waitingFriend: 'Waiting for friend...',
    connectedHost: 'Connected! Pick hero & start',
    connecting: 'Connecting...',
    connectedGuest: 'Connected! Pick hero, waiting for Host...',
    invalidCode: 'Enter a 4-character code',
    connectError: 'Could not connect, check room code',
    disconnectTitle: 'Friend Disconnected',
    continueSolo: 'Continue Solo',
    backToMenu: 'Main Menu',
    teammateLabel: 'Ally',
    downedTag: 'DOWN!',
    revivingHint: 'Reviving...',
  },
  hud: {
    arenaAria: 'Game Arena',
    statusAria: 'Status',
    level: (lvl) => `Lv ${lvl}`,
    wave: (w) => `Wave ${w}`,
    bossWaveTag: 'BOSS',
    bossName: 'BROOD QUEEN',
    bossTierLabel: (tier) => (tier > 1 ? `BROOD QUEEN ×${tier}` : 'BROOD QUEEN'),
    pauseAria: 'Pause',
    muteAria: 'Sound',
    fullscreenAria: 'Fullscreen',
    dashAria: 'Dash',
    shardsTitle: 'Shards',
    killsTitle: 'Kills',
    reviveSaved: 'REVIVED!',
    bossChestToast: (shards, spores) => `+${shards} Shards  +${spores} Spores`,
  },
  shop: {
    aria: 'Shop',
    title: 'Cavern Shop',
    weaponsCount: (cur, max) => `Weapons ${cur}/${max}`,
    meleeTag: 'Melee',
    rangedTag: 'Ranged',
    upgradeTag: 'Upgrade',
    tierLabel: (tier) => `Tier ${tier}`,
    buy: (cost) => `Buy (${cost})`,
    mergeBuy: (nextTier, cost) => `Merge → T${nextTier} (${cost})`,
    bought: 'Bought',
    slotsFull: 'Slots Full',
    notEnough: (cost) => `Need ${cost}`,
    reroll: (cost) => `Reroll (${cost})`,
    nextWave: (nextW) => `Wave ${nextW}`,
    bossNextWave: (nextW) => `Boss Wave ${nextW}`,
    ready: 'Ready',
    readyWaiting: 'Ready — Waiting...',
    friendReady: 'Friend Ready!',
    sellHint: (refund) => `Sell (+${refund})`,
  },
  pause: {
    aria: 'Paused',
    title: 'Paused',
    resume: 'Resume',
    settings: 'Settings',
    restart: 'Restart Run',
    mainMenu: 'Main Menu',
    confirmTitle: 'Return to Main Menu?',
    confirmSoloBody: 'Your current run progress will be lost.',
    confirmCoopBody: 'This will disconnect the Co-op room and return to menu.',
    confirmLeave: 'Leave',
    confirmCancel: 'Cancel',
  },
  gameOver: {
    aria: 'Run Over',
    title: 'Run Over',
    statWave: 'Wave',
    statTime: 'Time',
    statKills: 'Kills',
    statLevel: 'Level',
    sporesEarned: 'Golden Spores Earned',
    sporesTotal: 'Total Balance',
    bossesDefeated: 'Bosses Slain',
    retry: 'Play Again',
    backToMenu: 'Main Menu',
    waitingHostRestart: 'Waiting for Host...',
  },
  powerups: {
    stealth: 'Stealth',
    clone: 'Battle Clone',
    shield: 'Shield',
    mega_bomb: 'Mega Bomb',
  },
  portraitHint: 'Rotate device to landscape',
  enemies: {
    swarmer: 'Swarmer',
    charger: 'Armored Charger',
    spitter: 'Acid Spitter',
    burrower: 'Tunnel Burrower',
    flyer: 'Ember Flyer',
    drone: 'Blast Drone',
    boss_brood_queen: 'Brood Queen',
  },
  elites: {
    shielded: 'Shielded Elite',
    splitter: 'Splitter Elite',
    sniper: 'Sniper Elite',
  },
  layouts: {
    open: 'Open Arena',
    pillars: 'Four Pillars',
    cross: 'Cross Corridor',
    pits: 'Hazard Pits',
  },
  biomes: {
    fungal: 'Fungal Depths',
    ember: 'Ember Depths',
    venom: 'Venom Depths',
  },
  weapons: {
    mushroom_spear: 'Shroom Spear',
    bone_scythe: 'Bone Scythe',
    fast_claw: 'Swift Claw',
    ember_launcher: 'Ember Launcher',
    spine_shooter: 'Spine Shooter',
    venom_wand: 'Venom Wand',
  },
  weaponStats: {
    damage: (n) => `Damage: ${n}`,
    cooldown: (s) => `Cooldown: ${s}s`,
    range: (r) => `Range: ${r}`,
    thrust: 'Piercing straight thrust',
    sweep: 'Wide arc + heavy knockback',
    slash: 'Ultra-fast close slash',
    ember: 'Explosive ember blasts',
    venom: 'Splash venom burst',
    spine: 'Rapid sharp bone darts',
  },
  upgrades: {
    attack_speed: {
      name: 'Attack Speed',
      stats: [{ text: '+15% Attack Speed', kind: 'pos' }],
    },
    max_hp: {
      name: 'Max HP',
      stats: [
        { text: '+20 Max HP', kind: 'pos' },
        { text: '+20 Instant Heal', kind: 'pos' },
      ],
    },
    melee_power: {
      name: 'Melee Power',
      stats: [
        { text: '+25% Melee Damage', kind: 'pos' },
        { text: '-4% Move Speed', kind: 'neg' },
      ],
    },
    ranged_power: {
      name: 'Ranged Power',
      stats: [
        { text: '+25% Ranged Damage', kind: 'pos' },
        { text: '-5 Max HP', kind: 'neg' },
      ],
    },
    swift_legs: {
      name: 'Swift Legs',
      stats: [
        { text: '+14% Move Speed', kind: 'pos' },
        { text: '-15% Dash Cooldown', kind: 'pos' },
      ],
    },
    shard_magnet: {
      name: 'Shard Magnet',
      stats: [
        { text: '+50% Pickup Range', kind: 'pos' },
        { text: '+20% XP & Shards', kind: 'pos' },
      ],
    },
    piercing_shots: {
      name: 'Piercing Shots',
      stats: [
        { text: '+1 Projectile Pierce', kind: 'pos' },
        { text: '+12% Shot Speed', kind: 'pos' },
      ],
    },
    all_damage: {
      name: 'Fungal Fury',
      stats: [
        { text: '+20% All Damage', kind: 'pos' },
        { text: '-5% Attack Speed', kind: 'neg' },
      ],
    },
    heal_potion: {
      name: 'Heal Potion',
      stats: [
        { text: '+45 Instant Heal', kind: 'pos' },
        { text: '+10 Max HP', kind: 'pos' },
      ],
    },
    reach_boost: {
      name: 'Extra Reach',
      stats: [
        { text: '+15% Weapon Range', kind: 'pos' },
        { text: '+10% Attack Speed', kind: 'pos' },
      ],
    },
  },
  heroes: {
    classic: {
      name: 'Classic Cave Shroom',
      shortName: 'Classic Shroom',
      tagline: 'Balanced & reliable in every wave',
      perks: [
        { text: 'Balanced HP & speed', kind: 'neutral' },
        { text: 'Unlocked from start', kind: 'pos' },
      ],
    },
    armored: {
      name: 'Armored Shroom',
      shortName: 'Armored Shroom',
      tagline: 'Thick stone cap that shrugs off hits',
      perks: [
        { text: '+35 Max HP · 20% Armor', kind: 'pos' },
        { text: '-8% Move Speed', kind: 'neg' },
      ],
    },
    swift: {
      name: 'Swift Spore',
      shortName: 'Swift Spore',
      tagline: 'Rapid dashes leaving toxic spores',
      perks: [
        { text: '+16% Speed · -22% Dash · Toxic Trail', kind: 'pos' },
        { text: '-10 Max HP', kind: 'neg' },
      ],
    },
  },
  metaUpgrades: {
    meta_max_hp: {
      name: 'Starting HP',
      effect: (lvl) => `+${lvl * 12} Max HP`,
      nextDelta: '+12 Max HP',
    },
    meta_damage: {
      name: 'Damage Power',
      effect: (lvl) => `+${lvl * 6}% All Damage`,
      nextDelta: '+6% All Damage',
    },
    meta_move_speed: {
      name: 'Move Speed',
      effect: (lvl) => `+${lvl * 4}% Move Speed`,
      nextDelta: '+4% Move Speed',
    },
    meta_start_shards: {
      name: 'Starting Shards',
      effect: (lvl) => `+${lvl * 15} Starting Shards`,
      nextDelta: '+15 Starting Shards',
    },
    meta_dash_cd: {
      name: 'Dash Cooldown',
      effect: (lvl) => `-${lvl * 6}% Dash Cooldown`,
      nextDelta: '-6% Dash Cooldown',
    },
    meta_revive: {
      name: 'Run Revive',
      effect: (lvl) => (lvl > 0 ? '1× Auto-Revive per run' : 'Inactive'),
      nextDelta: '1× Revive with 50% HP',
    },
  },
};

const BUNDLES: Record<Language, TranslationBundle> = { ar: AR, en: EN };

let activeLang: Language = 'ar';

export function getLang(): Language {
  return activeLang;
}

export function isRtl(): boolean {
  return activeLang === 'ar';
}

export function setLang(lang: Language): void {
  activeLang = lang === 'en' ? 'en' : 'ar';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = activeLang;
    document.documentElement.dir = activeLang === 'ar' ? 'rtl' : 'ltr';
    document.title = BUNDLES[activeLang].meta.title;
  }
}

export function t(): TranslationBundle {
  return BUNDLES[activeLang];
}
