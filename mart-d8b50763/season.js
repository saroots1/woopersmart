// Which time of year the shop is dressed for, by the visitor's own calendar day. world.js hangs it up.
const NAMES = ['christmas', 'lunar', 'pokemonday', 'halloween'];
const NEW_YEARS = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11']; // Lunar. The table ends here: add more in time
const day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5; // whole days, whatever the clocks did in between
export function seasonOf(date, search) {
  const asked = new URLSearchParams(search).get('season'); // ?season=halloween shows one on any day
  if (asked === 'none') return ''; if (NAMES.includes(asked)) return asked;
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  if (m === 12 && d <= 26) return 'christmas';
  if (m === 2 && d >= 21) return 'pokemonday'; // 27 February and the week around it, before the lanterns
  if (NEW_YEARS.some(s => Math.abs(day(y, m, d) - day(...s.split('-').map(Number))) <= 14)) return 'lunar'; // to the Lantern Festival
  if (m === 10 && d >= 17) return 'halloween';
  return '';
}
