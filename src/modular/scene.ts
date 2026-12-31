// Original generated gameplay-inspired scenes for testing overlay readability.
// They are only editor and QAM previews; actual game telemetry and rendering are unaffected.
import cyberpunk from './scenes/night-city';
import fantasy from './scenes/sunlit-fantasy';
import racing from './scenes/racing';
export const gameScenes = {Cyberpunk:cyberpunk,Fantasy:fantasy,Racing:racing} as const;
export const scene = gameScenes.Cyberpunk;
