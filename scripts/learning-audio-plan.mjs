import { buildStudyArchive } from './learning-review.mjs';
import { readContent } from './content-files.mjs';

// A historical sweep repeatedly reads the same source days. Reuse parsing only
// for byte-identical content, and release the cache with the archive.
const parsedByArchive = new WeakMap();
const pad = (value) => String(value).padStart(2, '0');

export function reviewAudioCardsForDate(root, date, archive = buildStudyArchive(root)) {
  const day = archive.lessons?.[date]?.ja;
  if (!day) throw new Error(`${date}: study archive entry not found`);
  if (!parsedByArchive.has(archive)) parsedByArchive.set(archive, new Map());
  const parsed = parsedByArchive.get(archive);
  const sourceLessons = new Map();
  const sourceTrack = (item, kind, fields) => {
    const sourceDate = item.firstIntroducedDate;
    if (!sourceLessons.has(sourceDate)) {
      sourceLessons.set(sourceDate, readContent(root, 'japanese-ja', sourceDate, parsed).data);
    }
    // The recording numbers follow authored order, which survives display reordering.
    const index = sourceLessons.get(sourceDate)[kind].findIndex(card =>
      fields.every(field => card[field] === item[field]));
    if (index < 0) throw new Error(`${item.identity}: source ${kind} not found on ${sourceDate}`);
    return pad(index + 1);
  };
  return {
    vocabulary: (day.reviewVocabulary || []).map(item => {
      const { studyKind, identity, firstIntroducedDate, term, reading, exampleJa } = item;
      const track = sourceTrack(item, 'vocabulary', ['term', 'reading', 'exampleJa']);
      return { studyKind, identity, firstIntroducedDate, term, reading, exampleJa,
        audioDate: firstIntroducedDate, word: `vocab-${track}.mp3`, example: `example-${track}.mp3` };
    }),
    grammar: (day.reviewGrammar || []).map(item => {
      const { studyKind, identity, firstIntroducedDate, pattern, exampleJa } = item;
      const track = sourceTrack(item, 'grammar', ['pattern', 'exampleJa']);
      return { studyKind, identity, firstIntroducedDate, pattern, exampleJa,
        audioDate: firstIntroducedDate, example: `grammar-example-${track}.mp3` };
    }),
  };
}
