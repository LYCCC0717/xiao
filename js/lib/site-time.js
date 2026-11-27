// R-61、R-62 本地日期与仅限本地开发的日期覆盖
import { parseDate } from './dates.js';

export function siteNow() {
  const clock = new Date();
  if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return clock;
  const override = parseDate(new URLSearchParams(location.search).get('today'));
  if (!override) return clock;
  override.setHours(clock.getHours(), clock.getMinutes(), clock.getSeconds(), clock.getMilliseconds());
  return override;
}
