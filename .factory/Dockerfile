# Image des agents de l'usine pour octogit : l'outillage seulement, aucun fichier du projet.
# Les versions suivent rust-toolchain.toml, .nvmrc, package.json, pnpm-lock.yaml et .github/workflows/ci.yml.
FROM jaja-factory/base:1

USER root
ARG TARGETARCH
ARG NODE_VERSION=26.13.0
ARG PNPM_VERSION=12.18.0
ARG RUST_VERSION=1.99.1
# Version résolue dans pnpm-lock.yaml : chaque version de Playwright attend son propre Chromium.
ARG PLAYWRIGHT_VERSION=1.66.1
ARG CARGO_AUDIT_VERSION=0.22.2
# Version de git des runners GitHub : les tests lisent ses messages et ses sorties, qui changent d'une
# version à l'autre (la 2.47 répond sur une ligne là où la 2.56 en donne trois).
ARG GIT_VERSION=2.56.1

# Outils de build, dépendances de Tauri 2 sous Linux (WebKitGTK 4.1, GTK 3), libdbus (crate keyring),
# OpenSSH (ssh-keygen et ssh-agent des tests du crate identity), en-têtes pour compiler git.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      build-essential ca-certificates curl git xz-utils pkg-config file \
      libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev libxdo-dev \
      libdbus-1-dev openssh-client \
      libcurl4-openssl-dev libexpat1-dev gettext zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

# git compilé dans /usr/local (prioritaire sur /usr/bin dans le PATH). Il lit /etc/gitconfig, où l'image de
# base met l'authentification des `git push`.
RUN curl -fsSL "https://mirrors.edge.kernel.org/pub/software/scm/git/git-${GIT_VERSION}.tar.xz" | tar -xJ -C /tmp \
    && make -C "/tmp/git-${GIT_VERSION}" -j"$(nproc)" prefix=/usr/local sysconfdir=/etc NO_RUST=1 NO_TCLTK=1 NO_PERL=1 NO_PYTHON=1 install >/dev/null \
    && rm -rf "/tmp/git-${GIT_VERSION}" \
    && git --version

RUN case "$TARGETARCH" in arm64) a=arm64 ;; *) a=x64 ;; esac \
    && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${a}.tar.xz" \
      | tar -xJ -C /usr/local --strip-components=1 \
    && npm_config_cache=/tmp/npm-root npm i -g "pnpm@${PNPM_VERSION}" \
    && rm -rf /tmp/npm-root

# Dépendances système de Chromium pour les e2e Playwright.
RUN npm_config_cache=/tmp/npm-root npx -y "playwright@${PLAYWRIGHT_VERSION}" install-deps chromium \
    && rm -rf /tmp/npm-root

USER agent
ENV HOME=/home/agent
RUN npx -y "playwright@${PLAYWRIGHT_VERSION}" install chromium

# Rust à la version de rust-toolchain.toml, et cargo-audit (audit des dépendances).
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain "${RUST_VERSION}" -c clippy -c rustfmt
ENV PATH="/home/agent/.cargo/bin:${PATH}"
RUN cargo install --locked "cargo-audit@${CARGO_AUDIT_VERSION}"
# Tenir dans les 2,5 Go d'un agent, agent compris : une seule compilation à la fois, sans informations de
# débogage. Avec elles, l'édition de liens des tests est tuée, et `target/` passe de 4 à 19 Go.
ENV CARGO_BUILD_JOBS=1 CARGO_PROFILE_DEV_DEBUG=0 CARGO_PROFILE_TEST_DEBUG=0
