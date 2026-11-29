// Turbopack loader that runs after Tailwind: flattens @layer blocks so browsers
// without cascade layers (Chrome < 99, Safari < 15.4, Firefox < 97) still apply styles.
const postcss = require("postcss");
const cascadeLayers = require("@csstools/postcss-cascade-layers");

// Dynamic viewport units (dvh, svh, lvh) need Chrome 108 / Safari 15.4; older browsers drop the
// whole declaration, so a plain vh copy goes in front of it.
const viewportFallback = {
  postcssPlugin: "legacy-viewport-units",
  Declaration(decl) {
    if (!/\d(?:d|s|l)v(?:h|w)\b/.test(decl.value)) return;
    const fallback = decl.value.replace(/(\d)(?:d|s|l)v(h|w)\b/g, "$1v$2");
    const prev = decl.prev();
    if (prev && prev.type === "decl" && prev.prop === decl.prop && prev.value === fallback) return;
    decl.cloneBefore({ value: fallback });
  },
};

module.exports = function legacyCssLoader(source, map) {
  const callback = this.async();
  postcss([
    cascadeLayers({ onRevertLayerKeyword: false, onConditionalRulesChangingLayerOrder: false }),
    viewportFallback,
  ])
    .process(source, { from: this.resourcePath, map: false })
    .then((result) => callback(null, result.css, map))
    .catch((error) => callback(error));
};
