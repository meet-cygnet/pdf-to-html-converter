'use strict';

/**
 * Minimal 2D affine matrix helpers, using the PDF convention:
 * matrix = [a, b, c, d, e, f] represents:
 *   x' = a*x + c*y + e
 *   y' = b*x + d*y + f
 */

const IDENTITY = [1, 0, 0, 1, 0, 0];

/**
 * Composes two matrices so that the result applies `m2` first, then `m1`:
 * combined(p) = m1(m2(p))
 */
function compose(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyToPoint(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Returns true if the matrix has no rotation/skew component (safe to render
 * as an axis-aligned CSS box using left/top/width/height).
 */
function isAxisAligned(m, epsilon = 0.001) {
  return Math.abs(m[1]) < epsilon && Math.abs(m[2]) < epsilon;
}

function boundingBoxOfPoints(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

module.exports = {
  IDENTITY,
  compose,
  applyToPoint,
  isAxisAligned,
  boundingBoxOfPoints,
};
