/*
 * Splice: the part glyphs, as inline SVG. Moved out of js/app.js (rule 15).
 * Needs a document, since it builds SVG elements; nothing else.
 */
(function () {
  'use strict';

  /* ====================================================== glyphs and sprites

   The SBOL glyph outlines, copied from the files in assets/glyphs/ so the page works
   when opened straight from disk: a file:// page is not allowed to fetch its own SVG
   files, so the geometry has to be in the script. The shapes are the published ones,
   unchanged. Each dy shifts the glyph so the backbone lands at y = 45 in a 45 by 60
   frame, and each dy was read from that glyph's own specification SVG.
  */
  const GLYPH_FRAME = { w: 45, h: 60, backbone: 45 };

  const GLYPHS = {
    promoter: {
      dy: 3.820179,
      paths: [
        'm 29.000111,5.2464081 8.5,7.4999999 -8.5,7.3333',
        'm 7.5001114,39.746408 0,-27 28.9999996,0',
      ],
    },
    rbs: {
      dy: 11.086,
      paths: [
        'm 9.4999973,32.499997 25.9999997,0 0,-5 c 0,-10 -6,-15 -13,-15 -7,0 -12.9999997,5 -12.9999997,15 z',
      ],
    },
    cds: {
      dy: 22.500003,
      paths: [
        'm 5.2562231,33.900582 23.6111729,0 10.876433,-11.400584 -10.876433,-11.400585 -23.6111729,0 z',
      ],
    },
    /*
     * The tag mark is not an SBOL glyph: the published set used here has none for a
     * degradation tag, so this one is plain geometry written out as path data, a stem
     * with a pennant on it. See CREDITS.md.
     */
    tag: {
      dy: 0,
      paths: [
        'm 22.5,45 0,-21',
        'm 22.5,24 13,6 -13,6 z',
      ],
    },
    /*
     * The guide mark is not an SBOL glyph either: a hairpin of RNA with a tail,
     * written out as path data the same way the tag is. See CREDITS.md.
     */
    guide: {
      dy: 0,
      paths: [
        'm 14,39 0,-13 c 0,-7 9,-7 9,0 l 0,13',
        'm 23,39 10,0',
      ],
    },
    /* A small RNA: the same hairpin, lying across the message it has paired with. */
    srna: {
      dy: 0,
      paths: [
        'm 12,33 0,-9 c 0,-6 8,-6 8,0 l 0,9',
        'm 20,33 12,0',
        'm 11,41 22,0',
      ],
    },
    /*
     * Nor is the landing site mark: a bracket pointing along the DNA, the pair of them
     * facing the same way, written out as path data like the tag. See CREDITS.md.
     */
    /*
     * The dial mark is not an SBOL glyph either: a small knob with a pointer, written
     * out as path data like the tag and the guide. See CREDITS.md.
     */
    tune: {
      dy: 0,
      paths: [
        'm 22.5,38 a 6,6 0 1 1 0.01,0',
        'm 22.5,32 4,-4',
      ],
    },
    /*
     * The backbone mark is SBOL Visual's origin of replication: a circle sitting on
     * the DNA line, which is what tells one ring from another.
     */
    backbone: {
      dy: 0,
      paths: [
        'm 22.5,45 a 7,7 0 1 1 0.01,0',
      ],
    },
    site: {
      dy: 0,
      paths: [
        'm 15,26 8,0 0,13 -8,0',
        'm 23,32.5 7,0',
        'm 27,29 3,3.5 -3,3.5',
      ],
    },
    terminator: {
      dy: 8.314501,
      paths: [
        'm 22.499997,34.989391 0,-24.000001',
        'm 7.4999973,9.9893904 29.9999997,0',
      ],
    },
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(name, attrs) {
    const el = document.createElementNS(SVG_NS, name);
    if (attrs) {
      for (const key of Object.keys(attrs)) el.setAttribute(key, attrs[key]);
    }
    return el;
  }

  /* An inline glyph for a part type, sized to fill its box. */
  function glyphSvg(type, className) {
    const spec = GLYPHS[type];
    const svg = svgEl('svg', {
      viewBox: '0 0 ' + GLYPH_FRAME.w + ' ' + GLYPH_FRAME.h,
      class: className,
      'shape-rendering': 'crispEdges',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '3',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      focusable: 'false',
      'aria-hidden': 'true',
    });
    const g = svgEl('g', { transform: 'translate(0 ' + spec.dy + ')' });
    for (const d of spec.paths) g.appendChild(svgEl('path', { d: d }));
    svg.appendChild(g);
    return svg;
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.glyphs = { FRAME: GLYPH_FRAME, GLYPHS: GLYPHS, svgEl: svgEl, glyphSvg: glyphSvg };
})();
