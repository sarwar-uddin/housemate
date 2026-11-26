// Chart color roles. One series hue (a teal close to the app's primary, which
// itself is too muted to read as a data color), stepped separately for each
// theme and checked with the dataviz palette validator against the page
// surface: light #008d82 on #ffffff, dark #00b0a6 on #0a0a0a / #171717 — both
// pass lightness band, chroma floor and ≥3:1 contrast.
//
// Put VIZ on a chart's root element, then use the variable in marks:
// fill-(--viz-series), stroke-(--viz-series), bg-(--viz-series).
export const VIZ = "[--viz-series:#008d82] dark:[--viz-series:#00b0a6]";
