import fs from 'node:fs';
import path from 'node:path';

const assets = path.join(__dirname, '..', 'assets');

const RGB = 2;
const RGBA = 6;

// The size and the color type of a PNG, from its first chunk, IHDR, and whether a color is made
// transparent by a tRNS chunk, which can only come before the pixels.
function png(file: string) {
  const bytes = fs.readFileSync(path.join(assets, file));
  expect(bytes.toString('latin1', 1, 4)).toBe('PNG');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes.readUInt8(25),
    transparentColor: bytes.subarray(0, bytes.indexOf('IDAT')).includes('tRNS'),
  };
}

// The bytes are not compared with a new drawing: another version of ImageMagick changes them.
describe('images of build-icons.sh', () => {
  it('gives iOS an icon of 1024 px without transparency', () => {
    expect(png('images/icon.png')).toEqual({
      width: 1024,
      height: 1024,
      colorType: RGB,
      transparentColor: false,
    });
  });

  it.each([
    ['images/android-icon-foreground.png', 1024, 1024],
    ['images/android-icon-monochrome.png', 1024, 1024],
    ['brand/flust-app-icon.png', 1024, 1024],
    ['brand/flust-lockup.png', 1200, 366],
    ['brand/flust-lockup-light.png', 1200, 366],
  ])('draws %s at %d by %d px on a transparent background', (file, width, height) => {
    expect(png(file)).toMatchObject({ width, height, colorType: RGBA });
  });
});
