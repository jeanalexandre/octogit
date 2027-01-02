#!/usr/bin/env bash
# Vérifie le .dmg produit par `pnpm tauri build` : il est monté en lecture seule et
# l'Octogit.app qu'il contient est contrôlée (signature ad hoc, une seule architecture, macOS 13.0 minimum,
# icône identique à assets/icons/octogit.icns).
# Dossier du bundle : OCTOGIT_BUNDLE_DIR, sinon target/release/bundle (workspace Cargo).
# Architecture attendue : OCTOGIT_BUNDLE_ARCH, arm64 (défaut) ou x86_64 (Mac Intel).
# Avec un argument, contrôle ce dossier .app tel quel, sans .dmg ni montage (tests de src/livraison.test.ts).
set -u

root="$(cd "$(dirname "$0")/.." && pwd)"
fail() { echo "ECHEC : $*" >&2; exit 1; }

arch="${OCTOGIT_BUNDLE_ARCH:-arm64}"
# Suffixe que Tauri donne au .dmg pour cette architecture.
case "$arch" in
  arm64) suffix=aarch64 ;;
  x86_64) suffix=x64 ;;
  *) fail "OCTOGIT_BUNDLE_ARCH '$arch' (attendu : arm64 ou x86_64)" ;;
esac

if [ $# -ge 1 ]; then
  app="$1"
  label="$app"
  [ -d "$app" ] || fail "Octogit.app absent : $app"
else
  bundle="${OCTOGIT_BUNDLE_DIR:-$root/target/release/bundle}"
  version="$(/usr/bin/plutil -extract version raw -o - "$root/src-tauri/tauri.conf.json" 2>/dev/null)" \
    || fail "version illisible dans src-tauri/tauri.conf.json"
  dmg="$bundle/dmg/Octogit_${version}_${suffix}.dmg"
  label="$dmg"

  [ -s "$dmg" ] || fail "$dmg absent ou vide : Octogit.app non vérifiable"

  mnt="$(mktemp -d "${TMPDIR:-/tmp}/octogit-mnt.XXXXXX")" || fail "dossier temporaire impossible"
  attached=0
  cleanup() {
    if [ "$attached" -eq 1 ]; then hdiutil detach "$mnt" -force >/dev/null 2>&1 || hdiutil detach "$mnt" >/dev/null 2>&1; fi
    rmdir "$mnt" 2>/dev/null
  }
  trap cleanup EXIT
  trap 'exit 130' INT TERM

  # hdiutil échoue parfois sous charge : six essais en trente secondes, et son message est rendu si le dernier échoue.
  for delay in 2 4 6 8 10 0; do
    if err="$(hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$mnt" "$dmg" 2>&1 >/dev/null)"; then
      attached=1
      break
    fi
    [ "$delay" -eq 0 ] || sleep "$delay"
  done
  [ "$attached" -eq 1 ] || fail "montage impossible : $dmg ($err)"

  app="$mnt/Octogit.app"
  [ -d "$app" ] || fail "Octogit.app absent du .dmg ($dmg)"
fi

# À partir d'ici, seul le dossier de l'app est lu.
sig="$(codesign -dv "$app" 2>&1)"
echo "$sig" | grep -q '^Signature=adhoc' || fail "signature non ad hoc : $(echo "$sig" | grep -E '^(Signature|Authority)' | tr '\n' ' ')"
echo "$sig" | grep -q '^Authority=' && fail "identité Apple Developer présente"

plist="$app/Contents/Info.plist"
exe="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist" 2>&1)" \
  || fail "CFBundleExecutable illisible : $exe"
bin="$app/Contents/MacOS/$exe"
[ -f "$bin" ] || fail "exécutable déclaré absent : $bin"
archs="$(lipo -archs "$bin" 2>&1)"
[ "$archs" = "$arch" ] || fail "architectures '$archs' (attendu : $arch)"

min="$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$plist" 2>&1)" \
  || fail "LSMinimumSystemVersion illisible : $min"
printf '%s' "$min" | grep -Eq '^[0-9]+(\.[0-9]+)*$' || fail "LSMinimumSystemVersion '$min' invalide"
major="${min%%.*}"
# 13.0 est le plancher : tout numéro majeur >= 13 convient, quel que soit le mineur.
[ "$((10#$major))" -ge 13 ] || fail "LSMinimumSystemVersion '$min' (attendu : >= 13.0)"

icon="$app/Contents/Resources/icon.icns"
[ -f "$icon" ] || fail "icône absente : $icon"
cmp -s "$icon" "$root/assets/icons/octogit.icns" \
  || fail "Contents/Resources/icon.icns différente de assets/icons/octogit.icns (icône de remplacement ?)"

echo "OK : $label (Octogit.app adhoc, $archs, macOS >= $min, icône fournie)"
