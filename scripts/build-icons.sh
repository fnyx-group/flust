#!/usr/bin/env bash
# Draws the PNG images of the app icon and of the splash from the SVG files of assets/brand: run it
# after a change to one of them (docs/design/design-system.md#mark).
#
#   scripts/build-icons.sh [folder]   writes in the folder instead of assets, to compare
#
# Needs ImageMagick 6 or 7. Its own SVG renderer is asked for by name, so the result does not depend
# on the other renderers of the machine. Another version can change the bytes, not the drawing.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
brand=$root/assets/brand
output=${1:-$root/assets}

if command -v magick >/dev/null; then
  convert=(magick)
elif command -v convert >/dev/null; then
  convert=(convert)
else
  echo "ImageMagick is missing: install it, then run this script again." >&2
  exit 2
fi

# Four times the final size at least, then the mean of each block of pixels: clean edges, and no
# color that is not in the drawing, unlike the default filter. At 96 dpi,
# a file is drawn at its own size: 384 dpi is enough for the icons and the symbol, and the lockup,
# only 180 px wide for an image of 1080 px, needs 2304.
small=(-filter Box -depth 8 -strip -define png:color-type=6)

# draw <dpi> <svg> <png> <size> [options]: the whole file at a size, such as 1024x1024 or x535.
draw() {
  "${convert[@]}" -background none -density "$1" "msvg:$brand/$2" "${small[@]}" \
    -resize "$4" "${@:5}" "$output/$3"
}

# layer <svg> <png>: the symbol alone, 448 px high, in the middle of a layer of the Android adaptive
# icon. The phone shows the middle 683 px at most, so the symbol takes the same share of the icon as
# on iOS. Its corners stay 268 px from the center, inside the safe circle of 313 px.
layer() {
  draw 384 "$1" "$2" x535 -gravity center -extent 1024x1024
}

mkdir -p "$output/brand" "$output/images"
# The App Store refuses an icon with an alpha channel.
draw 384 flust_icone-app_carree.svg images/icon.png 1024x1024 -alpha off -define png:color-type=2
layer flust_symbole_noir.svg images/android-icon-foreground.png
layer flust_symbole_blanc.svg images/android-icon-monochrome.png
# The splash, violet on every phone. On Android, the symbol alone, in the same square as AppSymbol
# (src/ui/brand/app-icon.tsx): 840 px high, 82 percent of the image. On iOS, the name under it, as
# BrandLockup draws them (src/ui/brand/brand-lockup.tsx): one unit of the file is one point.
draw 512 flust_symbole_noir.svg brand/flust-symbol.png x1004 -gravity center -extent 1024x1024
draw 2304 flust-lockup-violet.svg brand/flust-lockup-violet.png 1080x1080
