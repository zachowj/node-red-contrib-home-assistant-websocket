#!/usr/bin/env bash
set -euo pipefail

OS_ID=$(awk -F= '/^ID=/{print $2}' /etc/os-release 2>/dev/null | tr -d '"' || true)
echo "Detected OS: ${OS_ID}"

if [[ "${OS_ID}" == "ubuntu" || "${OS_ID}" == "debian" ]]; then
  sudo apt-get update
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    libnspr4 libnss3 libatk-bridge2.0-0 libgtk-4-1 libx11-xcb1 libxcomposite1 libxdamage1 libxrandr2 libgbm1 \
    libcairo2 libxss1 libsecret-1-0 libgraphene-1.0-0 libevent-2.1-7 gstreamer1.0-plugins-base \
    gstreamer1.0-libav gstreamer1.0-plugins-good gstreamer1.0-plugins-ugly libwebpdemux2 libavif16 libharfbuzz-icu0 \
    libhyphen0 libenchant-2-2 fonts-liberation || true
  echo "Ubuntu/Debian deps installed"
elif [[ "${OS_ID}" == "fedora" || "${OS_ID}" == "rhel" ]]; then
  sudo dnf -y install gtk3 ipa-gothic-fonts libX11 libXcomposite libXrandr libXdamage libgbm libXScrnSaver || true
  echo "Fedora/RHEL deps installed"
elif [[ "${OS_ID}" == "alpine" ]]; then
  sudo apk add --no-cache \
    mesa-dri-gallium libx11 libxcomposite libxrandr libxdamage libxss libsecret gstreamer gst-plugins-base || true
  echo "Alpine deps installed"
else
  echo "OS ${OS_ID} not specifically handled; install Playwright system deps manually if needed"
fi

exit 0
