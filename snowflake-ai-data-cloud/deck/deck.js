/* Snowflake Executive Master Deck - Safe Keyboard & Responsive Scaling Engine */
(function () {
  'use strict';

  const STAGE_W = 1440;
  const STAGE_H = 810;

  const slides = Array.from(document.querySelectorAll('.slide'));
  const total = slides.length;
  const stage = document.getElementById('deck-stage');
  const counterEl = document.getElementById('hud-counter');
  const fillEl = document.getElementById('progress-fill');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnGrid = document.getElementById('btn-grid');

  let currentIndex = 0;
  let gridMode = false;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function applyScale() {
    if (gridMode) {
      const colWidth = Math.min((window.innerWidth - 124) / 2, 720);
      const scale = Math.max(0.25, colWidth / STAGE_W);
      slides.forEach((slide) => {
        slide.style.transform = 'scale(' + scale.toFixed(4) + ')';
        slide.style.marginBottom = '-' + Math.round(STAGE_H * (1 - scale)) + 'px';
        slide.style.marginRight = '-' + Math.round(STAGE_W * (1 - scale)) + 'px';
      });
      stage.style.transform = '';
      return;
    }

    slides.forEach((slide) => {
      slide.style.transform = '';
      slide.style.marginBottom = '';
      slide.style.marginRight = '';
    });

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / STAGE_W, vh / STAGE_H);
    stage.style.transform = 'scale(' + scale.toFixed(4) + ')';
  }

  function goTo(index) {
    const safeIdx = Math.max(0, Math.min(total - 1, index));
    currentIndex = safeIdx;

    slides.forEach((s, idx) => {
      s.classList.toggle('active', idx === currentIndex);
    });

    if (counterEl) {
      counterEl.textContent = pad2(currentIndex + 1) + ' / ' + pad2(total);
    }
    if (fillEl) {
      fillEl.style.width = (((currentIndex + 1) / total) * 100).toFixed(2) + '%';
    }
    if (window.location.hash !== '#slide-' + (currentIndex + 1)) {
      window.history.replaceState(null, '', '#slide-' + (currentIndex + 1));
    }
  }

  function toggleGrid(forceState) {
    gridMode = typeof forceState === 'boolean' ? forceState : !gridMode;
    document.body.classList.toggle('grid-mode', gridMode);
    if (btnGrid) {
      btnGrid.textContent = gridMode ? 'Present' : 'Grid';
    }
    applyScale();
  }

  // Click slide in grid mode to jump & present
  slides.forEach((slide, idx) => {
    slide.addEventListener('click', (evt) => {
      if (!gridMode) return;
      evt.preventDefault();
      goTo(idx);
      toggleGrid(false);
    });
  });

  if (btnPrev) btnPrev.addEventListener('click', () => goTo(currentIndex - 1));
  if (btnNext) btnNext.addEventListener('click', () => goTo(currentIndex + 1));
  if (btnGrid) btnGrid.addEventListener('click', () => toggleGrid());

  document.addEventListener('keydown', (evt) => {
    if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
    if (evt.key === 'ArrowRight' || evt.key === 'ArrowDown' || evt.key === 'PageDown' || evt.key === ' ') {
      if (gridMode) return;
      evt.preventDefault();
      goTo(currentIndex + 1);
    } else if (evt.key === 'ArrowLeft' || evt.key === 'ArrowUp' || evt.key === 'PageUp') {
      if (gridMode) return;
      evt.preventDefault();
      goTo(currentIndex - 1);
    } else if (evt.key === 'Home') {
      evt.preventDefault();
      goTo(0);
    } else if (evt.key === 'End') {
      evt.preventDefault();
      goTo(total - 1);
    } else if (evt.key === 'g' || evt.key === 'G') {
      evt.preventDefault();
      toggleGrid();
    } else if (evt.key === 'Escape' && gridMode) {
      evt.preventDefault();
      toggleGrid(false);
    } else if (/^[0-9]$/.test(evt.key)) {
      const target = evt.key === '0' ? 9 : Number(evt.key) - 1;
      if (target >= 0 && target < total) {
        goTo(target);
        if (gridMode) toggleGrid(false);
      }
    }
  });

  window.addEventListener('resize', applyScale);

  // Restore hash slide on initial load
  const match = window.location.hash.match(/^#slide-(\d+)$/);
  const initialSlide = match ? Number(match[1]) - 1 : 0;
  goTo(initialSlide);
  applyScale();
})();
