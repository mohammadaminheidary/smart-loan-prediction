const digit = /\p{Decimal_Number}/u;

export function createRollingDigits(element) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const lanes = [];
  element.replaceChildren();
  element.dir = 'ltr';

  return (text, { direction, nextText, offset = 0 } = {}) => {
    const motionAllowed = !reducedMotion.matches;
    const characters = Array.from(text).reverse();
    const upcoming = motionAllowed && nextText ? Array.from(nextText).reverse() : [];

    // Work from the right so the existing digits keep their column at 999 → 1,000.
    while (lanes.length > characters.length) lanes.pop().remove();
    characters.forEach((character, index) => {
      let lane = lanes[index];
      if (!lane) {
        lane = document.createElement('span');
        lane.className = 'digit-lane';
        const glyph = document.createElement('span');
        glyph.addEventListener('animationend', () => delete lane.dataset.roll);
        lane.append(glyph);
        lanes.push(lane);
        element.prepend(lane);
      }

      const glyph = lane.firstChild;
      const previous = glyph.textContent;
      const next = upcoming[index];
      if (next !== undefined && next !== character && digit.test(character) && digit.test(next)) {
        if (glyph.dataset.next !== next) glyph.dataset.next = next;
        // Two glyphs share this strip, so half its height is one digit.
        glyph.style.translate = `0 ${-offset * 50}%`;
      } else if (glyph.hasAttribute('data-next')) {
        delete glyph.dataset.next;
        glyph.style.removeProperty('translate');
      }

      if (!direction || !motionAllowed) delete lane.dataset.roll;
      if (previous === character) return;
      if (direction && motionAllowed && digit.test(previous) && digit.test(character)) {
        if (!lane.dataset.roll) {
          lane.dataset.previous = previous;
          lane.dataset.roll = direction;
        }
      } else {
        delete lane.dataset.roll;
      }
      glyph.textContent = character;
    });
  };
}
