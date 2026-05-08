<script>
  import { onMount } from 'svelte';
  import { activeDay, actions, gameState, initializeGameState, syncStatus, vbsDays } from '$lib/stores/gameState';

  /** @typedef {'daniel' | 'ruth'} Team */
  /** @type {Team[]} */
  const teams = ['ruth', 'daniel'];

  let lyricsUrl = '';
  let busy = '';
  let editingScore = '';
  /** @type {Record<Team, string>} */
  let scoreInputs = { daniel: '0', ruth: '0' };

  onMount(() => {
    initializeGameState();
  });

  $: lyricsUrl = $gameState.lyrics?.url ?? '';
  $: {
    for (const team of teams) {
      const liveScore = String($gameState.scores?.[team] ?? 0);
      if (editingScore !== team && scoreInputs[team] !== liveScore) {
        scoreInputs = { ...scoreInputs, [team]: liveScore };
      }
    }
  }

  /**
   * @param {string} label
   * @param {() => Promise<unknown>} action
   */
  async function run(label, action) {
    busy = label;
    try {
      await action();
    } finally {
      busy = '';
    }
  }

  /** @param {{ verse_text?: string } | null | undefined} day */
  function wordsFor(day) {
    return (day?.verse_text ?? '').trim().split(/\s+/).filter(Boolean);
  }

  /**
   * @param {Team} team
   * @param {Event} event
   */
  function updateScoreInput(team, event) {
    const input = /** @type {HTMLInputElement} */ (event.currentTarget);
    scoreInputs = { ...scoreInputs, [team]: input.value };
  }

  /**
   * @param {Team} team
   * @param {SubmitEvent} event
   */
  async function setScoreFromForm(team, event) {
    event.preventDefault();
    const form = /** @type {HTMLFormElement} */ (event.currentTarget);
    const formData = new FormData(form);
    const rawScore = String(formData.get('score') ?? scoreInputs[team]);
    const score = Number(rawScore);

    scoreInputs = { ...scoreInputs, [team]: rawScore };
    await run(`${team}-set`, () => actions.setScore(team, Number.isFinite(score) ? score : 0));
    editingScore = '';
  }

  /** @param {Team} team */
  function releaseScoreInput(team) {
    window.setTimeout(() => {
      if (editingScore === team) editingScore = '';
    }, 180);
  }
</script>

<svelte:head>
  <title>VBS Controller</title>
</svelte:head>

