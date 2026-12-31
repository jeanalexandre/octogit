<script lang="ts">
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import Copy from "@lucide/svelte/icons/copy";
  import Download from "@lucide/svelte/icons/download";
  import Plus from "@lucide/svelte/icons/plus";
  import Save from "@lucide/svelte/icons/save";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Upload from "@lucide/svelte/icons/upload";
  import X from "@lucide/svelte/icons/x";
  import { onMount, tick, untrack } from "svelte";
  import type { CustomPaletteView, Palettes } from "../bindings";
  import PaletteMenu from "../components/PaletteMenu.svelte";
  import PalettePreview from "../components/PalettePreview.svelte";
  import ReasonTip from "../components/ReasonTip.svelte";
  import { OVERLAYS } from "../overlays";
  import {
    blocker,
    BUILT_IN,
    contrastText,
    failures,
    freeName,
    INTERFACE_TOKENS,
    isHexColor,
    lowText,
    modeOf,
    SYNTAX_TOKENS,
    TOKENS,
    type Mode,
  } from "../palette";
  import { exportText, fileName, parseFile } from "../paletteFile";
  import { restoreFocus } from "../restoreFocus";
  import { emit } from "../toasts.svelte";

  /**
   * Palettes personnelles : liste à gauche (Neon et Kraken en lecture seule), couleurs, contrastes et aperçu à droite.
   * Seul l'aperçu prend les couleurs du brouillon ; l'écran garde celles de la palette active, donc reste lisible.
   */
  let {
    palettes,
    chosen,
    theme,
    halo,
    onsave,
    ondelete,
    onexport,
    onimport,
    onclose,
  }: {
    /** Palettes personnelles, par ordre alphabétique. */
    palettes: CustomPaletteView[];
    /** Palette choisie pour chaque thème. */
    chosen: Palettes;
    /** Thème effectif : l'écran s'ouvre sur sa palette. */
    theme: Mode;
    /** Case Halo cochée. */
    halo: boolean;
    /** Enregistre (`id` vide : crée) et rend la palette enregistrée, ou rejette avec un message. */
    onsave: (palette: CustomPaletteView) => Promise<CustomPaletteView>;
    /** Supprime la palette `id`, ou rejette avec un message. */
    ondelete: (id: string) => Promise<void>;
    /** Fait choisir où écrire `text`, `name` proposé ; rejette avec un message si l'écriture échoue. */
    onexport: (name: string, text: string) => Promise<unknown>;
    /** Fait choisir un fichier et rend son texte (`null` : annulé), ou rejette avec un message. */
    onimport: () => Promise<string | null>;
    onclose: () => void;
  } = $props();

  const all = $derived([...BUILT_IN, ...palettes]);
  const find = (id: string) => all.find((p) => p.id === id) ?? all[0];

  const copy = (p: CustomPaletteView): CustomPaletteView => ({ ...p, colors: { ...p.colors } });
  /** Palette à l'écran ; `id` vide : nouvelle, pas encore enregistrée. Ses couleurs sont les textes saisis, valides ou non. */
  let draft: CustomPaletteView = $state(
    untrack(() => {
      const id = chosen[theme];
      return copy(find(id === "neon" || id === "kraken" ? `${id}-${theme}` : id));
    }),
  );
  /** Le brouillon tel qu'il s'est ouvert. */
  let opened: CustomPaletteView = $state.raw(untrack(() => copy(draft)));
  /** Dernière couleur valide de chaque token : aperçu, sélecteurs et contrastes. */
  let colors = $state(untrack(() => ({ ...draft.colors })));

  const readOnly = $derived(BUILT_IN.some((p) => p.id === draft.id));
  const dirty = $derived(
    draft.name !== opened.name || TOKENS.some((t) => draft.colors[t] !== opened.colors[t]),
  );
  const reason = $derived(blocker(draft, palettes));
  const low = $derived(failures(colors));
  const mode = $derived(modeOf(colors));
  const LABEL = { dark: "Dark palette", light: "Light palette" };
  /** Thème qui utilise la palette ouverte, s'il y en a un. */
  const usedBy = $derived((["dark", "light"] as const).find((m) => chosen[m] === draft.id));
  const backToNeon = $derived(usedBy ? `the ${usedBy} theme goes back to Neon` : null);
  /** Ce que Save changera d'autre : la palette passe de l'autre côté. */
  const move = $derived(
    draft.id === "" || modeOf(opened.colors) === mode
      ? null
      : `After Save, this palette moves to “${LABEL[mode]}”${backToNeon ? ` and ${backToNeon}` : ""}.`,
  );
  const deleteReason = $derived(
    readOnly
      ? "Neon and Kraken cannot be deleted."
      : draft.id === ""
        ? "This palette is not saved yet."
        : null,
  );

  const exportReason = $derived(
    readOnly
      ? "Built-in palettes cannot be exported."
      : draft.id === "" || dirty
        ? "Save changes first."
        : null,
  );

  const PARTS = [
    { name: "Interface", tokens: INTERFACE_TOKENS },
    { name: "Syntax", tokens: SYNTAX_TOKENS },
  ];

  /** Dialogue ouvert : confirmation de Delete palette, ou sortie avec modifications (`then` : ce qui l'attend). */
  let asking: { delete: true } | { delete: false; then: () => void } | null = $state.raw(null);
  let dialog: HTMLElement | undefined = $state();
  let nameField: HTMLInputElement | undefined = $state();
  let list: HTMLElement | undefined = $state();
  let saving = false;
  /** Sélecteur de fichier du système ouvert : il ne bloque pas la fenêtre partout, l'écran attend donc sa réponse. */
  let choosing = $state(false);

  onMount(() => list?.querySelector<HTMLElement>('[aria-current="true"]')?.focus());

  function show(palette: CustomPaletteView) {
    draft = copy(palette);
    opened = copy(palette);
    colors = { ...palette.colors };
  }

  function setColor(token: string, text: string) {
    draft.colors[token] = text;
    if (isHexColor(text)) colors[token] = text.toLowerCase();
  }

  /** Fait `then`, après confirmation si le brouillon a des modifications non enregistrées. */
  function leave(then: () => void) {
    if (dirty) asking = { delete: false, then };
    else then();
  }

  /** Les palettes sont relues par leur `id` après la confirmation : Save a pu changer leurs couleurs. */
  const select = (id: string) => leave(() => show(find(id)));

  const startFrom = (id: string) =>
    leave(async () => {
      show({ id: "", name: "", colors: find(id).colors });
      await tick();
      nameField?.focus();
    });

  function copyFrom(id: string, tokens: string[]) {
    for (const token of tokens) setColor(token, find(id).colors[token]);
  }

  /** Enregistre le brouillon ; un échec le garde et rend `false`. */
  async function save(): Promise<boolean> {
    if (reason !== null || saving) return false;
    saving = true;
    try {
      show(
        await onsave({ id: draft.id, name: draft.name.trim(), colors: $state.snapshot(colors) }),
      );
      return true;
    } catch (failure) {
      emit({ variant: "error", text: String(failure) });
      return false;
    } finally {
      saving = false;
    }
  }

  async function saveThen(then: () => void) {
    const saved = await save();
    asking = null;
    if (saved) then();
  }

  async function confirmDelete() {
    try {
      await ondelete(draft.id);
      show(find(`neon-${theme}`));
    } catch (failure) {
      emit({ variant: "error", text: String(failure) });
    }
    asking = null;
  }

  /** Fait `work`, qui ouvre le sélecteur de fichier ; un refus s'affiche, le focus revient sur `button`. */
  async function withFile(button: HTMLElement, work: () => Promise<unknown>) {
    choosing = true;
    try {
      await work();
    } catch (failure) {
      emit({ variant: "error", text: String(failure) });
    }
    choosing = false;
    await tick();
    button.focus();
  }

  /** Une palette importée s'ouvre en brouillon, enregistré aussitôt si rien ne s'y oppose. */
  async function importFile() {
    const text = await onimport();
    if (text === null) return;
    const { name, colors } = parseFile(text);
    show({ id: "", name: freeName(name, palettes), colors });
    // Rien de ce brouillon n'est enregistré : même sans nom, il ne se quitte pas sans confirmation.
    opened = { id: "", name: "", colors: {} };
    await save();
  }

  function focusOnMount(node: HTMLElement) {
    node.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (asking !== null && event.key === "Tab") {
      const buttons = [...(dialog?.querySelectorAll<HTMLElement>("button") ?? [])];
      event.preventDefault();
      const at = buttons.indexOf(document.activeElement as HTMLElement);
      const step = event.shiftKey ? -1 : 1;
      buttons[at === -1 ? 0 : (at + step + buttons.length) % buttons.length].focus();
    }
    if (event.key !== "Escape" || event.defaultPrevented || choosing) return;
    if (asking !== null) {
      event.preventDefault();
      asking = null;
    } else if (!document.querySelector(OVERLAYS)) {
      event.preventDefault();
      leave(onclose);
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="palettes" use:restoreFocus>
  <div class="page" inert={asking !== null || choosing}>
    <header>
      <button type="button" class="control" onclick={() => leave(onclose)}>
        <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />History <kbd>Esc</kbd>
      </button>
      <h1>Settings / Palettes</h1>
      <!-- En haut : un `Toast` d'erreur, en bas à gauche, cacherait Import… juste après un refus. -->
      <button
        type="button"
        class="control"
        onclick={({ currentTarget }) => leave(() => void withFile(currentTarget, importFile))}
      >
        <Download size={16} strokeWidth={1.8} aria-hidden="true" />Import…
      </button>
      <ReasonTip reason={exportReason} placement="below" align="end">
        {#snippet children(tip)}
          <button
            type="button"
            class="control"
            aria-disabled={exportReason !== null}
            {...tip}
            onclick={({ currentTarget }) => {
              if (exportReason === null)
                void withFile(currentTarget, () =>
                  onexport(fileName(draft.name), exportText(draft)),
                );
            }}
          >
            <Upload size={16} strokeWidth={1.8} aria-hidden="true" />Export…
          </button>
        {/snippet}
      </ReasonTip>
    </header>

    <nav>
      <ul aria-label="Palettes" bind:this={list}>
        {#each all as { id, name } (id)}
          <li>
            <button
              type="button"
              class="entry"
              aria-current={id === draft.id}
              title={name}
              onclick={() => {
                if (id !== draft.id) select(id);
              }}
            >
              {name}
            </button>
          </li>
        {/each}
      </ul>
      <PaletteMenu up palettes={all} onchoose={startFrom}>
        <Plus size={16} strokeWidth={1.8} aria-hidden="true" />New palette
      </PaletteMenu>
      <ReasonTip reason={deleteReason}>
        {#snippet children(tip)}
          <button
            type="button"
            class="control"
            aria-disabled={deleteReason !== null}
            {...tip}
            onclick={() => {
              if (deleteReason === null) asking = { delete: true };
            }}
          >
            <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />Delete palette
          </button>
        {/snippet}
      </ReasonTip>
    </nav>

    <form
      onsubmit={(event) => {
        event.preventDefault();
        if (!readOnly) void save();
      }}
    >
      <div class="top">
        <div class="head">
          <label class="name">
            Name
            <input
              type="text"
              bind:this={nameField}
              bind:value={draft.name}
              readonly={readOnly}
              autocomplete="off"
              spellcheck="false"
            />
          </label>
          {#if readOnly}
            <span class="muted">Read-only. New palette can start from it.</span>
          {:else}
            <ReasonTip {reason} placement="below" align="end">
              {#snippet children(tip)}
                <button
                  type="submit"
                  class="control primary"
                  aria-disabled={reason !== null}
                  {...tip}
                >
                  <Save size={16} strokeWidth={1.8} aria-hidden="true" />Save
                </button>
              {/snippet}
            </ReasonTip>
          {/if}
        </div>
        <p class="side" role="status"><strong>{LABEL[mode]}</strong> {move ?? ""}</p>
      </div>

      {#each PARTS as { name, tokens } (name)}
        <fieldset>
          <legend>{name}</legend>
          {#if !readOnly}
            <PaletteMenu
              palettes={all.filter((p) => p.id !== draft.id)}
              onchoose={(id) => copyFrom(id, tokens)}
            >
              <Copy size={16} strokeWidth={1.8} aria-hidden="true" />Copy from…
            </PaletteMenu>
          {/if}
          <div class="colors">
            {#each tokens as token (token)}
              <div class="color">
                {#if readOnly}
                  <span class="swatch" style:background={colors[token]}></span>
                {:else}
                  <input
                    type="color"
                    class="swatch"
                    aria-label="Pick {token}"
                    value={colors[token]}
                    oninput={(event) => setColor(token, event.currentTarget.value)}
                  />
                {/if}
                <label for="color-{token}">{token}</label>
                <input
                  type="text"
                  id="color-{token}"
                  class="hex"
                  value={draft.colors[token]}
                  readonly={readOnly}
                  aria-invalid={!isHexColor(draft.colors[token])}
                  autocomplete="off"
                  spellcheck="false"
                  oninput={(event) => setColor(token, event.currentTarget.value)}
                />
              </div>
            {/each}
          </div>
        </fieldset>
      {/each}
    </form>

    <div class="result">
      <PalettePreview {colors} {halo} />
      <section aria-label="Contrasts">
        <h2>Contrasts</h2>
        <!-- Toujours là : un lecteur d'écran lit le nombre quand il change, pas la liste entière. -->
        <p class="muted" aria-live="polite">{lowText(low.length)}</p>
        {#if low.length > 0}
          <ul>
            {#each low as contrast (`${contrast.front} on ${contrast.on}`)}
              <li>{contrastText(contrast)}</li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>
  </div>

  {#if asking !== null}
    {@const ask = asking}
    <div class="backdrop" use:restoreFocus>
      <div
        class="dialog"
        bind:this={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="palette-dialog-title"
      >
        <h2 id="palette-dialog-title">
          {#if ask.delete}
            Delete palette {opened.name}?
          {:else}
            Discard changes to {draft.id === "" ? "the new palette" : `palette ${opened.name}`}?
          {/if}
        </h2>
        {#if ask.delete}
          <p>
            This cannot be undone.
            {#if usedBy}The {usedBy} theme goes back to Neon.{/if}
          </p>
        {:else if move}
          <p>{move}</p>
        {/if}
        <div class="choices">
          <button type="button" class="control" use:focusOnMount onclick={() => (asking = null)}>
            <X size={16} strokeWidth={1.8} aria-hidden="true" />Cancel
          </button>
          {#if ask.delete}
            <button type="button" class="control danger" onclick={confirmDelete}>
              <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />Delete palette
            </button>
          {:else}
            <button
              type="button"
              class="control"
              onclick={() => {
                const { then } = ask;
                asking = null;
                then();
              }}
            >
              <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />Discard
            </button>
            <ReasonTip {reason} align="end">
              {#snippet children(tip)}
                <button
                  type="button"
                  class="control primary"
                  aria-disabled={reason !== null}
                  {...tip}
                  onclick={() => {
                    if (reason === null) void saveThen(ask.then);
                  }}
                >
                  <Save size={16} strokeWidth={1.8} aria-hidden="true" />Save
                </button>
              {/snippet}
            </ReasonTip>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</main>

<style>
  .page {
    display: grid;
    grid-template: auto minmax(0, 1fr) / 220px minmax(0, 1fr) minmax(0, 1fr);
    height: calc(100vh - var(--banner-h, 0px));
    background: var(--surface);
    color: var(--ink);
  }

  header {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-raised);
  }

  h1,
  h2 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
  }

  h1 {
    margin-right: auto;
  }

  p {
    margin: 0;
  }

  kbd {
    color: var(--muted);
    font: inherit;
  }

  .muted {
    color: var(--muted);
  }

  .control {
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }

  .primary {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
    font-weight: 600;
  }

  .danger {
    border-color: var(--danger);
    background: var(--danger);
    color: var(--on-label);
    font-weight: 600;
  }

  .control[aria-disabled="true"] {
    border-color: var(--border);
    background: var(--surface-raised);
    color: var(--muted);
    cursor: default;
  }

  nav {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-right: 1px solid var(--border);
    background: var(--surface-raised);
  }

  /* L'infobulle, plus large que le bouton, s'ouvre vers la droite : la barre est collée au bord gauche. */
  nav :global(.tooltip) {
    left: 0;
    transform: none;
  }

  nav .control {
    width: 100%;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  nav ul {
    flex: 1;
    min-height: 0;
    /* Place pour l'anneau de focus, que le défilement couperait. */
    margin: -4px;
    padding: 4px;
    overflow-y: auto;
  }

  .entry {
    overflow: hidden;
    width: 100%;
    padding: 8px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .entry[aria-current="true"] {
    background: var(--selection);
    font-weight: 600;
  }

  form,
  .result {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    padding: 16px;
    overflow-y: auto;
  }

  .result {
    border-left: 1px solid var(--border);
  }

  /* Save, sa raison et ce qu'il changera restent à l'écran quand les couleurs défilent. */
  .top {
    position: sticky;
    z-index: 5;
    top: -16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: -16px -16px 0;
    padding: 16px 16px 0;
    background: var(--surface);
  }

  form {
    /* Un champ atteint au clavier ne se cache pas sous `.top`. */
    scroll-padding-top: 120px;
  }

  .head {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 12px;
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
  }

  input[type="text"] {
    box-sizing: border-box;
    padding: 4px 8px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    font: inherit;
  }

  input[readonly] {
    border-color: var(--border);
    background: var(--surface-raised);
  }

  input[aria-invalid="true"] {
    border-color: var(--danger);
    outline-color: var(--danger);
  }

  .side {
    min-height: 32px;
  }

  fieldset {
    margin: 0;
    padding: 8px 12px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
  }

  legend {
    padding: 0 4px;
    font-weight: 600;
  }

  .colors {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 6px 20px;
    margin-top: 8px;
  }

  .color {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .color label {
    flex: 1;
    white-space: nowrap;
  }

  /* Bordure de la palette active : la pastille se voit quelle que soit sa couleur. */
  .swatch {
    box-sizing: border-box;
    flex: none;
    width: 28px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: 4px;
    background: transparent;
    cursor: pointer;
  }

  .swatch::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .swatch::-webkit-color-swatch {
    border: 0;
  }

  span.swatch {
    cursor: default;
  }

  .hex {
    width: 84px;
    font-family: var(--font-mono);
    font-size: 12px;
  }

  section ul {
    margin-top: 6px;
    line-height: 1.6;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--surface) 70%, transparent);
  }

  .dialog {
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-sizing: border-box;
    width: min(460px, calc(100vw - 32px));
    padding: 16px;
    border: 2px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface);
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .choices {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
