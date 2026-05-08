<script>
  import { onMount } from 'svelte';
  import { activeDay, actions, gameState, initializeGameState, syncStatus } from '$lib/stores/gameState';

  let activeAnimation = '';
  /** @type {number | undefined} */
  let animationTimer;
  let previousScores = { daniel: 0, ruth: 0 };
  let scoresReady = false;
  let bumpedTeam = '';
  /** @type {{ id: number, team: 'daniel' | 'ruth', diff: number } | null} */
  let scoreBurst = null;
  /** @type {number | undefined} */
  let scoreBurstTimer;
  /** @type {AudioContext | null} */
  let audioContext = null;

  onMount(() => {
    initializeGameState();

    return () => {
      if (animationTimer) window.clearTimeout(animationTimer);
      if (scoreBurstTimer) window.clearTimeout(scoreBurstTimer);
    };
  });

  $: verseWords = ($activeDay.verse_text ?? '').trim().split(/\s+/).filter(Boolean);
  $: revealedCount = Math.min($gameState.verse_reveal?.revealed_count ?? 0, verseWords.length);

  $: if ($gameState.animation) {
    playAnimation($gameState.animation);
  }

  $: {
    const scores = $gameState.scores ?? { daniel: 0, ruth: 0 };
    const ruthDiff = scores.ruth - previousScores.ruth;
    const danielDiff = scores.daniel - previousScores.daniel;

    if (!scoresReady) {
      scoresReady = true;
      previousScores = { ...scores };
    } else if (ruthDiff !== 0) {
      bumpedTeam = 'ruth';
      launchScoreBurst('ruth', ruthDiff);
      previousScores = { ...scores };
    } else if (danielDiff !== 0) {
      bumpedTeam = 'daniel';
      launchScoreBurst('daniel', danielDiff);
      previousScores = { ...scores };
    }
    if (bumpedTeam) window.setTimeout(() => (bumpedTeam = ''), 900);
  }

  /** @param {string} animation */
  function playAnimation(animation) {
    if (activeAnimation === animation) return;
    activeAnimation = animation;
    if (animationTimer) window.clearTimeout(animationTimer);
    animationTimer = window.setTimeout(async () => {
      activeAnimation = '';
      if ($gameState.animation === animation) await actions.resetAnimation();
    }, 1800);
  }

  /**
   * @param {'daniel' | 'ruth'} team
   * @param {number} diff
   */
  function launchScoreBurst(team, diff) {
    if (scoreBurstTimer) window.clearTimeout(scoreBurstTimer);
    scoreBurst = { id: Date.now(), team, diff };
    playScoreSound(diff);
    scoreBurstTimer = window.setTimeout(() => {
      scoreBurst = null;
    }, 2700);
  }

  /** @param {number} diff */
  function playScoreSound(diff) {
    if (!$gameState.sound_enabled || typeof window === 'undefined') return;

    const AudioEngine =
      window.AudioContext ??
      /** @type {typeof AudioContext | undefined} */ (
        /** @type {Window & { webkitAudioContext?: typeof AudioContext }} */ (window).webkitAudioContext
      );
    if (!AudioEngine) return;

    audioContext ??= new AudioEngine();
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch(() => {});
    }

    const now = audioContext.currentTime;
    const master = audioContext.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.28, now + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    master.connect(audioContext.destination);

    if (diff > 0) {
      playTone(master, 523.25, now, 0.18, 'triangle');
      playTone(master, 659.25, now + 0.13, 0.2, 'triangle');
      playTone(master, 783.99, now + 0.28, 0.28, 'triangle');
    } else {
      playTone(master, 349.23, now, 0.24, 'sine');
      playTone(master, 293.66, now + 0.18, 0.28, 'sine');
      playTone(master, 220, now + 0.4, 0.34, 'sine');
    }
  }

  /**
   * @param {GainNode} destination
   * @param {number} frequency
   * @param {number} start
   * @param {number} duration
   * @param {OscillatorType} type
   */
  function playTone(destination, frequency, start, duration, type) {
    if (!audioContext) return;

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.8, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.04);
  }
</script>

<svelte:head>
  <title>VBS Display</title>
</svelte:head>

