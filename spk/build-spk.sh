#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

PKG_NAME="kvtidal"
VERSION="$(grep '^version=' "$ROOT_DIR/spk/INFO" | cut -d'"' -f2)"
[ -z "$VERSION" ] && VERSION="1.0.0-4"
ARCH="x64"
DSM_VER="7.2"

echo "=== [1/4] Preparing SPK Staging Payload ==="
STAGE_DIR="$ROOT_DIR/build_spk"
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR/package/bin"
mkdir -p "$STAGE_DIR/package/web"
mkdir -p "$STAGE_DIR/package/ui"

# Copy DSM Main Menu UI integration (config + icons)
if [ -d "$ROOT_DIR/spk/ui" ]; then
    cp -r "$ROOT_DIR/spk/ui/"* "$STAGE_DIR/package/ui/"
fi

# Prioritize static musl binary (100% DSM 7.0 - 7.2 compatible, zero GLIBC/OpenSSL dependencies)
MUSL_BIN="$ROOT_DIR/backend/target/x86_64-unknown-linux-musl/release/kv-tidal"
if [ ! -f "$MUSL_BIN" ]; then
    echo "Compiling static musl release binary for Synology DSM..."
    if docker image inspect kv-tidal-builder >/dev/null 2>&1; then
        docker run --rm \
          -v "$ROOT_DIR/backend:/app" \
          -v "$HOME/.cargo/registry:/usr/local/cargo/registry" \
          -v "$HOME/.cargo/git:/usr/local/cargo/git" \
          -w /app \
          kv-tidal-builder \
          cargo build --release --target x86_64-unknown-linux-musl
    else
        cd "$ROOT_DIR/backend"
        if ! command -v x86_64-linux-musl-gcc >/dev/null 2>&1; then
            export CC_x86_64_unknown_linux_musl="${CC_x86_64_unknown_linux_musl:-gcc}"
        fi
        cargo build --release --target x86_64-unknown-linux-musl
    fi
fi

if [ -f "$MUSL_BIN" ]; then
    echo "Using statically linked musl binary ($MUSL_BIN)..."
    strip "$MUSL_BIN" 2>/dev/null || true
    cp "$MUSL_BIN" "$STAGE_DIR/package/bin/kv-tidal"
    cp "$MUSL_BIN" "$ROOT_DIR/backend/target/release/kv-tidal" 2>/dev/null || true
elif [ -f "$ROOT_DIR/backend/target/release/kv-tidal" ]; then
    echo "Falling back to release binary from backend/target/release/kv-tidal..."
    cp "$ROOT_DIR/backend/target/release/kv-tidal" "$STAGE_DIR/package/bin/kv-tidal"
fi

if [ -d "$ROOT_DIR/frontend/out" ]; then
    echo "Using fresh frontend build from frontend/out..."
    cp -r "$ROOT_DIR/frontend/out/"* "$STAGE_DIR/package/web/"
else
    echo "Building frontend..."
    cd "$ROOT_DIR/frontend"
    npm run build
    cp -r "$ROOT_DIR/frontend/out/"* "$STAGE_DIR/package/web/"
fi

# Bundle standalone self-contained ELF yt-dlp (with embedded Python 3.11+ runtime) into package/bin
YT_DLP_STANDALONE="$ROOT_DIR/spk/bin/yt-dlp_linux"
if [ ! -f "$YT_DLP_STANDALONE" ] || [ $(stat -c%s "$YT_DLP_STANDALONE" 2>/dev/null || echo 0) -lt 30000000 ]; then
    mkdir -p "$ROOT_DIR/spk/bin"
    echo "Downloading standalone Linux x86_64 yt-dlp_linux (self-contained Python runtime)..."
    curl -sL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux" -o "$YT_DLP_STANDALONE"
    chmod +x "$YT_DLP_STANDALONE"
fi
cp "$YT_DLP_STANDALONE" "$STAGE_DIR/package/bin/yt-dlp"
cp "$YT_DLP_STANDALONE" "$STAGE_DIR/package/bin/yt-dlp_linux"

# Bundle standalone self-contained ELF slskd (Soulseek Lossless P2P Daemon)
SLSKD_ZIP="$ROOT_DIR/spk/bin/slskd-0.26.0-linux-x64.zip"
SLSKD_BIN="$ROOT_DIR/spk/bin/slskd"
SLSKD_SHARE="$ROOT_DIR/spk/share/slskd"

