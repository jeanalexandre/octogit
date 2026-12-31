<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import Upload from "@lucide/svelte/icons/upload";
  import { cssVariables, modeOf, TINTS, type Colors } from "../palette";
  import type { SyntaxKind } from "../syntax";
  import CommitNode from "./CommitNode.svelte";
  import FileStatusIcon, { type FileStatus } from "./FileStatusIcon.svelte";
  import RefLabel from "./RefLabel.svelte";

  /**
   * Morceaux d'Octogit dans les couleurs d'une palette, sans toucher au reste de l'écran : ses tokens sont posés en
   * variables ici, avec son thème et le Halo (`tokens.css`). Rien n'y est interactif.
   */
  let { colors, halo }: { colors: Colors; halo: boolean } = $props();

  const mode = $derived(modeOf(colors));

  type Row = {
    ref: string;
    variant: "synced" | "ahead" | "remote" | "tag";
    message: string;
    date: string;
    merge?: boolean;
    selected?: boolean;
  };

  /** Une ligne par lane, dans l'ordre. */
  const rows: Row[] = [
    { ref: "main", variant: "synced", message: "Add palettes", date: "2 min ago" },
    {
      ref: "develop",
      variant: "ahead",
      message: "Fix the tests",
      date: "1 hour ago",
      selected: true,
    },
    { ref: "feature/graph", variant: "synced", message: "Draw the lanes", date: "yesterday" },
    { ref: "origin/docs", variant: "remote", message: "Write the guide", date: "2 days ago" },
    { ref: "v1.2.0", variant: "tag", message: "Release 1.2.0", date: "last week" },
    { ref: "hotfix", variant: "synced", message: "Merge hotfix", date: "last month", merge: true },
  ];

  const files: { status: FileStatus; name: string }[] = [
    { status: "modified", name: "graph.ts" },
    { status: "added", name: "palette.ts" },
    { status: "deleted", name: "old.ts" },
    { status: "renamed", name: "theme.ts" },
    { status: "untracked", name: "notes.md" },
    { status: "conflicted", name: "main.ts" },
  ];

  /** Un morceau de ligne : son texte, puis sa couleur de syntaxe ou `word` (mot modifié). */
  type Part = [text: string, kind?: SyntaxKind | "word"];
  const lines: { kind: "context" | "added" | "removed"; parts: Part[] }[] = [
    { kind: "context", parts: [["// Colors of a lane", "comment"]] },
    {
      kind: "context",
      parts: [
        ["export function", "keyword"],
        [" "],
        ["lane", "function"],
        ["(n: "],
        ["Lane", "type"],
        [") {"],
      ],
    },
    {
      kind: "removed",
      parts: [
        ["  "],
        ["return", "keyword"],
        [" "],
        ["name", "word"],
        ["(n % "],
        ["4", "number"],
        [", "],
        ['"lane"', "string"],
        [");"],
      ],
    },
    {
      kind: "added",
      parts: [
        ["  "],
        ["return", "keyword"],
        [" "],
        ["token", "word"],
        ["(n % "],
        ["6", "number"],
        [", "],
        ['"lane"', "string"],
        [");"],
      ],
    },
    { kind: "context", parts: [["}"]] },
  ];
  const MARKS = { context: " ", added: "+", removed: "−" };

  const percent = (alpha: number) => `${alpha * 100}%`;
</script>

<div
  class="preview"
  role="group"
  aria-label="Preview"
  data-theme={mode}
  data-halo={halo ? "on" : "off"}
  style="{cssVariables(colors)}; color-scheme: {mode}; --row: {percent(
    TINTS.row[mode],
  )}; --line: {percent(TINTS.line)}; --word: {percent(TINTS.word)}"
