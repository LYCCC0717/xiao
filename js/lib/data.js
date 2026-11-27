// R-10、R-80、R-120、R-130 归一化页面输入
const asObject = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const asList = (value) => Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined) : [];

export function normalize(input) {
  const content = asObject(input);
  const love = asObject(content.love ?? content.LOVE);
  const copy = asObject(content.copy ?? content.COPY);
  const cities = asList(love.cities);
  const photos = asList(content.photos);
  const aliases = new Map();
  for (const [name, id] of [...cities.map((item) => [item.name, item.id]), ...photos.map((item) => [item.city, item.cityId])]) {
    if (name && !aliases.has(name)) aliases.set(name, /^c[0-9a-f]{16}$/.test(id || '') ? id : 'c' + aliases.size.toString(16).padStart(16, '0'));
  }
  return {
    love: {
      ...love,
      names: asObject(love.names),
      lastDate: asObject(love.lastDate),
      birthdays: asObject(love.birthdays),
      special: asObject(love.special),
      stats: asObject(love.stats),
      events: asList(love.events),
      dates: asList(love.dates),
      cities: cities.map((item) => ({ ...item, id: aliases.get(item.name) })),
      things: asList(love.things),
      wishes: asList(love.wishes),
      letters: asList(love.letters),
      playlist: asList(love.playlist),
    },
    copy,
    photos: photos.map((item) => ({ ...item, cityId: aliases.get(item.city) })),
    audio: asList(content.audio),
  };
}