if [ ! -f "$SLSKD_BIN" ] || [ ! -d "$SLSKD_SHARE/wwwroot" ]; then
    mkdir -p "$ROOT_DIR/spk/bin" "$ROOT_DIR/spk/share/slskd"
    if [ ! -f "$SLSKD_ZIP" ]; then
        echo "Downloading standalone Linux x86_64 slskd (0.26.0)..."
        curl -sL "https://github.com/slskd/slskd/releases/download/0.26.0/slskd-0.26.0-linux-x64.zip" -o "$SLSKD_ZIP"
    fi
    echo "Extracting slskd binary & assets..."
    rm -rf "$ROOT_DIR/spk/bin_tmp_slskd"
    unzip -qo "$SLSKD_ZIP" -d "$ROOT_DIR/spk/bin_tmp_slskd"
    mv "$ROOT_DIR/spk/bin_tmp_slskd/slskd" "$SLSKD_BIN"
    cp -r "$ROOT_DIR/spk/bin_tmp_slskd/wwwroot" "$SLSKD_SHARE/"
    cp "$ROOT_DIR/spk/bin_tmp_slskd/slskd.staticwebassets.endpoints.json" "$SLSKD_SHARE/"
    rm -rf "$ROOT_DIR/spk/bin_tmp_slskd"
    chmod +x "$SLSKD_BIN"
fi

echo "Bundling standalone self-contained slskd daemon & assets into SPK package..."
mkdir -p "$STAGE_DIR/package/share/slskd"
cp "$SLSKD_BIN" "$STAGE_DIR/package/bin/slskd"
cp -r "$SLSKD_SHARE/"* "$STAGE_DIR/package/share/slskd/"
ln -sfn ../share/slskd/wwwroot "$STAGE_DIR/package/bin/wwwroot"

chmod +x "$STAGE_DIR/package/bin/"*

echo "=== [2/4] Packaging package.tgz ==="
cd "$STAGE_DIR/package"
tar -czf "$STAGE_DIR/package.tgz" *

echo "=== [3/4] Adding Metadata, Icons & Lifecycle Scripts ==="
cd "$ROOT_DIR/spk"
cp INFO "$STAGE_DIR/INFO"
cp PACKAGE_ICON.PNG "$STAGE_DIR/PACKAGE_ICON.PNG"
cp PACKAGE_ICON_256.PNG "$STAGE_DIR/PACKAGE_ICON_256.PNG"
cp -r conf "$STAGE_DIR/conf"
cp -r scripts "$STAGE_DIR/scripts"
cp -r WIZARD_UIFILES "$STAGE_DIR/WIZARD_UIFILES"

echo "=== [4/4] Assembling Final Synology SPK Archives ==="
cd "$STAGE_DIR"
mkdir -p "$ROOT_DIR/dist"
SPK_DIST="$ROOT_DIR/dist/${PKG_NAME}_${ARCH}-${DSM_VER}_${VERSION}.spk"
rm -f "$SPK_DIST" "$ROOT_DIR/kv-tidal.spk" "$ROOT_DIR/kvtidal.spk"

if ! tar -cf "$SPK_DIST" --format=gnu INFO conf scripts WIZARD_UIFILES PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG package.tgz 2>/dev/null; then
  python3 - "$SPK_DIST" <<'PY'
import sys, tarfile
out = sys.argv[1]
items = ["INFO", "conf", "scripts", "WIZARD_UIFILES", "PACKAGE_ICON.PNG", "PACKAGE_ICON_256.PNG", "package.tgz"]
with tarfile.open(out, "w", format=tarfile.GNU_FORMAT) as tf:
    for item in items:
        tf.add(item)
PY
fi
cp "$SPK_DIST" "$ROOT_DIR/kv-tidal.spk"
cp "$SPK_DIST" "$ROOT_DIR/kvtidal.spk"

rm -rf "$STAGE_DIR"

echo "=========================================================="
echo " SUCCESS: Synology SPK package built at:"
echo "   $SPK_DIST"
echo "   $ROOT_DIR/kv-tidal.spk"
echo " Package Size: $(du -h "$SPK_DIST" | cut -f1)"
echo " Ready for manual install or spkrepo publishing!"
echo "=========================================================="
