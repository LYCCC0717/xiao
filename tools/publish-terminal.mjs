// R-82、R-97 直接从交互终端读密码，不经过参数或环境变量。输入时每位显示 *，不显示数字本身
import { emitKeypressEvents } from 'node:readline';

// 全角数字和字母（中文输入法下常见）转成半角
const halfWidth = (s) => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

// 纯函数，方便测试：根据一次按键返回新的值和要回显的内容
export function applyKey(value, character, key = {}, hidden = true) {
  if (key.ctrl && ['c', 'd'].includes(key.name) || key.name === 'escape') return { value, done: 'cancel' };
  if (key.name === 'return' || key.name === 'enter') return { value, done: 'ok' };
  if (key.name === 'backspace') return value ? { value: value.slice(0, -1), echo: '\b \b' } : { value };
  if (!character || key.ctrl || key.meta) return { value };
  let echo = '', ignored = false;
  for (const ch of halfWidth(character)) {
    if (ch === '\r' || ch === '\n') return { value, echo, done: 'ok' };
    const ok = hidden ? /^\d$/.test(ch) && value.length < 6 : /^[yYnN]$/.test(ch) && value.length < 1;
    if (ok) { value += ch; echo += hidden ? '*' : ch; } else ignored = true;
  }
  return { value, echo, ignored };
}

function readLine(label, hidden) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('请双击批处理，或从能隐藏输入的命令提示符运行');
  stdout.write(label);
  emitKeypressEvents(stdin);
  const oldRaw = stdin.isRaw;
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    let hinted = false;
    const finish = (failed) => {
      stdin.off('keypress', keypress);
      stdin.setRawMode(oldRaw);
      stdin.pause();
      stdout.write('\n');
      if (failed) reject(new Error('已取消')); else resolve(value);
      value = '';
    };
    const keypress = (character, key) => {
      const result = applyKey(value, character, key ?? {}, hidden);
      value = result.value;
      if (result.echo) stdout.write(result.echo);
      if (result.ignored && !hinted && hidden) {
        hinted = true;
        stdout.write('\n（只能输入数字。如果按了没反应，请把输入法切到英文后重输）\n' + label + '*'.repeat(value.length));
      }
      if (result.done) finish(result.done === 'cancel');
    };
    stdin.on('keypress', keypress);
  });
}

export async function readPassword() {
  for (;;) {
    const first = await readLine('请输入 6 位数字密码（输入时显示 *，输完按回车）：', true);
    const second = await readLine('请再输入一次密码：', true);
    if (/^\d{6}$/.test(first) && first === second) return first;
    console.log('密码必须是 6 位数字，且两次一致。请重输。');
  }
}

export async function confirm(question) {
  for (;;) {
    const answer = (await readLine(question + ' (Y/N，按回车确认) ', false)).toUpperCase();
    if (answer === 'Y' || answer === 'N') return answer === 'Y';
  }
}
