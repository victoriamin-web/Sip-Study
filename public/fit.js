// Scales a fixed-size stage to fit the window (letterboxed, centred).
export function fitStage(el) {
  const w = parseFloat(el.style.width), h = parseFloat(el.style.height);
  const apply = () => {
    const s = Math.min(innerWidth / w, innerHeight / h);
    el.style.transform = `translate(${-w * s / 2}px, ${-h * s / 2}px) scale(${s})`;
  };
  addEventListener('resize', apply);
  apply();
}
