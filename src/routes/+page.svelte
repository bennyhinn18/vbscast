<script>
  import { goto } from '$app/navigation';
</script>

<main class="home">
  <section class="hero">
    <p>VBS Cast</p>
    <h1>Live Control For Songs, Scores, And Verse Games</h1>
    <div class="links">
      <button onclick={() => goto('/controller')}>Open Controller</button>
      <button onclick={() => goto('/display')}>Open Display</button>
    </div>
  </section>
</main>

<style>
  .home {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 32px;
    background:
      radial-gradient(circle at 18% 18%, rgba(255, 220, 78, 0.75), transparent 24rem),
      radial-gradient(circle at 82% 20%, rgba(0, 194, 255, 0.55), transparent 22rem),
      linear-gradient(135deg, #fff6d8, #e4fff8 52%, #ffe9f2);
  }

  .hero {
    width: min(920px, 100%);
    text-align: center;
  }

  p {
    margin: 0;
    font-family: 'Baloo 2', cursive;
    font-size: clamp(2rem, 6vw, 4rem);
    color: #ff3f87;
  }

  h1 {
    margin: 8px 0 28px;
    font-family: 'Baloo 2', cursive;
    font-size: clamp(2.5rem, 8vw, 6.5rem);
    line-height: 0.92;
    color: #17324d;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 16px;
  }

  button {
    min-height: 72px;
    padding: 0 28px;
    border: 0;
    border-radius: 8px;
    color: white;
    background: #17324d;
    box-shadow: 0 10px 0 #091d31;
    font-size: 1.25rem;
    font-weight: 900;
    transition:
      transform 160ms ease,
      box-shadow 160ms ease;
  }

  button:first-child {
    background: #ff4f8b;
    box-shadow: 0 10px 0 #b91f55;
  }

  button:active {
    transform: translateY(8px);
    box-shadow: 0 2px 0 #091d31;
  }
</style>
