<script lang="ts">
  /**
   * « What's new » (S-115) : les changelogs des versions stables publiées depuis l'installée, la plus récente
   * d'abord. Le corps de chaque release est du Markdown venu d'un tiers : rendu par `markdown-it` avec
   * `html: false` (le HTML brut s'affiche comme texte, jamais interprété). Un lien s'ouvre dans le navigateur du
   * système par `openChangelogLink`, jamais dans la webview. `Open release page` et Close (Échap).
   */
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import X from "@lucide/svelte/icons/x";
  import MarkdownIt from "markdown-it";
  import { commands, type ReleaseView } from "../bindings";
  import { restoreFocus } from "../restoreFocus";

  let {
    releases,
    onopen,
    onclose,
    onlinkerror,
  }: {
    /** Versions de la dernière vérification, de la plus récente à la plus ancienne. */
    releases: ReleaseView[];
    /** `Open release page` : la page de la release la plus récente. */
    onopen: () => void;
    /** Close ou Échap. */
    onclose: () => void;
    /** Un lien refusé ou impossible à ouvrir : message d'une ligne. */
    onlinkerror?: (message: string) => void;
  } = $props();

  // `html: false` toujours : jamais `true`, jamais d'option qui laisse passer du HTML. La validation de liens de
  // `markdown-it` (qui refuse `javascript:`, `vbscript:`, `file:`, `data:`) ne s'assouplit pas.
  const markdown = new MarkdownIt({ html: false });

  const rendered = $derived(
    releases.map((release) => ({
      version: release.version,
      html: markdown.render(release.notes),
    })),
  );

  let dialog: HTMLElement | undefined = $state();

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  /** Clic sur un lien de la zone de contenu (délégation) : navigateur du système, jamais la webview. */
  function openLinks(node: HTMLElement) {
    const onclick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link === null || !node.contains(link)) return;
      event.preventDefault();
      const href = link.getAttribute("href") ?? "";
      void commands.openChangelogLink(href).then((result) => {
        if (result?.status === "error") onlinkerror?.(result.error);
      });
    };
    node.addEventListener("click", onclick);
    return () => node.removeEventListener("click", onclick);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onclose();
    } else if (event.key === "Tab") {
      // Le focus reste dans le dialogue : la zone défilante, `Open release page`, Close.
      const stops = [
        ...(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled), [tabindex='0']") ?? []),
      ];
      if (stops.length === 0) return;
      event.preventDefault();
      const index = stops.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      const next = index === -1 ? (step === 1 ? 0 : stops.length - 1) : index + step;
      stops[(next + stops.length) % stops.length].focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="backdrop" use:restoreFocus>
  <div
    class="dialog"
    bind:this={dialog}
    role="dialog"
    aria-modal="true"
    aria-labelledby="changelog-title"
  >
    <h2 id="changelog-title">What's new</h2>
    <!-- Zone défilante : atteignable au clavier (`tabindex="0"`) pour défiler sans souris. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="content" role="region" aria-label="Changelog" tabindex="0" {@attach openLinks}>
      {#each rendered as release (release.version)}
        <section>
          <h3>{release.version}</h3>
          <!-- eslint-disable-next-line svelte/no-at-html-tags -- le HTML brut du corps est échappé par `html: false`, et `markdown-it` refuse les adresses `javascript:` -->
          {@html release.html}
        </section>
      {/each}
    </div>
    <div class="choices">
      <button type="button" onclick={onopen}>
        <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" />Open release page
      </button>
      <button type="button" use:focusOnMount onclick={onclose}>
        <X size={16} strokeWidth={1.8} aria-hidden="true" />Close
      </button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    /* Au-dessus du graphe, des menus, de DiffView et du bandeau. */
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface);
    background: color-mix(in srgb, var(--surface) 70%, transparent);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(520px, calc(100vw - 32px));
    box-sizing: border-box;
    padding: 16px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
  }

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  .content {
    box-sizing: border-box;
    max-height: 240px;
    overflow-y: auto;
    padding: 8px;
    border: 1px solid var(--border);
    border-radius: 7px;
    overflow-wrap: anywhere;
  }

  .content:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  section + section {
    margin-top: 12px;
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }

  h3 {
    margin: 0 0 4px;
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 600;
  }

  /* Le HTML du Markdown est inséré par `{@html}` : hors de la portée des styles du composant. */
  .content :global(h1),
  .content :global(h2),
  .content :global(h3),
  .content :global(h4),
  .content :global(h5),
  .content :global(h6) {
    margin: 8px 0 4px;
    font-size: 13px;
    font-weight: 600;
  }

  .content :global(p),
  .content :global(ul),
  .content :global(ol),
  .content :global(pre) {
    margin: 4px 0;
  }

  .content :global(ul),
  .content :global(ol) {
    padding-left: 20px;
  }

  .content :global(a) {
    color: var(--link);
  }

  .content :global(code),
  .content :global(pre) {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .content :global(pre) {
    overflow-x: auto;
  }

  .choices {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 4px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }
</style>
