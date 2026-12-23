import { DEFAULT_STRUCTURE, STRUCTURE_PRESETS } from '../data/presets';
import type { GeneratedPrompts, PromptDraftInput } from '../types';

export function buildMultiToolPrompts(input: PromptDraftInput): GeneratedPrompts {
  const { genre, bpm, duration, moodNote, existingTitles, nextIndex } = input;
  const used = new Set(existingTitles.map((t) => t.toLowerCase()));
  const title =
    input.title.trim() ||
    genre.titles.find((t) => !used.has(t.toLowerCase())) ||
    `${genre.en} Session ${nextIndex}`;

  const sections = (input.structure.length > 0 ? input.structure : DEFAULT_STRUCTURE)
    .map((id) => STRUCTURE_PRESETS.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const structureFlow = sections.map((s) => s.label).join(' → ');
  const moodClause = moodNote.trim() ? `${genre.mood}; ${moodNote.trim()}` : genre.mood;

  // 1. General / Noiz natural-language studio prompt
  const general = [
    `Compose a fully original instrumental ${genre.en} piece titled "${title}".`,
    `Target duration: ${duration} at approximately ${bpm} BPM.`,
    `Atmosphere & mood: ${moodClause}.`,
    `Instrumentation: ${genre.instrument}.`,
    `Arrangement flow: ${structureFlow}.`,
    `Develop a memorable original central motif with organic dynamic variation and a clean natural resolution.`,
    `Strictly instrumental (no vocals, no spoken word). Avoid abrupt cuts, brickwall loudness, recognizable samples, direct melodic copying, or imitating any existing artist.`,
    `Clean stereo imaging, warm low-end control, streaming-ready headroom around -14 LUFS.`,
  ].join(' ');

  // 2. Suno Style Prompt (compact descriptor string ideal for Suno Style field)
  const sunoStyle = [
    `Instrumental ${genre.en}`,
    `${bpm} BPM`,
    genre.instrument,
    moodNote.trim() ? `${genre.mood}, ${moodNote.trim()}` : genre.mood,
    'clean stereo mix, warm dynamics, no vocals',
  ]
    .join(', ')
    .slice(0, 280);

  // 3. Suno Structure / Instrumental Metatags
  const sunoStructure = [
    `# Title: ${title} (${duration} · ${bpm} BPM)`,
    `# Mode: Instrumental Only (turn on Instrumental switch or use structure cues below)`,
    '',
    ...sections.map((s) => `${s.tag}\n(${s.desc} · ${genre.instrument.split(',')[0].trim()})`),
  ].join('\n');

  // 4. Udio Prompt (comma-delimited acoustic tags + structure directive)
  const udio = [
    `instrumental, ${genre.en.toLowerCase()}, ${bpm} bpm, ${genre.instrument}, ${moodClause}, organic progression, spacious stereo field, warm mastering, no vocals, original composition`,
    '',
    `[Arrangement Notes]`,
    `Target length: ${duration} | Sections: ${structureFlow}`,
    `Quality guardrails: smooth transitions, no abrupt ending, leave natural decay tail.`,
  ].join('\n');

  // 5. 1:1 Album Cover Prompt
  const cover = [
    `Original square album cover artwork for "${title}" (${genre.en}).`,
    `Visual mood: ${moodClause}.`,
    `Cinematic architectural framing, restrained twilight palette, subtle analog film grain, refined minimal composition.`,
    `Strictly no text, no typography, no watermarks, no brand logos, no car badges, and no celebrity likenesses.`,
    `Clean negative space ready for optional typography later. Aspect ratio 1:1, target export 3000x3000 px.`,
  ].join(' ');

  return {
    title,
    general,
    sunoStyle,
    sunoStructure,
    udio,
    cover,
  };
}
