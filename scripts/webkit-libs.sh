#!/usr/bin/env bash
# Gives Playwright's WebKit the OS libraries it needs on a runner without root (the enzarb CI pods: no apt install, so
# `playwright install --with-deps` cannot run there; enzarb/enzarb#415 asks for them in the image). Run it after
# `npx playwright install webkit`.
#
# apt can download as an ordinary user: the packages Playwright lists for WebKit that are not installed, with their
# dependencies, are downloaded and unpacked, and their libraries copied into the WebKit build's own sys/lib folder. Its
# MiniBrowser wrapper sets LD_LIBRARY_PATH to that folder, so no environment variable reaches the browser any other way.
#
# Playwright's own pre-launch check cannot see the unpacked libraries: it asks the system library cache for libx264.so
# (h.264). So this script writes PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 to $GITHUB_ENV when it runs in Actions;
# the launch itself still fails loudly, naming the library, if one is missing.
set -euo pipefail

. /etc/os-release
if [ "${ID:-}" != ubuntu ] || [ "${VERSION_ID:-}" != 26.04 ]; then
	echo "webkit-libs.sh knows the package names for Ubuntu 26.04 only (this is ${PRETTY_NAME:-unknown})" >&2
	exit 1
fi

# Playwright's WebKit list for ubuntu26.04-x64 (playwright-core nativeDeps); update it with a Playwright upgrade if a launch names a new library
PACKAGES=(
	gstreamer1.0-libav gstreamer1.0-plugins-bad gstreamer1.0-plugins-base gstreamer1.0-plugins-good libicu78 libatomic1
	libatk-bridge2.0-0t64 libatk1.0-0t64 libcairo-gobject2 libcairo2 libdbus-1-3 libdrm2 libenchant-2-2 libepoxy0
	libevent-2.1-7t64 libflite1 libfontconfig1 libfreetype6 libgbm1 libgdk-pixbuf-2.0-0 libgles2 libglib2.0-0t64
	libgstreamer-gl1.0-0 libgstreamer-plugins-bad1.0-0 libgstreamer-plugins-base1.0-0 libgstreamer1.0-0 libgtk-4-1
	libharfbuzz-icu0 libharfbuzz0b libhyphen0 libjpeg-turbo8 liblcms2-2 libmanette-0.2-0 libopus0 libpango-1.0-0
	libpangocairo-1.0-0 libpng16-16t64 libsecret-1-0 libvpx12 libwayland-client0 libwayland-egl1 libwayland-server0
	libwebp7 libwebpdemux2 libwoff1 libx11-6 libxkbcommon0 libxml2-16 libxslt1.1 libx264-165 libavif16
)

browsers="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
syslib=$(find "$browsers" -maxdepth 3 -type d -path '*/webkit-*/minibrowser-wpe/sys' | head -1)/lib
if [ "$syslib" = /lib ] || [ ! -d "$syslib" ]; then
	echo "no WebKit build under $browsers: run npx playwright install webkit first" >&2
	exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/state/lists/partial" "$work/cache/archives/partial" "$work/debs" "$work/root"
apt_opts=(-o "Dir::State=$work/state" -o Dir::State::status=/var/lib/dpkg/status -o "Dir::Cache=$work/cache" -o Debug::NoLocking=1 -qq)

apt-get "${apt_opts[@]}" update
# a simulated install, against the image's real dpkg status, lists exactly what is missing (dependencies included)
mapfile -t missing < <(apt-get "${apt_opts[@]}" -s install --no-install-recommends "${PACKAGES[@]}" | awk '/^Inst /{print $2}')
echo "WebKit needs ${#missing[@]} packages this image lacks"
if [ "${#missing[@]}" -gt 0 ]; then
	(cd "$work/debs" && apt-get "${apt_opts[@]}" download "${missing[@]}")
	for deb in "$work"/debs/*.deb; do dpkg-deb -x "$deb" "$work/root"; done
	lib="$work/root/usr/lib/x86_64-linux-gnu"
	# libraries only, keeping symlinks; what the browser build already ships wins
	cp -a --update=none "$lib"/*.so* "$syslib/"
	# GStreamer plugins (media playback) load from their own folder
	if [ -d "$lib/gstreamer-1.0" ]; then
		mkdir -p "$syslib/gstreamer-1.0"
		cp -a --update=none "$lib/gstreamer-1.0/." "$syslib/gstreamer-1.0/"
	fi
fi

if [ -n "${GITHUB_ENV:-}" ]; then
	echo PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 >> "$GITHUB_ENV"
	echo "GST_PLUGIN_SYSTEM_PATH_1_0=$syslib/gstreamer-1.0:/usr/lib/x86_64-linux-gnu/gstreamer-1.0" >> "$GITHUB_ENV"
fi
echo "WebKit libraries in $syslib"
