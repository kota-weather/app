// An iPhone can change the size of the screen while the app opens without the map hearing of it. The map then stays
// drawn for the old size: squashed, or in one corner. This looks, and sizes it anew when the two differ.
export function keepFitted(map, container, win = window) {
  const check = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    const drawn = map.getCanvas().style;
    // The drawn size is rounded to whole picture points, so it may be off by a fraction.
    if (Math.abs(parseFloat(drawn.width) - width) > 1 || Math.abs(parseFloat(drawn.height) - height) > 1) map.resize();
  };
  for (const name of ['resize', 'orientationchange', 'pageshow']) win.addEventListener(name, check);
  win.visualViewport?.addEventListener('resize', check);
  if (win.ResizeObserver) new win.ResizeObserver(check).observe(container);
  // Not every change is announced.
  win.setInterval(check, 500);
  return check;
}
