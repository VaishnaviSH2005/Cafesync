/** Which dishes can't be served right now; combo choices standing for them are hidden. */
export const SOLD_OUT = { OR: [{ isAvailable: false }, { stockCount: { lte: 0 } }, { deletedAt: { not: null } }] };