<main
  class:lyrics-mode={$gameState.mode === 'lyrics'}
  class:flash={activeAnimation === 'flash'}
  class:mode-switch={activeAnimation === 'mode-switch'}
  class="display"
  style={`--theme: ${$activeDay.theme_color}`}
>
  {#if activeAnimation === 'confetti' || activeAnimation?.startsWith('score-')}
    <div class="confetti" aria-hidden="true">
      {#each Array(34) as _, index}
        <i style={`--i: ${index}; --x: ${(index % 11) * 9 + 2}vw; --delay: ${(index % 7) * 70}ms`}></i>
      {/each}
    </div>
  {/if}

  {#if scoreBurst}
    <div class="score-burst-backdrop" aria-hidden="true"></div>
    <div
      class={`score-burst score-burst-${scoreBurst.team}`}
      class:sad-burst={scoreBurst.diff < 0}
      aria-live="polite"
    >
      <div class="burst-ring"></div>
      <strong>{scoreBurst.diff > 0 ? '+' : ''}{scoreBurst.diff}</strong>
      <span>{scoreBurst.team === 'ruth' ? 'Ruth' : 'Daniel'}</span>
    </div>
  {/if}

  {#if $gameState.mode === 'lyrics'}
    <section class="lyrics-frame">
      <iframe title="Lyrics" src={$gameState.lyrics?.url}></iframe>
      <aside class="lyrics-score">
        <span>Ruth {$gameState.scores?.ruth ?? 0}</span>
        <strong>{$activeDay.title}</strong>
        <span>Daniel {$gameState.scores?.daniel ?? 0}</span>
      </aside>
    </section>
  {:else}
    <section
      class:scoreboard-only={$gameState.sub_mode !== 'verse_reveal' && !['game_time', 'skit_time'].includes($gameState.sub_mode)}
      class:game-time-mode={$gameState.sub_mode === 'game_time'}
      class:skit-time-mode={$gameState.sub_mode === 'skit_time'}
      class="game"
    >
      <header>
        <p>{$activeDay.title}</p>
        <h1>{$activeDay.verse_reference}</h1>
        <span class:online={$syncStatus.connected}>{$syncStatus.connected ? 'Live' : 'Waiting'}</span>
      </header>

      {#if $gameState.sub_mode === 'game_time'}
        <section class="special-time-screen game-time-screen" aria-label="Game time">
          <p>Ready?</p>
          <h2>GAME TIME</h2>
          <div class="special-time-scores">
            <span>Ruth {$gameState.scores?.ruth ?? 0}</span>
            <span>Daniel {$gameState.scores?.daniel ?? 0}</span>
          </div>
        </section>
      {:else if $gameState.sub_mode === 'skit_time'}
        <section class="special-time-screen skit-time-screen" aria-label="Skit time">
          <p>Places!</p>
          <h2>SKIT TIME</h2>
          <div class="special-time-scores">
            <span>Ruth {$gameState.scores?.ruth ?? 0}</span>
            <span>Daniel {$gameState.scores?.daniel ?? 0}</span>
          </div>
        </section>
      {:else}
        <section class="scoreboard" aria-label="Scoreboard">
          <article class:bump={bumpedTeam === 'ruth'} class="team ruth">
            <span>Team</span>
            <h2>Ruth</h2>
            <strong>{$gameState.scores?.ruth ?? 0}</strong>
          </article>
          <article class:bump={bumpedTeam === 'daniel'} class="team daniel">
            <span>Team</span>
            <h2>Daniel</h2>
            <strong>{$gameState.scores?.daniel ?? 0}</strong>
          </article>
        </section>
      {/if}

      {#if $gameState.sub_mode === 'verse_reveal'}
        <section class="verse-card" class:word-pop={activeAnimation === 'word-reveal'}>
          <div class="verse-words">
            {#each verseWords as word, index}
              <span class:revealed={index < revealedCount}>{index < revealedCount ? word : '•'.repeat(Math.min(word.length, 8))}</span>
            {/each}
          </div>
        </section>
      {/if}
    </section>
  {/if}
</main>

<style>
  .display {
    min-height: 100vh;
    overflow: hidden;
    color: #102235;
    background:
      linear-gradient(90deg, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 0 0 / 64px 64px,
      linear-gradient(0deg, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 0 0 / 64px 64px,
      linear-gradient(135deg, color-mix(in srgb, var(--theme) 24%, white), #e6fff7 52%, #fff2bd);
  }

  .display.flash::after {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: rgba(255, 255, 255, 0.78);
    animation: flash-out 760ms ease forwards;
  }

  .display.mode-switch .game,
  .display.mode-switch .lyrics-frame {
    animation: stage-in 700ms cubic-bezier(0.2, 0.9, 0.2, 1);
  }

  .game {
    min-height: 100vh;
    display: grid;
    grid-template-rows: auto auto 1fr;
    gap: clamp(18px, 2.8vh, 34px);
    padding: clamp(22px, 3.3vw, 52px);
  }

  header {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px 24px;
    align-items: center;
  }

  header p,
  h1,
  h2,
  .team strong,
  .special-time-screen p {
    font-family: 'Baloo 2', cursive;
  }

  header p {
    grid-column: 1 / -1;
    margin: 0;
    color: #f53378;
    font-size: clamp(2rem, 5vw, 5rem);
    font-weight: 900;
    line-height: 0.9;
  }

  h1 {
    margin: 0;
    color: #17324d;
    font-size: clamp(4rem, 9vw, 10rem);
    line-height: 0.8;
  }

  header span {
    align-self: start;
    padding: 12px 18px;
    border-radius: 8px;
    color: white;
    background: #ff4f8b;
    box-shadow: 0 8px 0 #17324d;
    font-size: clamp(1rem, 2vw, 1.5rem);
    font-weight: 1000;
  }

  header span.online {
    background: #00a86b;
  }

  .scoreboard {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(18px, 3vw, 42px);
  }

  .scoreboard-only {
    grid-template-rows: auto 1fr;
  }

  .scoreboard-only .scoreboard {
    align-self: stretch;
  }

  .scoreboard-only .team {
    min-height: clamp(430px, 62vh, 680px);
  }

  .scoreboard-only .team h2 {
    font-size: clamp(4.5rem, 10vw, 12rem);
  }

  .scoreboard-only .team strong {
    font-size: clamp(10rem, 22vw, 25rem);
  }

  .game-time-mode,
  .skit-time-mode {
    grid-template-rows: auto 1fr;
  }

  .special-time-screen {
    position: relative;
    display: grid;
    place-items: center;
    align-self: stretch;
    min-height: 66vh;
    padding: clamp(24px, 5vw, 76px);
    border: 8px solid #17324d;
    border-radius: 8px;
    overflow: hidden;
    background:
      radial-gradient(circle at 50% 38%, rgba(255, 255, 255, 0.96), transparent 18rem),
      conic-gradient(from 0deg, #ff4f8b, #ffc928, #24b8ff, #47d16c, #ff4f8b);
    box-shadow: 14px 14px 0 #17324d;
    animation: game-time-stage 900ms cubic-bezier(0.2, 0.95, 0.22, 1);
  }

  .skit-time-screen {
    background:
      radial-gradient(circle at 50% 38%, rgba(255, 255, 255, 0.92), transparent 18rem),
      conic-gradient(from 20deg, #17324d, #24b8ff, #ffffff, #ff4f8b, #17324d);
  }

  .special-time-screen::before,
  .special-time-screen::after {
    content: '';
    position: absolute;
    inset: -18%;
    pointer-events: none;
    background:
      linear-gradient(90deg, transparent 46%, rgba(255, 255, 255, 0.75) 47% 53%, transparent 54%),
      linear-gradient(0deg, transparent 46%, rgba(255, 255, 255, 0.62) 47% 53%, transparent 54%);
    animation: game-time-rays 5s linear infinite;
  }

  .special-time-screen::after {
    animation-direction: reverse;
    opacity: 0.55;
  }

  .special-time-screen p,
  .special-time-screen h2,
  .special-time-scores {
    position: relative;
    z-index: 1;
  }

  .special-time-screen p {
    align-self: end;
    margin: 0 0 -0.25em;
    color: #17324d;
    font-size: clamp(2.5rem, 7vw, 7rem);
    font-weight: 1000;
    line-height: 0.85;
    animation: game-time-pop 1.2s ease both;
  }

  .special-time-screen h2 {
    margin: 0;
    color: white;
    font-size: clamp(5.2rem, 16vw, 18rem);
    line-height: 0.72;
    text-align: center;
    text-shadow:
      10px 10px 0 #17324d,
      -5px -5px 0 #17324d,
      5px -5px 0 #17324d,
      -5px 5px 0 #17324d;
    animation: game-time-title 1.1s cubic-bezier(0.2, 1.2, 0.25, 1) both;
  }

  .skit-time-screen h2 {
    color: #ffe985;
  }

  .special-time-scores {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: clamp(12px, 2vw, 28px);
    align-self: start;
    margin-top: clamp(20px, 3vw, 42px);
  }

  .special-time-scores span {
    padding: 0.35em 0.75em;
    border-radius: 8px;
    color: #17324d;
    background: rgba(255, 255, 255, 0.9);
    box-shadow: 0 8px 0 #17324d;
    font-size: clamp(1.5rem, 3vw, 3.6rem);
    font-weight: 1000;
  }

  .team {
    position: relative;
    min-height: clamp(200px, 25vh, 330px);
    padding: clamp(18px, 3vw, 36px);
    border: 6px solid #17324d;
    border-radius: 8px;
    box-shadow: 12px 12px 0 #17324d;
    transition: transform 240ms ease;
  }

  .team.bump {
    animation: score-bump 820ms cubic-bezier(0.22, 1.4, 0.36, 1);
  }

  .daniel {
    background: #bdf2ff;
  }

  .ruth {
    background: #ffd5e8;
  }

  .team span {
    color: #26516f;
    font-size: clamp(1.2rem, 2vw, 2rem);
    font-weight: 1000;
    text-transform: uppercase;
  }

  .team h2 {
    margin: 0;
    color: #17324d;
    font-size: clamp(3rem, 8vw, 8.5rem);
    line-height: 0.78;
  }

  .team strong {
    position: absolute;
    right: clamp(18px, 3vw, 42px);
    bottom: clamp(0px, 2vw, 18px);
    color: white;
    font-size: clamp(7rem, 17vw, 19rem);
    line-height: 0.78;
    text-shadow:
      6px 6px 0 #17324d,
      -3px -3px 0 #17324d,
      3px -3px 0 #17324d,
      -3px 3px 0 #17324d;
  }

  .verse-card {
    display: grid;
    align-items: center;
    min-height: 40vh;
    padding: clamp(28px, 4vw, 62px);
    border: 6px solid #17324d;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 12px 12px 0 #17324d;
  }

  .verse-card.word-pop .revealed:last-of-type {
    animation: word-bounce 700ms ease;
  }

  .verse-words {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: clamp(12px, 1.4vw, 24px);
  }

  .verse-words span {
    min-height: clamp(58px, 7vw, 102px);
    padding: 0.1em 0.24em;
    border-radius: 8px;
    color: #17324d;
    background: #ffe985;
    font-family: 'Baloo 2', cursive;
    font-size: clamp(2.5rem, 5.8vw, 7rem);
    font-weight: 900;
    line-height: 1;
    box-shadow: 0 8px 0 #17324d;
    transition:
      transform 280ms ease,
      filter 280ms ease,
      background 280ms ease;
  }

  .verse-words span:not(.revealed) {
    color: transparent;
    text-shadow: 0 0 0 #8ba2b6;
    background: #dce7ef;
  }

  .lyrics-frame {
    position: relative;
    width: 100vw;
    height: 100vh;
    background: #071522;
  }

  iframe {
    width: 100%;
    height: 100%;
    border: 0;
    background: white;
  }

  .lyrics-score {
    position: absolute;
    left: 24px;
    right: 24px;
    bottom: 24px;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 16px;
    padding: 14px 20px;
    border-radius: 8px;
    color: white;
    background: rgba(8, 22, 37, 0.88);
    font-size: clamp(1.4rem, 2.8vw, 3rem);
    font-weight: 1000;
  }

  .lyrics-score span:last-child {
    text-align: right;
  }

  .lyrics-score strong {
    color: #ffe985;
    font-family: 'Baloo 2', cursive;
    font-size: clamp(1.4rem, 3vw, 3.4rem);
  }

  .confetti {
    position: fixed;
    inset: 0;
    z-index: 10;
    pointer-events: none;
    overflow: hidden;
  }

  .confetti i {
    position: absolute;
    top: -28px;
    left: var(--x);
    width: 18px;
    height: 32px;
    border-radius: 4px;
    background: hsl(calc(var(--i) * 34deg) 92% 58%);
    animation: confetti-fall 1.6s cubic-bezier(0.2, 0.7, 0.3, 1) var(--delay) forwards;
  }

  .score-burst {
    --travel-x: 0vw;
    --travel-y: -25vh;
    position: fixed;
    left: 50%;
    top: 52%;
    z-index: 12;
    display: grid;
    place-items: center;
    width: clamp(220px, 28vw, 460px);
    aspect-ratio: 1;
    pointer-events: none;
    transform: translate(-50%, -50%);
    animation: burst-flight 2.65s cubic-bezier(0.16, 0.95, 0.24, 1) forwards;
  }

  .score-burst-backdrop {
    position: fixed;
    inset: 0;
    z-index: 11;
    pointer-events: none;
    background:
      radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.24), transparent 30rem),
      rgba(7, 17, 29, 0.72);
    animation: score-backdrop 2.65s ease forwards;
    backdrop-filter: blur(5px) saturate(0.85);
  }

  .score-burst-ruth {
    --travel-x: -27vw;
  }

  .score-burst-daniel {
    --travel-x: 27vw;
  }

  .score-burst.sad-burst {
    --travel-y: 17vh;
    animation-name: sad-burst-flight;
  }

  .score-burst strong {
    position: relative;
    z-index: 2;
    color: #ffffff;
    font-family: 'Baloo 2', cursive;
    font-size: clamp(5rem, 13vw, 15rem);
    line-height: 0.8;
    text-shadow:
      8px 8px 0 #17324d,
      -4px -4px 0 #17324d,
      4px -4px 0 #17324d,
      -4px 4px 0 #17324d;
    animation: burst-number 2.65s ease forwards;
  }

  .score-burst.sad-burst strong {
    color: #cfe4ff;
    text-shadow:
      8px 8px 0 #0b1b2d,
      -4px -4px 0 #0b1b2d,
      4px -4px 0 #0b1b2d,
      -4px 4px 0 #0b1b2d;
    animation-name: sad-burst-number;
  }

  .score-burst span {
    position: relative;
    z-index: 2;
    margin-top: -0.5em;
    padding: 0.18em 0.55em;
    border-radius: 8px;
    color: #17324d;
    background: #ffe985;
    font-size: clamp(1.4rem, 3vw, 3.3rem);
    font-weight: 1000;
    box-shadow: 0 8px 0 #17324d;
    animation: burst-label 2.65s ease forwards;
  }

  .score-burst.sad-burst span {
    color: #e9f3ff;
    background: #2c4a68;
    box-shadow: 0 8px 0 #0b1b2d;
  }

  .burst-ring {
    position: absolute;
    inset: 6%;
    border: clamp(10px, 1.5vw, 22px) solid var(--theme);
    border-radius: 50%;
    background:
      radial-gradient(circle, rgba(255, 255, 255, 0.9) 0 36%, transparent 37%),
      conic-gradient(from 0deg, #ff4f8b, #ffc928, #24b8ff, #47d16c, #ff4f8b);
    box-shadow:
      0 0 0 10px #17324d,
      0 0 48px rgba(255, 255, 255, 0.85);
    animation: burst-ring 2.65s ease forwards;
  }

  .score-burst.sad-burst .burst-ring {
    border-color: #78a8dc;
    background:
      radial-gradient(circle, rgba(21, 38, 57, 0.92) 0 36%, transparent 37%),
      conic-gradient(from 180deg, #2c4a68, #78a8dc, #d9e8f8, #406789, #2c4a68);
    box-shadow:
      0 0 0 10px #0b1b2d,
      0 0 42px rgba(120, 168, 220, 0.55);
    animation-name: sad-burst-ring;
  }

  @keyframes confetti-fall {
    to {
      transform: translate3d(calc((var(--i) - 16) * 7px), 110vh, 0) rotate(760deg);
    }
  }

  @keyframes burst-flight {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.35) rotate(-7deg);
    }
    14% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1.15) rotate(3deg);
    }
    58% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1.05) rotate(0deg);
    }
    72% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1) rotate(0deg);
    }
    100% {
      opacity: 0;
      transform: translate(calc(-50% + var(--travel-x)), calc(-50% + var(--travel-y))) scale(0.38) rotate(8deg);
    }
  }

  @keyframes sad-burst-flight {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.35) rotate(6deg);
    }
    14% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1.06) rotate(-3deg);
    }
    58% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1) rotate(0deg);
    }
    72% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(0.96) rotate(0deg);
    }
    100% {
      opacity: 0;
      transform: translate(calc(-50% + var(--travel-x)), calc(-50% + var(--travel-y))) scale(0.3) rotate(-10deg);
    }
  }

  @keyframes burst-number {
    0% {
      transform: scale(0.5);
    }
    16% {
      transform: scale(1.12);
    }
    58% {
      transform: scale(1.04);
    }
    100% {
      transform: scale(0.72);
    }
  }

  @keyframes sad-burst-number {
    0% {
      transform: scale(0.5) translateY(-12px);
    }
    18% {
      transform: scale(1.02) translateY(0);
    }
    58% {
      transform: scale(0.98) translateY(12px);
    }
    100% {
      transform: scale(0.68) translateY(34px);
    }
  }

  @keyframes burst-label {
    0%,
    16% {
      opacity: 0;
      transform: translateY(14px);
    }
    32%,
    72% {
      opacity: 1;
      transform: translateY(0);
    }
    100% {
      opacity: 0;
      transform: translateY(-10px);
    }
  }

  @keyframes burst-ring {
    0% {
      opacity: 0;
      transform: scale(0.35) rotate(0deg);
    }
    18% {
      opacity: 1;
      transform: scale(1) rotate(80deg);
    }
    62% {
      opacity: 1;
      transform: scale(1.08) rotate(180deg);
    }
    100% {
      opacity: 0;
      transform: scale(0.55) rotate(280deg);
    }
  }

  @keyframes sad-burst-ring {
    0% {
      opacity: 0;
      transform: scale(0.35) rotate(0deg);
    }
    20% {
      opacity: 1;
      transform: scale(0.96) rotate(-45deg);
    }
    62% {
      opacity: 0.82;
      transform: scale(1.02) rotate(-130deg);
    }
    100% {
      opacity: 0;
      transform: scale(0.45) rotate(-220deg);
    }
  }

  @keyframes score-backdrop {
    0% {
      opacity: 0;
    }
    14%,
    72% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }

  @keyframes score-bump {
    0%,
    100% {
      transform: scale(1);
      filter: brightness(1);
    }
    35% {
      transform: scale(1.06) rotate(-1deg);
      filter: brightness(1.12);
    }
  }

  @keyframes game-time-stage {
    from {
      opacity: 0;
      transform: scale(0.96) translateY(24px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  @keyframes game-time-title {
    0% {
      opacity: 0;
      transform: scale(0.62) rotate(-5deg);
    }
    72% {
      opacity: 1;
      transform: scale(1.08) rotate(2deg);
    }
    100% {
      opacity: 1;
      transform: scale(1) rotate(0deg);
    }
  }

  @keyframes game-time-pop {
    from {
      opacity: 0;
      transform: translateY(20px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes game-time-rays {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes word-bounce {
    0% {
      transform: scale(0.6) rotate(-4deg);
      filter: brightness(1.4);
    }
    70% {
      transform: scale(1.12) rotate(2deg);
    }
    100% {
      transform: scale(1);
    }
  }

  @keyframes flash-out {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes stage-in {
    from {
      opacity: 0.1;
      transform: translateY(34px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @media (max-width: 780px) {
    header,
    .scoreboard,
    .lyrics-score {
      grid-template-columns: 1fr;
    }

    header span,
    .lyrics-score span:last-child {
      justify-self: start;
      text-align: left;
    }
  }
</style>
