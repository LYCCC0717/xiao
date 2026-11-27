// R-130 文案键、字符限制和占位符约束
const field = (max, placeholders = [], optional = false) => ({ max, placeholders, optional });
const required = (names) => Object.fromEntries(names.split(' ').map((key) => [key, field()]));
const defaults = (record) => Object.fromEntries(Object.entries(record).map(([key, spec]) => [key,
  Array.isArray(spec) ? field(spec[0], spec.slice(1)) : field(spec),
]));

export const copyRules = {
  public: {
    lock: { title: field(8), hint: field(16), wrong: field(10), loadFail: field(14), retry: field(4), noCrypto: field(30), footer: field(16, [], true) },
    skip: field(4),
  },
  nav: { ...defaults({ home: 3, album: 3, map: 3, things: 3, letters: 3, moments: 4 }), ...required('menu close') },
  home: {
    ...defaults({ kicker: 25, milestone: [27,"x","y"], lastDateMeta: [27,"date","n"],
      calCount: [12,"n"], letterMeta: [25,"no","date"], albumMore: [13,"n"], cityCount: [10,"n"], onThisDay: [27,"n","city"] }),
    specialKicker: field(16), tapHint: field(6), nextToday: field(3), footer: field(20, [], true),
    units: defaults({ day: 1, hour: 3, minute: 3, beat: 4 }),
    stats: defaults({ cities: 4, photos: 4, movies: 4, meals: 3 }),
    ...required('forget forgetConfirm forgetYes forgetNo'),
  },
  album: {
    ...defaults({ title: 3, summary: [37,"n","c","y"], count: [7,"n"], cityMeta: [31,"n","from","to"] }),
    views: defaults({ time: 4, city: 4, best: 3 }),
    seasons: defaults({ spring: 1, summer: 1, autumn: 1, winter: 1 }),
    ...required('backToCities makeYearImage bestEmpty empty'),
  },
  map: {
    ...defaults({ title: 3, summary: [33,"c","first"], china: 3, world: 3, chinaGroup: [18,"n"],
      firstVisit: [16,"ym"], visits: [12,"n"] }), ...required('seeAll makeImage empty'),
  },
  things: { ...defaults({ title: 3, summary: [25,"n","w"], doneOn: [13,"date"] }), ...required('today wishesTitle empty wishesEmpty') },
  letters: { ...defaults({ title: 3, summary: [9,"n"], prev: 4, next: 4 }), ...required('makeImage quoteAction docTitle empty notFound') },
  moments: { ...defaults({ title: 4, summary: [15,"d"], lunarNote: 9, dayMark: [24,"d","date"] }), ...required('upcoming makeImage') },
  player: { ...defaults({ play: 3, pause: 3, prev: 4, next: 4 }), ...required('empty') },
  share: required('making save close wechatHint daysLine failed'),
  common: { ...defaults({ back: 3, refresh: 3 }), ...required('backHome imgError updateReady wechatTip offline') },
  notFound: required('title text action'),
};
