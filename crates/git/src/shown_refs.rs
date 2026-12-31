//! Refs montrées à l'interface, par dépôt : le watcher leur compare celles du disque pour ne rapporter que ce qu'un
//! geste fait hors d'Octogit a changé.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use crate::working_tree::{key, lock};
use crate::{collect_refs, GitError, RefInfo, RefKind};

/// Refs avec leur commit, sans l'avance ni le retard : les compter coûterait un parcours par branche à chaque rafale.
pub(crate) type Refs = Vec<(RefInfo, gix::ObjectId)>;

#[derive(Default)]
struct Shown {
    /// Dernières refs lues pour l'interface, ou rapportées par le watcher.
    refs: Option<Refs>,
    /// Gestes d'Octogit en cours qui écrivent n'importe quelle ref.
    writes: usize,
    /// Gestes d'Octogit en cours qui n'écrivent que des branches distantes.
    remote_writes: usize,
}

fn shown() -> &'static Mutex<HashMap<PathBuf, Shown>> {
    static SHOWN: OnceLock<Mutex<HashMap<PathBuf, Shown>>> = OnceLock::new();
    SHOWN.get_or_init(Mutex::default)
}

pub(crate) fn remember(path: &Path, refs: &Refs) {
    lock(shown()).entry(key(path)).or_default().refs = Some(refs.clone());
}

/// Geste d'Octogit qui écrit des refs, de son début à la relecture du dépôt qu'il rend à l'interface : ses états
/// passagers (rebase en cours, branches retirées avant la fin d'un fetch) et son résultat ne sont pas rapportés. À sa
/// fin, même en échec, le watcher compare de nouveau.
pub struct RefsWrite {
    key: PathBuf,
    remote: bool,
}

impl RefsWrite {
    pub fn start(path: &Path) -> Self {
        Self::hold(path, false)
    }

    /// Geste réseau qui n'écrit que des branches distantes (fetch, push) : un changement fait au terminal pendant qu'il
    /// attend le réseau est rapporté quand même, tant qu'aucune branche distante n'a bougé.
    pub fn remote(path: &Path) -> Self {
        Self::hold(path, true)
    }

    fn hold(path: &Path, remote: bool) -> Self {
        let write = RefsWrite {
            key: key(path),
            remote,
        };
        *write.count(&mut lock(shown())) += 1;
        write
    }

    fn count<'a>(&self, map: &'a mut HashMap<PathBuf, Shown>) -> &'a mut usize {
        let entry = map.entry(self.key.clone()).or_default();
        if self.remote {
            &mut entry.remote_writes
        } else {
            &mut entry.writes
        }
    }
}

impl Drop for RefsWrite {
    fn drop(&mut self) {
        *self.count(&mut lock(shown())) -= 1;
    }
}

fn read(path: &Path) -> Result<Refs, GitError> {
    collect_refs(&gix::open(path).map_err(|_| GitError::NotARepository)?)
}

fn remotes(refs: &Refs) -> impl Iterator<Item = &(RefInfo, gix::ObjectId)> {
    refs.iter().filter(|(r, _)| r.kind == RefKind::Remote)
}

/// Vrai si les refs ne sont plus celles montrées : elles sont alors retenues, un changement n'est rapporté qu'une fois.
/// `None` : un geste d'Octogit est en cours, à redemander. Des refs illisibles ne sont pas un changement.
pub(crate) fn changed(path: &Path) -> Option<bool> {
    // Gardé pendant la lecture : aucun geste d'Octogit ne commence entre elle et la comparaison.
    let mut map = lock(shown());
    let entry = map.entry(key(path)).or_default();
    if entry.writes > 0 {
        return None;
    }
    let Ok(refs) = read(path) else {
        return Some(false);
    };
    let changed = match &entry.refs {
        Some(known) if *known != refs => {
            if entry.remote_writes > 0 && !remotes(known).eq(remotes(&refs)) {
                return None;
            }
            true
        }
        _ => false,
    };
    entry.refs = Some(refs);
    Some(changed)
}
