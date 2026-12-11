# Template Docker Sandboxes (sbx) d'octogit en mode `conteneur` (développement seulement : build et
# livraison du .dmg restent sur le Mac). Gabarit : templates/sbx/ de la méthode.
# Construction et chargement : README de la méthode, « Mode conteneur ».
FROM docker.io/sbx/claude:latest

USER root
ARG TARGETARCH
ARG RTK_VERSION=1.3.0
ARG NODE_VERSION=26.13.0
ARG PNPM_VERSION=12.18.0
ARG RUST_VERSION=1.99.1
ARG PLAYWRIGHT_VERSION=1.65.0
ARG CARGO_AUDIT_VERSION=0.22.2
# Version de git du poste (Homebrew) : les tests lisent ses messages et ses sorties, qui changent d'une
# version à l'autre (celui de Debian, 2.47, répond sur une ligne là où 2.56 en donne trois).
ARG GIT_VERSION=2.56.0

# Outils de build, dépendances de Tauri 2 sous Linux (WebKitGTK 4.1, GTK 3), OpenSSH (ssh-keygen,
# ssh-agent des tests du crate identity).
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      build-essential ca-certificates curl git xz-utils pkg-config file \
      libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev libxdo-dev \
      openssh-client \
    && rm -rf /var/lib/apt/lists/*

# git compilé à la version du poste, dans /usr/local (prioritaire sur /usr/bin dans le PATH).
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      libcurl4-openssl-dev libexpat1-dev gettext zlib1g-dev \
    && curl -fsSL "https://mirrors.edge.kernel.org/pub/software/scm/git/git-${GIT_VERSION}.tar.xz" | tar -xJ -C /tmp \
    && make -C "/tmp/git-${GIT_VERSION}" -j"$(nproc)" prefix=/usr/local NO_RUST=1 NO_TCLTK=1 NO_PERL=1 NO_PYTHON=1 install >/dev/null \
    && rm -rf "/tmp/git-${GIT_VERSION}" /var/lib/apt/lists/* \
    && git --version

RUN case "$TARGETARCH" in arm64) a=arm64 ;; *) a=x64 ;; esac \
    && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${a}.tar.xz" \
      | tar -xJ -C /usr/local --strip-components=1 \
    && npm_config_cache=/tmp/npm-root npm i -g "pnpm@${PNPM_VERSION}" \
    && rm -rf /tmp/npm-root

RUN case "$TARGETARCH" in arm64) a=aarch64 ;; *) a=x86_64 ;; esac \
    && curl -fsSL "https://github.com/rtk-ai/rtk/releases/download/v${RTK_VERSION}/rtk-${a}-unknown-linux-gnu.tar.gz" \
      | tar -xz -C /usr/local/bin rtk \
    && rtk --version
COPY managed-settings.json /etc/claude-code/managed-settings.json

# Dépendances système de Chromium pour l'e2e Playwright. HOME vaut /home/agent même en root.
RUN npm_config_cache=/tmp/npm-root npx -y "playwright@${PLAYWRIGHT_VERSION}" install-deps chromium \
    && rm -rf /tmp/npm-root

USER agent
RUN npx -y "playwright@${PLAYWRIGHT_VERSION}" install chromium
COPY --chown=agent:agent rtk-config.toml /home/agent/.config/rtk/config.toml

# Rust à la version de rust-toolchain.toml, et cargo-audit (audit des dépendances).
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain "${RUST_VERSION}" -c clippy -c rustfmt
ENV PATH="/home/agent/.cargo/bin:${PATH}"
RUN cargo install --locked "cargo-audit@${CARGO_AUDIT_VERSION}"
# Limite les éditions de liens Rust en parallèle (8 Gio tuaient l'éditeur de liens sur octogit).
ENV CARGO_BUILD_JOBS=2