<main class="controller" style={`--theme: ${$activeDay.theme_color}`}>
  <header>
    <div>
      <p class="eyebrow">Live Controller</p>
      <h1>{$activeDay.title}</h1>
      <span>{$activeDay.verse_reference}</span>
    </div>
    <div class:online={$syncStatus.connected} class="status">
      {$syncStatus.connected ? 'Realtime Live' : $syncStatus.loading ? 'Connecting' : 'Local Mode'}
    </div>
  </header>

  {#if $syncStatus.error}
    <aside class="notice">{$syncStatus.error}</aside>
  {/if}

  {#if $syncStatus.feedback}
    <aside class="toast">{$syncStatus.feedback}</aside>
  {/if}

  <section class="grid">
    <article class="panel mode-panel">
      <h2>Mode</h2>
      <div class="button-grid two">
        <button
          class:active={$gameState.mode === 'game' && !['game_time', 'skit_time'].includes($gameState.sub_mode)}
          disabled={busy !== ''}
          onclick={() => run('game', actions.showScoreboard)}
        >
          Game
        </button>
        <button class:active={$gameState.mode === 'lyrics'} disabled={busy !== ''} onclick={() => run('lyrics', () => actions.setMode('lyrics'))}>
          Lyrics
        </button>
      </div>
      <button
        class="wide spotlight-button"
        class:active={$gameState.mode === 'game' && $gameState.sub_mode === 'game_time'}
        disabled={busy !== ''}
        onclick={() => run('game-time', actions.showGameTime)}
      >
        Game Time Screen
      </button>
      <button
        class="wide skit-button"
        class:active={$gameState.mode === 'game' && $gameState.sub_mode === 'skit_time'}
        disabled={busy !== ''}
        onclick={() => run('skit-time', actions.showSkitTime)}
      >
        Skit Time Screen
      </button>
      <button
        class="wide"
        class:active={$gameState.mode === 'game' && $gameState.sub_mode === 'quiz'}
        disabled={busy !== ''}
        onclick={() => run('scoreboard-screen', actions.showScoreboard)}
      >
        Scoreboard Screen
      </button>
      <label>
        Lyrics app URL
        <input bind:value={lyricsUrl} placeholder="https://lyrics.example.com/live" />
      </label>
      <button class="wide" disabled={busy !== ''} onclick={() => run('lyrics-url', () => actions.setLyricsUrl(lyricsUrl))}>
        Save Lyrics URL
      </button>
    </article>

    <article class="panel">
      <h2>Active Day</h2>
      <div class="day-list">
        {#each $vbsDays as day}
          <button
            class:active={$gameState.active_day === day.id}
            style={`--day-color: ${day.theme_color}`}
            disabled={busy !== ''}
            onclick={() => run(`day-${day.id}`, () => actions.setActiveDay(day.id))}
          >
            <strong>{day.title}</strong>
            <span>{day.verse_reference}</span>
          </button>
        {/each}
      </div>
    </article>

    <article class="panel score-panel">
      <h2>Scores</h2>
      <div class="teams">
        {#each teams as team}
          <div class="team">
            <h3>{team}</h3>
            <strong>{$gameState.scores?.[team] ?? 0}</strong>
            <form
              class="score-setter"
              onsubmit={(event) => setScoreFromForm(team, event)}
            >
              <label>
                <span class="screen-reader-only">Set {team} score</span>
                <input
                  inputmode="numeric"
                  min="0"
                  name="score"
                  step="1"
                  type="number"
                  value={scoreInputs[team]}
                  onblur={() => releaseScoreInput(team)}
                  onfocus={() => (editingScore = team)}
                  oninput={(event) => updateScoreInput(team, event)}
                />
              </label>
              <button disabled={busy !== ''} type="submit">Set</button>
            </form>
            <div class="score-actions">
              <button disabled={busy !== ''} onclick={() => run(`${team}-minus`, () => actions.addScore(team, -1))}>-1</button>
              <button disabled={busy !== ''} onclick={() => run(`${team}-plus`, () => actions.addScore(team, 1))}>+1</button>
              <button disabled={busy !== ''} onclick={() => run(`${team}-five`, () => actions.addScore(team, 5))}>+5</button>
            </div>
          </div>
        {/each}
      </div>
    </article>

    <article class="panel verse-panel">
      <h2>Verse Reveal</h2>
      <div class="button-grid two reveal-toggle">
        <button
          class:active={$gameState.sub_mode === 'verse_reveal'}
          disabled={busy !== ''}
          onclick={() => run('verse-on', actions.showVerseReveal)}
        >
          On
        </button>
        <button
          class:active={$gameState.sub_mode !== 'verse_reveal'}
          disabled={busy !== ''}
          onclick={() => run('verse-off', actions.showScoreboard)}
        >
          Off
        </button>
      </div>
      <div class="progress">
        <span>{$gameState.verse_reveal?.revealed_count ?? 0}</span>
        <small>/ {wordsFor($activeDay).length} words</small>
      </div>
      <div class="button-grid three">
        <button disabled={busy !== ''} onclick={() => run('hide-word', actions.hideLastWord)}>Back</button>
        <button disabled={busy !== ''} onclick={() => run('reveal-word', actions.revealNextWord)}>Reveal</button>
        <button disabled={busy !== ''} onclick={() => run('reset-verse', actions.resetVerse)}>Reset</button>
      </div>
    </article>

    <article class="panel animation-panel">
      <h2>Animations</h2>
      <div class="button-grid two sound-toggle">
        <button
          class:active={$gameState.sound_enabled}
          disabled={busy !== ''}
          onclick={() => run('sound-on', () => actions.setSoundEnabled(true))}
        >
          Sound On
        </button>
        <button
          class:active={!$gameState.sound_enabled}
          disabled={busy !== ''}
          onclick={() => run('sound-off', () => actions.setSoundEnabled(false))}
        >
          Mute
        </button>
      </div>
      <div class="button-grid three">
        <button disabled={busy !== ''} onclick={() => run('confetti', () => actions.triggerAnimation('confetti'))}>Confetti</button>
        <button disabled={busy !== ''} onclick={() => run('flash', () => actions.triggerAnimation('flash'))}>Flash</button>
        <button disabled={busy !== ''} onclick={() => run('mode-switch', () => actions.triggerAnimation('mode-switch'))}>Switch</button>
      </div>
    </article>
  </section>
</main>

<style>
  .controller {
    min-height: 100vh;
    padding: 24px;
    background:
      linear-gradient(90deg, rgba(255, 255, 255, 0.5) 1px, transparent 1px) 0 0 / 38px 38px,
      linear-gradient(0deg, rgba(255, 255, 255, 0.55) 1px, transparent 1px) 0 0 / 38px 38px,
      linear-gradient(135deg, #fff2ba, #c7fff2 48%, #ffe1ef);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    margin: 0 auto 20px;
    max-width: 1420px;
  }

  .eyebrow,
  h1,
  h2,
  h3 {
    font-family: 'Baloo 2', cursive;
  }

  .eyebrow {
    margin: 0;
    color: #f53378;
    font-size: 1.2rem;
    font-weight: 900;
    text-transform: uppercase;
  }

  h1 {
    margin: 0;
    color: #17324d;
    font-size: clamp(2.25rem, 5vw, 4.4rem);
    line-height: 0.95;
  }

  header span {
    color: #26516f;
    font-size: 1.15rem;
    font-weight: 900;
  }

  .status,
  .notice,
  .toast {
    border-radius: 8px;
    padding: 12px 16px;
    font-weight: 900;
  }

  .status {
    color: #17324d;
    background: white;
    box-shadow: 0 6px 0 #17324d;
  }

  .status.online {
    color: white;
    background: #00a86b;
  }

  .notice,
  .toast {
    max-width: 1420px;
    margin: 0 auto 16px;
  }

  .notice {
    color: #63112f;
    background: #ffd4e2;
  }

  .toast {
    color: #083424;
    background: #bfffdc;
    animation: pop 360ms ease;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 16px;
    max-width: 1420px;
    margin: 0 auto;
  }

  .panel {
    grid-column: span 4;
    padding: 18px;
    border: 4px solid #17324d;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 8px 8px 0 #17324d;
  }

  .score-panel,
  .verse-panel {
    grid-column: span 6;
  }

  h2 {
    margin: 0 0 14px;
    font-size: 2rem;
    line-height: 1;
    color: #17324d;
  }

  button {
    min-height: 70px;
    border: 0;
    border-radius: 8px;
    color: white;
    background: #17324d;
    box-shadow: 0 7px 0 #081c30;
    font-size: 1.2rem;
    font-weight: 1000;
    transition:
      transform 120ms ease,
      box-shadow 120ms ease,
      filter 160ms ease;
  }

  button:active {
    transform: translateY(6px);
    box-shadow: 0 1px 0 #081c30;
  }

  button.active {
    background: var(--theme);
    color: #102235;
    box-shadow: 0 7px 0 #102235;
  }

  .button-grid,
  .score-actions,
  .score-setter {
    display: grid;
    gap: 12px;
  }

  .button-grid.two {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .button-grid.three,
  .score-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .reveal-toggle,
  .sound-toggle {
    margin-bottom: 16px;
  }

  .score-setter {
    grid-template-columns: minmax(0, 1fr) 104px;
    margin-bottom: 12px;
  }

  label {
    display: grid;
    gap: 8px;
    margin: 18px 0 12px;
    color: #26516f;
    font-weight: 900;
  }

  .score-setter label {
    margin: 0;
  }

  input {
    width: 100%;
    min-height: 58px;
    padding: 0 14px;
    border: 3px solid #17324d;
    border-radius: 8px;
    color: #17324d;
    background: #fffdf5;
    font-size: 1rem;
    font-weight: 800;
  }

  .score-setter input {
    min-height: 70px;
    font-family: 'Baloo 2', cursive;
    font-size: 2rem;
    line-height: 1;
    text-align: center;
  }

  .wide {
    width: 100%;
  }

  .spotlight-button {
    margin-top: 12px;
    background: #ffc928;
    color: #102235;
    box-shadow: 0 7px 0 #102235;
  }

  .skit-button {
    margin-top: 12px;
    background: #24b8ff;
    color: #102235;
    box-shadow: 0 7px 0 #102235;
  }

  .day-list {
    display: grid;
    gap: 10px;
  }

  .day-list button {
    display: grid;
    align-content: center;
    justify-items: start;
    min-height: 82px;
    padding: 10px 14px;
    text-align: left;
    background: var(--day-color);
    color: #102235;
  }

  .day-list span {
    font-size: 0.95rem;
  }

  .teams {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .team {
    padding: 14px;
    border-radius: 8px;
    background: #eefbff;
  }

  .team:nth-child(2) {
    background: #fff0f6;
  }

  h3 {
    margin: 0;
    color: #17324d;
    font-size: 1.7rem;
    text-transform: capitalize;
  }

  .team > strong {
    display: block;
    margin: 4px 0 12px;
    font-family: 'Baloo 2', cursive;
    font-size: 4.8rem;
    line-height: 0.9;
  }

  .progress {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 14px;
  }

  .progress span {
    font-family: 'Baloo 2', cursive;
    font-size: 5rem;
    line-height: 0.9;
    color: var(--theme);
    -webkit-text-stroke: 2px #17324d;
  }

  .progress small {
    color: #26516f;
    font-size: 1.3rem;
    font-weight: 900;
  }

  @keyframes pop {
    from {
      transform: scale(0.96);
    }
    to {
      transform: scale(1);
    }
  }

  @media (max-width: 1050px) {
    .panel,
    .score-panel,
    .verse-panel {
      grid-column: span 12;
    }
  }

  @media (max-width: 680px) {
    .controller {
      padding: 16px;
    }

    header,
    .teams,
    .button-grid.three,
    .score-actions,
    .score-setter {
      grid-template-columns: 1fr;
    }

    header {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>
