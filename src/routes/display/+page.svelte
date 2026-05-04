<script>
  import { onMount } from 'svelte';
  import { activeDay, actions, gameState, initializeGameState, syncStatus } from '$lib/stores/gameState';

  let activeAnimation = '';
  /** @type {number | undefined} */
  let animationTimer;
  let previousScores = { daniel: 0, ruth: 0 };
  let bumpedTeam = '';

  onMount(() => {
    initializeGameState();

    return () => {
      if (animationTimer) window.clearTimeout(animationTimer);
    };
  });

  $: verseWords = ($activeDay.verse_text ?? '').trim().split(/\s+/).filter(Boolean);
  $: revealedCount = Math.min($gameState.verse_reveal?.revealed_count ?? 0, verseWords.length);

  $: if ($gameState.animation) {
    playAnimation($gameState.animation);
  }

  $: {
    const scores = $gameState.scores ?? { daniel: 0, ruth: 0 };
    if (scores.daniel !== previousScores.daniel) {
      bumpedTeam = 'daniel';
    } else if (scores.ruth !== previousScores.ruth) {
      bumpedTeam = 'ruth';
    }
    previousScores = { ...scores };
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

  {#if $gameState.mode === 'lyrics'}
    <section class="lyrics-frame">
      <iframe title="Lyrics" src={$gameState.lyrics?.url}></iframe>
      <aside class="lyrics-score">
        <span>Daniel {$gameState.scores?.daniel ?? 0}</span>
        <strong>{$activeDay.title}</strong>
        <span>Ruth {$gameState.scores?.ruth ?? 0}</span>
      </aside>
    </section>
  {:else}
    <section class:scoreboard-only={$gameState.sub_mode !== 'verse_reveal'} class="game">
      <header>
        <p>{$activeDay.title}</p>
        <h1>{$activeDay.verse_reference}</h1>
        <span class:online={$syncStatus.connected}>{$syncStatus.connected ? 'Live' : 'Waiting'}</span>
      </header>

      <section class="scoreboard" aria-label="Scoreboard">
        <article class:bump={bumpedTeam === 'daniel'} class="team daniel">
          <span>Team</span>
          <h2>Daniel</h2>
          <strong>{$gameState.scores?.daniel ?? 0}</strong>
        </article>
        <article class:bump={bumpedTeam === 'ruth'} class="team ruth">
          <span>Team</span>
          <h2>Ruth</h2>
          <strong>{$gameState.scores?.ruth ?? 0}</strong>
        </article>
      </section>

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
  .team strong {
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

  @keyframes confetti-fall {
    to {
      transform: translate3d(calc((var(--i) - 16) * 7px), 110vh, 0) rotate(760deg);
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
