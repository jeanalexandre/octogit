<script lang="ts">
  import { cutPath, splitPath } from "../pathCut";
  import TruncatedText from "./TruncatedText.svelte";

  /**
   * Chemin sur une ligne, coupé dans ses dossiers (`docs/ux/ecrans/communs.md`, « Chemins ») : dossiers en `muted`, nom
   * en `ink`. Coupé, il s'affiche entier en infobulle.
   */
  let {
    path,
    muted = false,
    tooltip = true,
  }: {
    path: string;
    /** Chemin d'un dépôt : le nom reste en `muted`, lui aussi. */
    muted?: boolean;
    /** `false` : la liste a déjà sa propre infobulle (`RepoPicker` pendant une opération). */
    tooltip?: boolean;
  } = $props();
</script>

<TruncatedText text={path} class="path" mono {tooltip}>
  {#snippet shown(fits)}
    {@const parts = fits ? cutPath(path, fits) : splitPath(path)}
    <!-- En contenu CSS : le chemin complet reste le seul texte du document. -->
    <span class="folders" data-text={parts.folders}></span><span
      class={["name", { muted }]}
      data-text={parts.name}
    ></span>
  {/snippet}
</TruncatedText>

<style>
  .folders,
  .muted {
    color: var(--muted);
  }

  .name:not(.muted) {
    color: var(--ink);
  }

  [data-text]::before {
    content: attr(data-text);
  }
</style>
