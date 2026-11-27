// R-70 至 R-73 共享播放器与系统媒体控制
import { byId, photo, txt } from '../lib/dom.js';

const playable = /^media\/a\/[a-f0-9]{16}\.m4a$/;
const cover = /^media\/a\/[a-f0-9]{16}-(160|512)\.webp$/;
const playIcon = 'M8 5v14l11-7z';
const pauseIcon = 'M7 5h4v14H7zM14 5h4v14h-4z';

function mins(num) {
  return Number.isFinite(num) ? Math.floor(num / 60) + ':' + String(Math.floor(num % 60)).padStart(2, '0') : '--:--';
}

export function attachPlayer(playlist, words = {}) {
  const songs = playlist.filter((song) => playable.test(song?.file ?? ''));
  const audio = byId('audio');
  const play = byId('songPlay');
  const seek = byId('songSeek');
  const mini = byId('mini-player');
  const miniPlay = byId('mini-play');
  const audioStatus = byId('songTitle');
  const card = play.closest('.song');
  const controls = ['.song-top', '.song-note', '.prog', '.times', '.ctrl'];
  if (!songs.length) {
    controls.forEach((selector) => { card.querySelector(selector).hidden = true; });
    txt('songEmpty', words.empty);
    byId('songEmpty').hidden = !words.empty;
    return () => {};
  }
  audioStatus.setAttribute('aria-live', 'polite');
  seek.hidden = false;
  let index = 0, home = true, started = false, timer, pausedAt = 0;
  const session = navigator.mediaSession;
  seek.setAttribute('aria-label', words.seek || words.play || '');
  for (const [id, label] of [['songPrev', words.prev], ['songNext', words.next], ['mini-next', words.next]])
    byId(id).setAttribute('aria-label', label ?? '');
  function buttons() {
    const active = !audio.paused && !audio.ended;
    for (const button of [play, miniPlay]) {
      button.querySelector('path').setAttribute('d', active ? pauseIcon : playIcon);
      button.setAttribute('aria-label', (active ? words.pause : words.play) ?? '');
    }
    if (session) session.playbackState = active ? 'playing' : started ? 'paused' : 'none';
    clearTimeout(timer);
    const left = 60_000 - (Date.now() - pausedAt);
    const visible = !home && started && (active || left > 0);
    if (visible && mini.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mini.animate([{ transform: 'translateY(120%)' }, { transform: 'translateY(0)' }],
        { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    mini.hidden = !visible;
    document.documentElement.classList.toggle('mini-visible', visible);
    if (visible && !active) timer = setTimeout(buttons, left + 1);
  }
  function time() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    seek.max = String(duration);
    seek.value = String(audio.currentTime || 0);
    seek.disabled = !duration;
    seek.setAttribute('aria-valuetext', mins(audio.currentTime) + ' / ' + mins(audio.duration));
    byId('songProg').style.width = (duration ? audio.currentTime / duration * 100 : 0) + '%';
    txt('songAt', mins(audio.currentTime));
    txt('songLen', mins(audio.duration));
  }
  function draw() {
    const item = songs[index];
    for (const [id, key] of [['songTitle', 'title'], ['songArtist', 'artist'], ['songNote', 'note']]) txt(id, item[key]);
    txt('mini-title', [item.title, item.artist].filter(Boolean).join(' · '));
    const src = cover.test(item.cover ?? '') ? item.cover : '';
    for (const id of ['songCover', 'songBg', 'mini-cover']) photo(id, src);
    if (session && typeof MediaMetadata === 'function') {
      session.metadata = new MediaMetadata({
        title: item.title ?? '', artist: item.artist ?? '', album: 'Our Little World',
        artwork: cover.test(item.cover512 ?? '') ? [{ src: new URL(item.cover512, location.href).href, sizes: '512x512', type: 'image/webp' }] : [],
      });
    }
    time();
  }
  async function activate() {
    const item = songs[index];
    if (audio.dataset.song !== item.file) {
      audio.src = item.file;
      audio.dataset.song = item.file;
    }
    try { await audio.play(); started = true; }
    catch { started = false; }
    buttons();
  }
  function select(next, shouldPlay = !audio.paused) {
    audio.pause();
    audio.removeAttribute('src');
    delete audio.dataset.song;
    audio.load();
    index = next;
    if (!shouldPlay) started = false;
    draw();
    if (shouldPlay) void activate();
    else buttons();
  }
  function adjust(target) {
    if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, Math.max(0, target));
  }
  const toggle = () => audio.paused ? activate() : audio.pause();
  const move = (d) => select((index + d + songs.length) % songs.length);
  play.addEventListener('click', toggle);
  miniPlay.addEventListener('click', toggle);
  byId('songPrev').addEventListener('click', () => move(-1));
  for (const id of ['songNext', 'mini-next']) byId(id).addEventListener('click', () => move(1));
  seek.addEventListener('input', () => adjust(Number(seek.value)));
  seek.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    adjust(audio.currentTime + (event.key === 'ArrowLeft' ? -5 : 5));
  });
  for (const event of ['timeupdate', 'loadedmetadata', 'durationchange']) audio.addEventListener(event, time);
  audio.addEventListener('play', buttons);
  audio.addEventListener('pause', () => { pausedAt = Date.now(); buttons(); });
  audio.addEventListener('ended', () => select(index === songs.length - 1 ? 0 : index + 1, index < songs.length - 1));
  if (session) for (const [action, handler] of Object.entries({
    play: activate, pause: () => audio.pause(), previoustrack: () => move(-1), nexttrack: () => move(1),
    seekto: (event) => adjust(event.seekTime),
  })) {
    try { session.setActionHandler(action, handler); } catch { /* 浏览器可能不支持个别控制。 */ }
  }
  draw();
  buttons();
  return (isHome) => { home = isHome; buttons(); };
}