>
  <div class="graph">
    {#each rows as row, lane (lane)}
      <div class="row" class:selected={row.selected} style="--lane: var(--lane-{lane + 1})">
        <span class="refs">
          <RefLabel name={row.ref} variant={row.variant} color={lane} />
          <span class="wire"></span>
        </span>
        <span class="lane">
          <CommitNode author="Ada Lovelace" color={lane} merge={row.merge} />
        </span>
        <span class="band">{row.message}<span class="muted">{row.date}</span></span>
      </div>
    {/each}
  </div>

  <div class="buttons">
    <span class="button primary">
      <Check size={16} strokeWidth={1.8} aria-hidden="true" />Commit
    </span>
    <span class="button danger">
      <Upload size={16} strokeWidth={1.8} aria-hidden="true" />Force push
    </span>
    <span class="button">Fetch</span>
    <span class="button focused">Focused</span>
    <span class="link">Details</span>
  </div>

  <ul class="files">
    {#each files as { status, name } (status)}
      <li><FileStatusIcon {status} /><span class="muted">src/</span>{name}</li>
    {/each}
  </ul>

  <div class="diff">
    {#each lines as { kind, parts }, i (i)}
      <div class="line {kind}">
        <span class="muted">{i + 1}</span><span>{MARKS[kind]}</span><span>
          {#each parts as [text, part], j (j)}<span
              class:word={part === "word"}
              data-syntax={part === "word" ? undefined : part}
            >
              {text}
            </span>{/each}
        </span>
      </div>
    {/each}
  </div>
</div>

<style>
  .preview {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 12px;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    background: var(--surface);
    color: var(--ink);
  }

  .muted {
    color: var(--muted);
  }

  .row {
    position: relative;
    display: grid;
    grid-template-columns: 150px 40px 1fr;
    align-items: center;
    height: 34px;
  }

  .refs {
    display: flex;
    align-items: center;
    min-width: 0;
    padding-left: 8px;
  }

  .wire {
    flex: 1 0 8px;
    height: 1px;
    background: var(--border-strong);
    color: var(--lane);
    box-shadow: var(--halo-refs);
  }

  .lane {
    position: relative;
    display: grid;
    align-self: stretch;
    place-items: center;
  }

  /* La lane, d'une ligne à l'autre, sous le nœud. */
  .lane::before {
    content: "";
    position: absolute;
    inset: 0 auto;
    width: 2px;
    background: var(--lane);
  }

  .band {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 30px;
    padding: 0 10px;
    background: color-mix(in srgb, var(--lane) var(--row), var(--surface));
  }

  /* Cadre de la ligne sélectionnée, de la colonne du graphe au bord droit, comme dans `CommitGraph`. */
  .selected::before {
    content: "";
    position: absolute;
    inset: 2px 0 2px 150px;
    box-sizing: border-box;
    border: 2px solid var(--focus);
    background: var(--selection);
    box-shadow: var(--halo-frame);
  }

  .selected .band {
    position: relative;
    background: transparent;
  }

  .buttons,
  .files {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--border-strong);
    border-radius: 7px;
    background: var(--surface-raised);
  }

  /* La lueur `brand` vient de la règle commune de `app.css` pour `.primary`. */
  .button.primary {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--on-brand);
  }

  .button.danger {
    border-color: var(--danger);
    background: var(--danger);
    color: var(--on-label);
    box-shadow: var(--halo-danger);
  }

  .button.focused {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
    box-shadow: var(--halo-focus);
  }

  .link {
    color: var(--link);
  }

  .files li {
    display: flex;
    align-items: center;
  }

  .files li > :global(.file-status) {
    margin-right: 6px;
  }

  .diff {
    border: 1px solid var(--border);
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 18px;
  }

  .line {
    display: grid;
    grid-template-columns: 24px 16px 1fr;
    white-space: pre;
  }

  .line > .muted {
    padding-right: 8px;
    text-align: right;
  }

  .added {
    --change: var(--success);
  }

  .removed {
    --change: var(--danger);
  }

  .added,
  .removed {
    background: color-mix(in srgb, var(--change) var(--line), transparent);
  }

  .word {
    background: color-mix(in srgb, var(--change) var(--word), transparent);
  }
</style>
