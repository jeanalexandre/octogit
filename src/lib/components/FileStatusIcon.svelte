<script module lang="ts">
  /** Statut d'un fichier : ceux de `ChangeStatusView` et de `MergedStatusView`, plus non suivi et résolu. */
  export type FileStatus =
    "modified" | "added" | "deleted" | "renamed" | "untracked" | "conflicted" | "resolved";
</script>

<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import CircleHelp from "@lucide/svelte/icons/circle-help";
  import Minus from "@lucide/svelte/icons/minus";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Plus from "@lucide/svelte/icons/plus";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";

  let { status }: { status: FileStatus } = $props();

  const NAMES: Record<FileStatus, string> = {
    modified: "Modified",
    added: "Added",
    deleted: "Deleted",
    renamed: "Renamed",
    untracked: "Untracked",
    conflicted: "Conflict",
    resolved: "Resolved",
  };
  const ICONS = {
    modified: Pencil,
    added: Plus,
    deleted: Minus,
    renamed: ArrowRight,
    untracked: CircleHelp,
    conflicted: TriangleAlert,
    resolved: Check,
  };

  const name = $derived(NAMES[status]);
  const Icon = $derived(ICONS[status]);
</script>

<span class="file-status {status}" role="img" aria-label={name} title={name}>
  <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
</span>

<style>
  .file-status {
    display: inline-flex;
    flex: none;
    width: 16px;
    height: 16px;
  }

  .modified {
    color: var(--warning);
  }

  .added,
  .resolved {
    color: var(--success);
  }

  .deleted,
  .conflicted {
    color: var(--danger);
  }

  .renamed {
    color: var(--link);
  }

  .untracked {
    color: var(--muted);
  }
</style>
