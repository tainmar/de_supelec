// Shape of the trees (env_tree entities): the client draws their leaves, the lightmap baker casts their shadow.
// Radius of the crown, and heights of its bottom and top above the ground, for a tree of a given height.
const SHAPES = { oak: [0.34, 0.24, 1], pine: [0.24, 0.08, 1], poplar: [0.1, 0.06, 1], willow: [0.24, 0.1, 1], bush: [0.42, 0.02, 1] };

export function crown(kind, height) {
  const [r, z0, z1] = SHAPES[kind] || SHAPES.oak;
  return { r: r * height, z0: z0 * height, z1: z1 * height };
}
