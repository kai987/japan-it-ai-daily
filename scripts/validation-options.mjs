import { parseArgs } from 'node:util';

// The two report validators share date syntax but accept different mode flags.
export function validationOptions(args, flags = []) {
  try {
    const options = Object.fromEntries(flags.map((name) => [name, { type: 'boolean' }]));
    const { values, tokens } = parseArgs({
      args, tokens: true, options: { ...options, date: { type: 'string' }, from: { type: 'string' } },
    });
    for (const name of ['date', 'from']) {
      const day = values[name];
      if (day === undefined) continue;
      if (tokens.filter((token) => token.name === name).length > 1) throw Error(`Duplicate --${name}`);
      const timestamp = Date.parse(day);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(timestamp)
          || new Date(timestamp).toISOString().slice(0, 10) !== day) {
        throw Error(`--${name} requires a calendar date in YYYY-MM-DD format`);
      }
    }
    if ([values.date, values.latest, values.all].filter(Boolean).length > 1) {
      throw Error('Choose one of --date, --latest and --all');
    }
    return values;
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
