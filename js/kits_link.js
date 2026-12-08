'use strict';
/* Hook each spirit's kit into its roster entry. Spirits without a kit are dropped. */
for (let i = ELEMENTS.length - 1; i >= 0; i--) {
  const E = ELEMENTS[i], K = KITS[E.id];
  if (!K) { ELEMENTS.splice(i, 1); delete ELEMENT_BY_ID[E.id]; continue; }
  E.moves = K.moves; E.blurb = K.blurb;
}
