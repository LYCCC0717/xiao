// R-100 构建用合成资料，输出目录由 Git 忽略
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { copyRules } from '../../tools/copy-rules.mjs';
import { findFFmpeg, runFFmpeg } from '../../tools/ffmpeg.mjs';

const towns = [
  ['\u676d\u5dde', 120.15, 30.27], ['\u53a6\u95e8', 118.09, 24.48], ['\u4e0a\u6d77', 121.47, 31.23],
  ['\u6210\u90fd', 104.07, 30.67], ['\u9752\u5c9b', 120.38, 36.07], ['\u4eac\u90fd', 135.77, 35.02],
];
const pairs = ['2023-05', '2023-08', '2024-02', '2024-10', '2025-06', '2025-11'];
const want = {
  'public.lock.title': '\u6211\u4eec\u7684\u5c0f\u4e16\u754c', 'public.lock.hint': '\u8f93\u5165\u516d\u4f4d\u5bc6\u7801',
  'public.lock.wrong': '\u5bc6\u7801\u4e0d\u5bf9，\u518d\u8bd5\u4e00\u6b21', 'public.lock.loadFail': '\u6682\u65f6\u6ca1\u8fde\u4e0a',
  'public.lock.retry': '\u91cd\u8bd5', 'public.lock.noCrypto': '\u8bf7\u7528\u7cfb\u7edf\u6d4f\u89c8\u5668\u6253\u5f00',
  'public.lock.footer': 'Our Little World', 'public.skip': '\u8df3\u8fc7',
  'nav.home': '\u9996\u9875', 'nav.album': '\u76f8\u518c', 'nav.map': '\u8db3\u8ff9', 'nav.things': '\u5c0f\u4e8b',
  'nav.letters': '\u4fe1\u4ef6', 'nav.moments': '\u7eaa\u5ff5\u65e5', 'nav.menu': '\u83dc\u5355', 'nav.close': '\u5173\u95ed',
  'home.kicker': 'OUR STORY · \u6211\u4eec\u7684\u6545\u4e8b', 'home.specialKicker': '\u4eca\u5929\u5f88\u7279\u522b',
  'home.units.day': '\u5929', 'home.units.hour': '\u5c0f\u65f6', 'home.units.minute': '\u5206\u949f', 'home.units.beat': '\u6b21\u5fc3\u8df3',
  'home.tapHint': '\u8f7b\u70b9\u5207\u6362', 'home.nextToday': '\u4eca\u5929', 'home.forget': '\u5fd8\u8bb0\u8fd9\u53f0\u8bbe\u5907',
  'home.forgetConfirm': '\u4e0b\u6b21\u6253\u5f00\u65f6\u9700\u8981\u91cd\u65b0\u8f93\u5165\u5bc6\u7801。', 'home.forgetYes': '\u5fd8\u8bb0', 'home.forgetNo': '\u53d6\u6d88',
  'home.milestone': '\u518d\u8fc7 {x} \u5929，\u5c31\u662f\u7b2c {y} \u5929', 'home.lastDateMeta': '{date} · \u7b2c {n} \u6b21\u7ea6\u4f1a',
  'home.calCount': '\u89c1\u9762 {n} \u6b21', 'home.letterMeta': '\u7b2c {no} \u5c01 · {date}',
  'home.albumMore': '{n} \u5f20\u7167\u7247 →', 'home.cityCount': '{n} \u5ea7\u57ce\u5e02', 'home.onThisDay': '{n} \u5e74\u524d\u7684\u4eca\u5929 · {city}',
  'home.stats.cities': '\u5ea7\u57ce\u5e02', 'home.stats.photos': '\u5f20\u7167\u7247', 'home.stats.meals': '\u987f\u996d', 'home.stats.movies': '\u573a\u7535\u5f71',
  'album.seasons.spring': '\u6625', 'album.seasons.summer': '\u590f', 'album.seasons.autumn': '\u79cb', 'album.seasons.winter': '\u51ac',
  'moments.summary': '\u5728\u4e00\u8d77\u7b2c {d} \u5929',
};
function copyFixture(rules, keys = []) {
  return Object.fromEntries(Object.entries(rules).map(([key, rule]) => {
    const next = [...keys, key];
    const label = next.join('.');
    const value = Object.hasOwn(rule, 'placeholders')
      ? want[label] ?? (rule.placeholders.length ? rule.placeholders.map((k) => '{' + k + '}').join(' ') : '\u793a\u4f8b')
      : copyFixture(rule, next);
    return [key, value];
  }));
}
function painted(index, w, h) {
  const colors = ['#6B1E2A', '#C29A62', '#E8CFC4', '#A87E48', '#1C1816', '#8A7F74'];
  const a = colors[index % colors.length], b = colors[(index + 2) % colors.length];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="50%" y="54%" text-anchor="middle" fill="#FBF8F3" font-family="serif" font-size="${Math.round(w / 8)}">${index}</text></svg>`);
}
async function photo(file, i, date) {
  const wide = i % 3 === 0;
  await sharp(painted(i, wide ? 1000 : 560, wide ? 560 : 760)).withExif({ IFD2: { DateTimeOriginal: date } }).jpeg().toFile(file);
}
export async function seed(root) {
  const photoRoot = path.join(root, 'photos-raw');
  const music = path.join(root, 'music-raw');
  await mkdir(music, { recursive: true });
  const captions = {};
  const refs = [];
  for (const [i, [city]] of towns.entries()) {
    const ym = pairs[i], folder = ym + ' ' + city;
    const dest = path.join(photoRoot, folder);
    await mkdir(dest, { recursive: true });
    for (let j = 0; j < 10; j++) {
      const number = i * 10 + j + 1;
      const best = j === 0 || (j === 1 && i < 2);
      const name = (best ? '\u2605' : '') + '\u7f16\u53f7 ' + number + '.jpg';
      const ref = folder + '/' + name;
      refs.push(ref);
      if (best) captions[ref] = '\u8def\u8fc7\u98ce\u5439\u6765\u7684\u5730\u65b9。';
      const date = ym.replace('-', ':') + ':' + String(i === 5 && j === 0 ? 24 : j + 1).padStart(2, '0') + ' 12:00:00';
      await photo(path.join(dest, name), number, date);
    }
  }
  const cover = '\u5c01\u9762.jpg', file = '\u9759\u97f3 \u793a\u4f8b.wav';
  await sharp(painted(61, 512, 512)).jpeg().toFile(path.join(music, cover));
  const executable = await findFFmpeg();
  await runFFmpeg(executable, ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '30', path.join(music, file)]);
  const leave = '\u6211\u4eec\u628a\u6563\u6b65\u7684\u65f6\u95f4\u7559\u5f97\u4e45\u4e00\u70b9。';
  const love = {
    names: { me: '\u963f\u8fdc', her: '\u5c0f\u9e7f' }, start: '2023-05-20',
    startNote: '\u4ece\u90a3\u4e2a\u4e0b\u7740\u5c0f\u96e8\u7684\u5468\u516d\u5f00\u59cb', vow: '\u6267\u5b50\u4e4b\u624b \u4e0e\u5b50\u5055\u8001', welcome: '\u6b22\u8fce\u56de\u6765，\u5c0f\u9e7f',
    birthdays: { me: '0000-03-08', her: '0000-12-12' }, hero: refs[0], captions,
    cities: towns.map(([name, lon, lat], i) => ({ name, country: i === 5 ? '\u65e5\u672c' : '\u4e2d\u56fd', lon, lat, visits: null, story: '' })),
    events: pairs.map((ym, i) => ({ date: ym + '-01', title: '\u7b2c\u4e00\u6b21\u53bb\u8fd9\u91cc', place: towns[i][0], key: i < 2, photo: refs[i * 10], story: '' })),
    dates: ['2025-11-01', '2025-11-21'],
    lastDate: { date: '2025-11-21', photo: refs[50], place: towns[5][0], note: leave },
    things: [{ date: '2023-06', text: leave, photo: refs[5] }, { date: '2024-10-05', text: '\u4eca\u5929\u4e00\u8d77\u51fa\u95e8。' }],
    playlist: [{ file, cover, title: '\u665a\u98ce', artist: '\u6211\u4eec\u7684\u6b4c', note: '' }],
    stats: { meals: 35, movies: 14 },
    wishes: [{ text: '\u518d\u53bb\u770b\u4e00\u6b21\u6d77', done: false }, { text: '\u4e00\u8d77\u5750\u706b\u8f66', done: true, doneDate: '2025-11-01' }],
    letters: ['\u8fd1\u51b5', '\u7ed9\u4f60\u7684\u4e00\u5c01\u957f\u4fe1', '\u5348\u540e\u7684\u957f\u6bb5\u843d'].map((title, i) => ({
      no: i + 1, date: '2025-11-0' + (i + 1), title, to: '\u5c0f\u9e7f', from: '\u963f\u8fdc',
      body: i === 1 ? (leave.repeat(30) + '\n\n').repeat(3).trim() : i === 2 ? leave.repeat(22) : leave,
    })),
    special: Object.fromEntries(['anniversary', 'herBirthday', 'hundred', 'myBirthday', 'valentine', 'd520', 'qixi'].map((type, i) => [
      type, { name: ['\u5728\u4e00\u8d77 {n} \u5468\u5e74', '{her}\u7684\u751f\u65e5', '\u7b2c {d} \u5929', '{me}\u7684\u751f\u65e5', '\u60c5\u4eba\u8282', '520', '\u4e03\u5915'][i], wish: '\u613f\u4eca\u5929\u4e5f\u6709\u597d\u5929\u6c14。', ...(i < 2 ? { photo: refs[i + 1] } : {}) },
    ])),
  };
  const copy = copyFixture(copyRules);
  copy.opening = { days: '\u5728\u4e00\u8d77 {d} \u5929' };
  copy.home = { ...copy.home, yearMonthDay: ['\u5e74', '\u4e2a\u6708', '\u5929'], week: ['\u65e5', '\u4e00', '\u4e8c', '\u4e09', '\u56db', '\u4e94', '\u516d'], weekday: '\u661f\u671f{w}', sinceMonth: '{n}\u6708', wishProgress: '\u5b8c\u6210 {n}%' };
  await writeFile(path.join(root, 'data.js'), 'export const LOVE = ' + JSON.stringify(love, null, 2) + ';\n');
  await writeFile(path.join(root, 'copy.js'), 'export const COPY = ' + JSON.stringify(copy, null, 2) + ';\n');
}
