import type { CSSProperties } from "vue";

import type { PictureCrop } from "./api";

type Size = { width: number; height: number };

/** How far one can zoom in from the largest square. */
export const CROP_ZOOM_MAX = 5;

/** The side of the largest square in a picture, as a share of its width. */
export const largestSquare = ({ width, height }: Size): number => Math.min(1, height / width);

const clamp = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));
/** Rounds down, so left edge and side never reach beyond the picture. */
const share = (value: number) => Math.floor(value * 10_000) / 10_000;

/** A square of this side around a point of the picture, moved inside it. */
export function cropAround(size: Size, centre: { x: number; y: number }, width: number): PictureCrop {
  const height = (width * size.width) / size.height;
  return {
    x: share(clamp(centre.x - width / 2, 1 - width)),
    y: share(clamp(centre.y - height / 2, 1 - height)),
    width: share(width),
  };
}

export const centreOf = (crop: PictureCrop, size: Size) => ({
  x: crop.x + crop.width / 2,
  y: crop.y + (crop.width * size.width) / size.height / 2,
});

/** Places a whole picture so that a square box shows only the crop. */
export function cropStyle(crop: PictureCrop): CSSProperties {
  return {
    width: `${100 / crop.width}%`,
    transform: `translate(${-crop.x * 100}%, ${-crop.y * 100}%)`,
  };
}
