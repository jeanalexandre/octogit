<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * Bouton qui ouvre la liste des palettes et rend celle qu'on choisit : point de départ de « New palette », source de
   * « Copy from… ». Flèches entre les entrées ; Échap ou un clic ailleurs ferme sans rien choisir.
   */
  let {
    palettes,
    up = false,
    onchoose,
    children,
  }: {
    palettes: { id: string; name: string }[];
    /** Le menu s'ouvre au-dessus du bouton (bouton collé au bas de la fenêtre). */
    up?: boolean;
    onchoose: (id: string) => void;
    /** Icône et libellé du bouton. */
    children: Snippet;
  } = $props();

  let open = $state(false);
  let root: HTMLElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();

  $effect(() => {
    if (open) root?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  });

  function choose(id: string) {
    open = false;
    button?.focus();
    onchoose(id);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      // Échap ne ferme que le menu, pas l'écran.
      event.preventDefault();
      open = false;
      button?.focus();
    } else if (event.key === "Tab") {
      open = false;
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    }
  }
</script>

<svelte:window
  onclick={(event) => {
    if (open && !root?.contains(event.target as Node)) open = false;
  }}
/>

<span class="wrap" bind:this={root}>
  <button
    type="button"
    class="control"
    bind:this={button}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    {@render children()}
  </button>
  {#if open}
    <div class="menu" class:up role="menu" tabindex="-1" {onkeydown}>
      {#each palettes as { id, name } (id)}
        <button type="button" role="menuitem" onclick={() => choose(id)}>{name}</button>
      {/each}
    </div>
  {/if}
</span>

<style>
  .wrap {
    position: relative;
    display: inline-flex;
  }

  .control {
    width: 100%;
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  .menu {
    position: absolute;
    z-index: 10;
    top: calc(100% + 4px);
    left: 0;
    box-sizing: border-box;
    min-width: 200px;
    max-width: 320px;
    max-height: 50vh;
    overflow-y: auto;
    padding: 4px 0;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .menu.up {
    top: auto;
    bottom: calc(100% + 4px);
  }

  .menu button {
    display: block;
    width: 100%;
    overflow: hidden;
    padding: 6px 12px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--selection);
  }

  .menu button:focus-visible {
    outline-offset: -2px;
  }
</style>
