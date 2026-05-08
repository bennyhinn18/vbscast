import { browser } from '$app/environment';
import { derived, get, writable } from 'svelte/store';
import { isSupabaseConfigured, supabase } from '$lib/supabaseClient';

/**
 * @typedef {'game' | 'lyrics'} DisplayMode
 * @typedef {'verse_reveal' | 'quiz' | 'game_time' | 'skit_time'} SubMode
 * @typedef {'daniel' | 'ruth'} Team
 * @typedef {{ id: string, title: string, verse_reference: string, verse_text: string, theme_color: string }} VbsDay
 * @typedef {{
 *   mode: DisplayMode,
 *   sub_mode: SubMode,
 *   scores: Record<Team, number>,
 *   animation: string | null,
 *   sound_enabled: boolean,
 *   lyrics: { url: string },
 *   active_day: string,
 *   verse_reveal: { revealed_count: number },
 *   updated_at: string | null
 * }} GameState
 * @typedef {{ connected: boolean, loading: boolean, saving: boolean, error: string | null, feedback: string }} SyncStatus
 */

export const STATE_ROW_ID = 'live';

/** @type {VbsDay[]} */
export const DEFAULT_DAYS = [
  {
    id: 'day-1',
    title: 'Come To Jesus',
    verse_reference: 'Matthew 11:28',
    verse_text: 'Come to me, all you who are weary and burdened, and I will give you rest.',
    theme_color: '#ff4f8b'
  },
  {
    id: 'day-2',
    title: 'Brave Hearts',
    verse_reference: 'Joshua 1:9',
    verse_text: 'Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.',
    theme_color: '#24b8ff'
  },
  {
    id: 'day-3',
    title: 'Shine Bright',
    verse_reference: 'Matthew 5:16',
    verse_text: 'Let your light shine before others, that they may see your good deeds and glorify your Father in heaven.',
    theme_color: '#ffc928'
  }
];

/** @type {GameState} */
export const DEFAULT_STATE = {
  mode: 'game',
  sub_mode: 'verse_reveal',
  scores: { daniel: 0, ruth: 0 },
  animation: null,
  sound_enabled: true,
  lyrics: { url: 'https://example.com' },
  active_day: 'day-1',
  verse_reveal: { revealed_count: 0 },
  updated_at: null
};

/** @type {SyncStatus} */
const emptyStatus = {
  connected: false,
  loading: true,
  saving: false,
  error: null,
  feedback: ''
};

/** @type {import('svelte/store').Writable<GameState>} */
export const gameState = writable(DEFAULT_STATE);
/** @type {import('svelte/store').Writable<VbsDay[]>} */
export const vbsDays = writable(DEFAULT_DAYS);
/** @type {import('svelte/store').Writable<SyncStatus>} */
export const syncStatus = writable(emptyStatus);

export const activeDay = derived([gameState, vbsDays], ([$gameState, $vbsDays]) => {
  return $vbsDays.find((day) => day.id === $gameState.active_day) ?? $vbsDays[0] ?? DEFAULT_DAYS[0];
});

let initialized = false;
/** @type {any} */
let gameChannel;
/** @type {any} */
let daysChannel;

/** @param {Partial<GameState> | null | undefined} value */
function normalizeState(value) {
  const incomingScores = /** @type {Partial<Record<Team | 'david', number>>} */ (value?.scores ?? {});
  const migratedScores = {
    ...incomingScores,
    daniel: incomingScores.daniel ?? incomingScores.david ?? DEFAULT_STATE.scores.daniel
  };
  delete migratedScores.david;

  return {
    ...DEFAULT_STATE,
    ...(value ?? {}),
    scores: {
      ...DEFAULT_STATE.scores,
      ...migratedScores
    },
    lyrics: {
      ...DEFAULT_STATE.lyrics,
      ...(value?.lyrics ?? {})
    },
    verse_reveal: {
      ...DEFAULT_STATE.verse_reveal,
      ...(value?.verse_reveal ?? {})
    }
  };
}

/** @param {string} feedback */
function announce(feedback) {
  syncStatus.update((status) => ({ ...status, feedback }));
  window.setTimeout(() => {
    syncStatus.update((status) => (status.feedback === feedback ? { ...status, feedback: '' } : status));
  }, 1600);
}

/** @param {Partial<GameState> | ((state: GameState) => Partial<GameState>)} patchOrUpdater */
function localPatch(patchOrUpdater) {
  const current = get(gameState);
  const nextPatch = typeof patchOrUpdater === 'function' ? patchOrUpdater(current) : patchOrUpdater;
  return normalizeState({ ...current, ...nextPatch, updated_at: new Date().toISOString() });
}

/**
 * @param {GameState} nextState
 * @param {string} [feedback]
 */
async function saveState(nextState, feedback = 'Updated') {
  gameState.set(nextState);

  if (!isSupabaseConfigured || !supabase) {
    syncStatus.set({ ...emptyStatus, loading: false, error: 'Supabase env vars are missing. Running locally only.', feedback });
    return nextState;
  }

  syncStatus.update((status) => ({ ...status, saving: true, error: null }));
  const { data, error } = await supabase
    .from('game_state')
    .upsert({ id: STATE_ROW_ID, state: nextState, updated_at: nextState.updated_at }, { onConflict: 'id' })
    .select('state')
    .single();

  if (error) {
    syncStatus.update((status) => ({ ...status, saving: false, error: error.message, feedback: '' }));
    throw error;
  }

  const savedState = normalizeState(data?.state ?? nextState);
  gameState.set(savedState);
  syncStatus.update((status) => ({ ...status, saving: false, connected: true, feedback }));
  if (browser) announce(feedback);
  return savedState;
}

/**
 * @param {Partial<GameState> | ((state: GameState) => Partial<GameState>)} patchOrUpdater
 * @param {string} [feedback]
 */
export async function updateGameState(patchOrUpdater, feedback = 'Updated') {
  return saveState(localPatch(patchOrUpdater), feedback);
}

export async function initializeGameState() {
  if (!browser || initialized) return;
  initialized = true;

  if (!isSupabaseConfigured || !supabase) {
    syncStatus.set({ ...emptyStatus, loading: false, error: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable realtime sync.' });
    return;
  }

  syncStatus.update((status) => ({ ...status, loading: true, error: null }));

  const [{ data: stateRow, error: stateError }, { data: daysRows, error: daysError }] = await Promise.all([
    supabase.from('game_state').select('state').eq('id', STATE_ROW_ID).maybeSingle(),
    supabase.from('vbs_days').select('id,title,verse_reference,verse_text,theme_color').order('id')
  ]);

  if (daysRows?.length) vbsDays.set(daysRows);

  if (stateError || daysError) {
    syncStatus.update((status) => ({
      ...status,
      loading: false,
      connected: false,
      error: stateError?.message ?? daysError?.message ?? 'Could not load Supabase state.'
    }));
    return;
  }

  if (stateRow?.state) {
    gameState.set(normalizeState(stateRow.state));
  } else {
    await saveState(normalizeState({ ...DEFAULT_STATE, updated_at: new Date().toISOString() }), 'Live state created');
  }

  gameChannel = supabase
    .channel('game_state_live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'game_state', filter: `id=eq.${STATE_ROW_ID}` },
      (payload) => {
        const incoming = /** @type {{ state?: Partial<GameState> }} */ (payload.new ?? {}).state;
        if (incoming) gameState.set(normalizeState(incoming));
      }
    )
    .subscribe((status) => {
      syncStatus.update((current) => ({
        ...current,
        loading: false,
        connected: status === 'SUBSCRIBED',
        error: status === 'CHANNEL_ERROR' ? 'Realtime subscription failed.' : current.error
      }));
    });

  daysChannel = supabase
    .channel('vbs_days_live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vbs_days' }, async () => {
      if (!supabase) return;
      const { data } = await supabase.from('vbs_days').select('id,title,verse_reference,verse_text,theme_color').order('id');
      if (data?.length) vbsDays.set(data);
    })
    .subscribe();
}

export async function teardownGameState() {
  if (gameChannel && supabase) await supabase.removeChannel(gameChannel);
  if (daysChannel && supabase) await supabase.removeChannel(daysChannel);
  gameChannel = undefined;
  daysChannel = undefined;
  initialized = false;
}

export const actions = {
  /** @param {DisplayMode} mode */
  setMode: (mode) => updateGameState({ mode, animation: 'mode-switch' }, `${mode === 'lyrics' ? 'Lyrics' : 'Game'} mode`),
  /** @param {SubMode} sub_mode */
  setSubMode: (sub_mode) => updateGameState({ sub_mode, animation: 'mode-switch' }, `${sub_mode.replace('_', ' ')} ready`),
  showVerseReveal: () => updateGameState({ mode: 'game', sub_mode: 'verse_reveal', animation: 'mode-switch' }, 'Verse reveal'),
  showScoreboard: () => updateGameState({ mode: 'game', sub_mode: 'quiz', animation: 'mode-switch' }, 'Scoreboard'),
  showGameTime: () => updateGameState({ mode: 'game', sub_mode: 'game_time', animation: 'mode-switch' }, 'Game time'),
  showSkitTime: () => updateGameState({ mode: 'game', sub_mode: 'skit_time', animation: 'mode-switch' }, 'Skit time'),
  /** @param {Team} team @param {number} delta */
  addScore: (team, delta) =>
    updateGameState((state) => ({
      scores: { ...state.scores, [team]: Math.max(0, (state.scores?.[team] ?? 0) + delta) },
      animation: delta > 0 ? `score-${team}` : 'score-update'
    }), `${team} ${delta > 0 ? '+' : ''}${delta}`),
  /** @param {Team} team @param {number} score */
  setScore: (team, score) =>
    updateGameState((state) => ({
      scores: { ...state.scores, [team]: Math.max(0, Math.floor(score)) },
      animation: `score-${team}`
    }), `${team} set to ${Math.max(0, Math.floor(score))}`),
  /** @param {string} animation */
  triggerAnimation: (animation) => updateGameState({ animation }, 'Animation sent'),
  /** @param {boolean} sound_enabled */
  setSoundEnabled: (sound_enabled) => updateGameState({ sound_enabled }, sound_enabled ? 'Sound on' : 'Sound muted'),
  resetAnimation: () => updateGameState({ animation: null }, ''),
  revealNextWord: () =>
    updateGameState((state) => ({
      verse_reveal: { revealed_count: (state.verse_reveal?.revealed_count ?? 0) + 1 },
      animation: 'word-reveal'
    }), 'Word revealed'),
  hideLastWord: () =>
    updateGameState((state) => ({
      verse_reveal: { revealed_count: Math.max(0, (state.verse_reveal?.revealed_count ?? 0) - 1) },
      animation: 'word-reveal'
    }), 'Word hidden'),
  resetVerse: () => updateGameState({ verse_reveal: { revealed_count: 0 }, animation: 'flash' }, 'Verse reset'),
  /** @param {string} active_day */
  setActiveDay: (active_day) =>
    updateGameState({ active_day, verse_reveal: { revealed_count: 0 }, animation: 'mode-switch' }, 'Day switched'),
  /** @param {string} url */
  setLyricsUrl: (url) => updateGameState((state) => ({ lyrics: { ...state.lyrics, url } }), 'Lyrics URL saved')
};
