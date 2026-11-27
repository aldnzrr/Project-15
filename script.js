/* ============================================================
   Nara Visual — interactions & motion
   GSAP + ScrollTrigger + Lenis (smooth scroll)
   ============================================================ */
(() => {
  gsap.registerPlugin(ScrollTrigger);

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const body = document.body;
  const STATIC = /[?&]static/.test(location.search);
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const INSTANT = STATIC || REDUCE;
  const HOVER = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const U = () => innerWidth / (innerWidth <= 580 ? 580 : innerWidth <= 1080 ? 1080 : 1600);
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const reveals = []; // one-shot tweens (completed instantly in static / reduced mode)

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  if (STATIC) body.classList.add('static');

  /* ---------- Text splitting ---------- */
  const splitWords = (el, cls = 'wi') => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(w => `<span class="w"><span class="${cls}">${esc(w)}</span></span>`).join(' ');
    return $$('.' + cls, el);
  };
  const splitChars = el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(w => `<span class="w">${[...w].map(c => `<span class="c">${esc(c)}</span>`).join('')}</span>`).join(' ');
    return $$('.c', el);
  };
  const splitPlain = el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(w => `<span class="sw">${esc(w)}</span>`).join(' ');
    return $$('.sw', el);
  };

  $$('.roll').forEach(r => {
    const t = esc(r.dataset.text || r.textContent);
    r.innerHTML = `<span class="rIn"><span>${t}</span><span>${t}</span></span>`;
  });

  /* ---------- Contour lines (living, flowing, cursor-reactive) ---------- */
  const rand = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);
  const LW = 1600, LH = 900, LSTEP = 25;
  const lineFields = $$('.linesBackground').map(el => {
    const n = +el.dataset.lines || 16;
    const f = {
      el, n, p1: rand() * 6, p2: rand() * 6, a1: 60 + rand() * 60, a2: 30 + rand() * 40,
      speed: .16 + rand() * .1, seed: rand() * 100, visible: false,
      mx: -9999, my: -9999, tx: -9999, ty: -9999, force: 0, tForce: 0
    };
    let paths = '';
    for (let k = 0; k < n; k++) paths += '<path pathLength="1"/>';
    el.innerHTML = `<svg viewBox="0 0 ${LW} ${LH + 200}" preserveAspectRatio="none">${paths}</svg>`;
    f.paths = $$('path', el);
    return f;
  });
  function drawField(f, time) {
    const t = time * f.speed;
    const breathe = 1 + Math.sin(time * .35 + f.seed) * .12;
    for (let k = 0; k < f.n; k++) {
      const off = k * (LH / f.n) * .9, phase = k * .11;
      let d = '';
      for (let x = 0; x <= LW; x += LSTEP) {
        const u = x / LW;
        let y = off + 120
          + Math.sin(u * 5.2 + f.p1 + phase + t) * f.a1 * (1 - k / f.n * .5) * breathe
          + Math.sin(u * 11.3 + f.p2 - phase * 2 - t * 1.4) * f.a2 * .5
          + Math.cos(u * 2.1 + k * .3 + t * .6) * 40;
        if (f.force > .001) {
          const dx = x - f.mx, dy = y - f.my;
          const g = Math.exp(-(dx * dx) / 52000 - (dy * dy) / 26000);
          y += (dy >= 0 ? 1 : -1) * g * 70 * f.force;
        }
        d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1);
      }
      f.paths[k].setAttribute('d', d);
    }
  }
  const lineIO = new IntersectionObserver(es => es.forEach(e => {
    const f = lineFields.find(q => q.el === e.target);
    if (f) f.visible = e.isIntersecting;
  }));
  lineFields.forEach(f => { drawField(f, 0); lineIO.observe(f.el); });
  window.addEventListener('mousemove', e => {
    lineFields.forEach(f => {
      if (!f.visible) return;
      const r = f.el.getBoundingClientRect();
      const host = f.el.parentElement.getBoundingClientRect();
      const inHost = e.clientX >= host.left && e.clientX <= host.right && e.clientY >= host.top && e.clientY <= host.bottom;
      f.tForce = inHost ? 1 : 0;
      f.tx = (e.clientX - r.left) / r.width * LW;
      f.ty = (e.clientY - r.top) / r.height * (LH + 200);
      if (f.mx < -9000) { f.mx = f.tx; f.my = f.ty; }
    });
  }, { passive: true });
  if (!INSTANT) {
    gsap.ticker.add(time => {
      lineFields.forEach(f => {
        if (!f.visible) return;
        f.mx += (f.tx - f.mx) * .08;
        f.my += (f.ty - f.my) * .08;
        f.force += (f.tForce - f.force) * .05;
        drawField(f, time);
      });
    });
  }

  /* ---------- Smooth scroll (Lenis) ---------- */
  let lenis = null;
  if (!INSTANT && typeof Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, touchMultiplier: 1.3, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  const scrollToTarget = target => {
    const el = target === '#top' ? 0 : $(target);
    if (el === null) return;
    if (lenis) lenis.scrollTo(el, { duration: 1.6, easing: t => (t < .5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2) });
    else (el === 0 ? scrollTo({ top: 0, behavior: 'smooth' }) : el.scrollIntoView({ behavior: 'smooth' }));
  };
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const href = a.getAttribute('href');
    e.preventDefault();
    if (href.length > 1) { closeMenu(); scrollToTarget(href); }
  }));

  /* ============================================================
     PRELOADER — viewfinder burst, then a window opens onto the hero.
     The hero is already rendered underneath; the preloader is four solid
     panels around a frame. Opening = translating those panels away
     (compositor-only), so there is never an image swap or a resize.
     ============================================================ */
  const hero = $('.headerBigBlock');
  const heroImg = $('.heroImg');
  let booting = !INSTANT, pendingRefresh = false;
  const safeRefresh = () => { if (booting) pendingRefresh = true; else ScrollTrigger.refresh(); };

  function runPreloader() {
    return new Promise(resolve => {
      const pl = $('.preloader');
      if (INSTANT) { pl.remove(); resolve(); return; }

      const imgs = $$('.plImgs img');
      const num = $('.plCount .num');
      const bar = $('.plBar i');
      const wordsInner = $('.plWordsInner');
      const nWords = wordsInner.children.length;
      const counter = { v: 0 };
      const setNum = () => {
        num.textContent = String(Math.round(counter.v)).padStart(3, '0');
        gsap.set(bar, { scaleX: counter.v / 100 });
      };

      // Keep the viewfinder still (only the black panels show) until the page has
      // finished its first heavy work — so the opening animation never stutters.
      const parts = '.plGrid, .plTop, .plFrame, .plWords, .plBottom, .plBar';
      gsap.set(parts, { autoAlpha: 0 });
      let intro = null, creep = null;
      const twoFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const settle = Promise.race([
        (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => new Promise(r => setTimeout(r, 250))),
        new Promise(r => setTimeout(r, 1400))
      ]).then(twoFrames);

      const ready = im => (im.complete && im.naturalWidth ? Promise.resolve() :
        new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); }))
        .then(() => (im.decode ? im.decode().catch(() => {}) : 0));
      const loaded = Promise.all([...imgs, heroImg].map(ready));

      settle.then(() => {
        gsap.set(parts, { autoAlpha: 1 });
        intro = gsap.timeline();
        intro.from('.plGrid span', { scale: 0, duration: 1.4, ease: 'expo.out', stagger: .08 })
          .from('.plTop .plMeta', { y: -20, autoAlpha: 0, duration: .9, ease: 'expo.out', stagger: .08 }, .1)
          .from('.plImgs', { scale: .6, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, .15)
          .from('.corner', { scale: 0, duration: 1, ease: 'expo.out', stagger: .05 }, .3)
          .from('.focus', { scale: 2.4, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, .35)
          .from('.plCount', { yPercent: 100, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, .2)
          .from(['.plCaption', '.plWords'], { y: 20, autoAlpha: 0, duration: .9, ease: 'expo.out' }, .45);
        creep = gsap.to(counter, { v: 24, duration: 3, ease: 'power1.out', onUpdate: setNum });
        return Promise.race([loaded, new Promise(r => setTimeout(r, 6000))]);
      }).then(() => gsap.delayedCall(Math.max(0, 1.3 - intro.time()), burst));

      const exif = [[100, '2.8', 250], [200, '4', 125], [400, '5.6', 500], [160, '8', 160], [320, '2.8', 200], [100, '11', 320], [100, '4', 250]];
      const setExif = i => {
        const [iso, f, s] = exif[i % exif.length];
        $('.iso').textContent = iso; $('.fstop').textContent = f; $('.shutter').textContent = s;
      };

      function burst() {
        creep.kill();
        // All layout work happens now, while the frame is still and everything is covered.
        ScrollTrigger.refresh();
        pendingRefresh = false;
        gsap.delayedCall(.12, shoot);
      }
      function shoot() {
        const step = .34, shots = imgs.length + 1;
        const tl = gsap.timeline({ onComplete: expand });
        tl.to(counter, { v: 100, duration: step * shots + .25, ease: 'power2.inOut', onUpdate: setNum }, 0);
        imgs.forEach((im, i) => {
          const t = i * step;
          tl.fromTo(im, { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.3 },
            { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: .6, ease: 'expo.out' }, t)
            .fromTo('.plFlash', { opacity: .28 }, { opacity: 0, duration: .32, ease: 'power2.out' }, t)
            .fromTo('.focus', { scale: 1.3 }, { scale: 1, duration: .4, ease: 'expo.out' }, t)
            .to(wordsInner, { yPercent: -100 * i / nWords, duration: .5, ease: 'expo.out' }, t)
            .call(setExif, [i], t);
        });
        // Final shot: the window simply becomes transparent — what you see is the real hero.
        const t = imgs.length * step;
        tl.to(['.plImgs', '.mC'], { autoAlpha: 0, duration: .45, ease: 'power2.out' }, t)
          .fromTo('.plFlash', { opacity: .35 }, { opacity: 0, duration: .45, ease: 'power2.out' }, t)
          .fromTo('.focus', { scale: 1.3 }, { scale: 1, duration: .4, ease: 'expo.out' }, t)
          .to(wordsInner, { yPercent: -100 * (nWords - 1) / nWords, duration: .5, ease: 'expo.out' }, t)
          .call(setExif, [imgs.length], t)
          .add(startHeroMotion, t)
          .to({}, { duration: .4 }); // hold on the final frame
      }

      function expand() {
        const fw = $('.plFrame').offsetWidth, fh = $('.plFrame').offsetHeight;
        const dx = (innerWidth - fw) / 2 + 30, dy = (innerHeight - fh) / 2 + 30;
        const E = { duration: 1.6, ease: 'expo.inOut' };
        const tl = gsap.timeline({ onComplete: () => { pl.remove(); unlock(); } });
        tl.to(['.plTop', '.plBottom', '.plWords', '.plGrid', '.focus', '.plBar', '.plFlash'], { autoAlpha: 0, duration: .5, ease: 'power2.out' }, 0)
          .to('.mT', { yPercent: -100, ...E }, .1)
          .to('.mB', { yPercent: 100, ...E }, .1)
          .to('.mL', { xPercent: -100, ...E }, .1)
          .to('.mR', { xPercent: 100, ...E }, .1)
          .to('.corner.tl', { x: -dx, y: -dy, ...E }, .1)
          .to('.corner.tr', { x: dx, y: -dy, ...E }, .1)
          .to('.corner.bl', { x: -dx, y: dy, ...E }, .1)
          .to('.corner.br', { x: dx, y: dy, ...E }, .1)
          .call(resolve, null, 1.15); // hero text rises while the window finishes opening
      }
    });
  }

  /* ============================================================
     HERO — one photo, gentle continuous motion (transform-only)
     ============================================================ */
  const heroChars = splitChars($('.heroTitle'));
  gsap.set(heroChars, { yPercent: 115 });
  gsap.set('.heroLabel .innerLabel', { yPercent: 100, autoAlpha: 0 });
  gsap.set('#header .innerHeader > *', { y: -30, autoAlpha: 0 });
  if (!INSTANT) gsap.set('.headerBigBlock .overlay', { opacity: 0 });

  let heroMotionOn = false;
  function startHeroMotion() {
    if (heroMotionOn || INSTANT) return;
    heroMotionOn = true;
    // Slow breathing zoom from exactly scale 1 — nothing jumps
    gsap.to(heroImg, { scale: 1.08, duration: 18, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  function heroIntro() {
    const tl = gsap.timeline();
    tl.to('.headerBigBlock .overlay', { opacity: 1, duration: 1.8, ease: 'sine.inOut' }, 0)
      .to(heroChars, { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: .016 }, .05)
      .to('.heroLabel .dot circle', { strokeDashoffset: 0, duration: 1, ease: 'power2.out' }, .15)
      .to('.heroLabel .innerLabel', { yPercent: 0, autoAlpha: 1, duration: 1, ease: 'expo.out' }, .25)
      .to('#header .innerHeader > *', { y: 0, autoAlpha: 1, duration: 1.1, ease: 'expo.out', stagger: .08 }, .35)
      .from('.scrollHint', { y: 20, autoAlpha: 0, duration: .9, ease: 'expo.out' }, .8);
    if (INSTANT) { tl.progress(1); unlock(); }
  }

  // Unlock scrolling only after the opening has fully settled
  function unlock() {
    gsap.delayedCall(INSTANT ? 0 : 1.1, () => {
      body.classList.remove('is-loading');
      if (lenis) lenis.start();
      booting = false;
      // any late refresh waits until the hero text has fully settled
      gsap.delayedCall(1.6, () => { if (pendingRefresh) { pendingRefresh = false; ScrollTrigger.refresh(); } });
      gsap.delayedCall(.2, enableHeroParallax);
    });
  }

  function enableHeroParallax() {
    if (!HOVER || INSTANT) return;
    const hp = $('.heroParallax');
    gsap.to(hp, { scale: 1.04, duration: 2.5, ease: 'sine.inOut' });
    const px = gsap.quickTo(hp, 'x', { duration: 1.8, ease: 'power3' });
    const py = gsap.quickTo(hp, 'y', { duration: 1.8, ease: 'power3' });
    hero.addEventListener('mousemove', e => {
      const nx = e.clientX / innerWidth - .5, ny = e.clientY / innerHeight - .5;
      px(-nx * 26 * U()); py(-ny * 16 * U());
    });
    hero.addEventListener('mouseleave', () => { px(0); py(0); });
  }

  // Hero on scroll: image drifts slower than the page, title lifts away (transforms only)
  gsap.to('.headerBigBlock .background', {
    yPercent: 16, ease: 'none',
    scrollTrigger: { trigger: '.headerBigBlock', start: 'top top', end: 'bottom top', scrub: true }
  });
  gsap.to('.headerBigBlock .innerContent', {
    yPercent: -45, autoAlpha: 0, ease: 'none',
    scrollTrigger: { trigger: '.headerBigBlock', start: 'top top', end: '55% top', scrub: true }
  });
  gsap.to('.scrollHint', { autoAlpha: 0, scrollTrigger: { trigger: '.headerBigBlock', start: 'top top', end: '15% top', scrub: true } });

  /* ============================================================
     GENERIC REVEALS
     ============================================================ */
  const st = (trigger, start = 'top 86%') => ({ trigger, start, once: true });

  $$('[data-reveal]').forEach(el => {
    if (el.classList.contains('textTitle')) {
      const tl = gsap.timeline({ scrollTrigger: st(el) });
      tl.to($$('.dot circle', el), { strokeDashoffset: 0, duration: 1, ease: 'power2.out' })
        .from($$('.innerLabel', el), { yPercent: 100, autoAlpha: 0, duration: 1, ease: 'expo.out' }, .15);
      reveals.push(tl);
    } else {
      reveals.push(gsap.from(el, { yPercent: 50, autoAlpha: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: st(el) }));
    }
  });

  $$('[data-fade]').forEach(el => {
    reveals.push(gsap.from(el, { y: 40 * U(), autoAlpha: 0, duration: 1.3, ease: 'expo.out', delay: .1, scrollTrigger: st(el, 'top 90%') }));
  });

  $$('[data-split]').forEach(el => {
    const words = splitWords(el);
    reveals.push(gsap.from(words, { yPercent: 115, rotate: 3, transformOrigin: '0% 100%', duration: 1.2, ease: 'expo.out', stagger: .045, scrollTrigger: st(el, 'top 88%') }));
  });

  // Scroll-scrubbed word highlight (about intro)
  $$('[data-scrub-words]').forEach(el => {
    const words = splitPlain(el);
    if (INSTANT) { gsap.set(words, { opacity: 1 }); return; }
    gsap.to(words, { opacity: 1, ease: 'none', stagger: .1, scrollTrigger: { trigger: el, start: 'top 78%', end: 'bottom 45%', scrub: .6 } });
  });

  // Image clip reveals + inner zoom
  $$('.clipReveal').forEach(el => {
    const img = $('img', el);
    const tl = gsap.timeline({ scrollTrigger: st(el, 'top 90%') });
    tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut' })
      .from(img, { scale: 1.35, duration: 2, ease: 'expo.out' }, .25);
    reveals.push(tl);
  });

  // Parallax images
  $$('[data-parallax]').forEach(img => {
    const p = Math.min(+img.dataset.parallax || 8, 9);
    gsap.fromTo(img, { yPercent: -p }, {
      yPercent: p, ease: 'none',
      scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
    });
  });

  // Different-speed parallax (culture images)
  $$('[data-speed]').forEach(el => {
    if (el.classList.contains('marquee')) return;
    const s = +el.dataset.speed;
    gsap.fromTo(el, { y: -s * 10 * U() }, { y: s * 10 * U(), ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  // Contour lines draw in
  $$('.linesBackground[data-draw] path').forEach((p, i) => {
    p.style.strokeDasharray = 1; p.style.strokeDashoffset = 1;
    gsap.to(p, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: p.closest('section'), start: 'top 85%', end: 'bottom 40%', scrub: 1 } });
  });

  // Divider
  reveals.push(gsap.from('.divider', { scaleX: 0, duration: 1.6, ease: 'expo.inOut', scrollTrigger: st('.divider', 'top 92%') }));

  /* ---------- Stats ---------- */
  $$('.stat').forEach((s, i) => {
    const b = $('[data-count]', s);
    const target = +b.dataset.count, o = { v: 0 };
    const tl = gsap.timeline({ scrollTrigger: st('.stats', 'top 85%'), delay: i * .12 });
    tl.from($('.statLine', s), { scaleX: 0, duration: 1.4, ease: 'expo.inOut' })
      .from($('.statNum', s), { yPercent: 40, autoAlpha: 0, duration: 1.2, ease: 'expo.out' }, .2)
      .to(o, { v: target, duration: 2.2, ease: 'power3.out', onUpdate: () => (b.textContent = Math.round(o.v)) }, .2)
      .from($('.statLabel', s), { y: 14, autoAlpha: 0, duration: 1, ease: 'expo.out' }, .4);
    reveals.push(tl);
  });

  /* ---------- Services list ---------- */
  $$('.subCol').forEach(col => {
    const rows = $$('.service', col);
    const tl = gsap.timeline({ scrollTrigger: st(col, 'top 85%') });
    tl.from(rows.map(r => $('.sLine', r)), { scaleX: 0, duration: 1.3, ease: 'expo.inOut', stagger: .1 })
      .from(rows.map(r => $('.smallTitle', r)), { yPercent: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: .1 }, .25)
      .from(rows.map(r => $('.num', r)), { autoAlpha: 0, duration: .8, stagger: .1 }, .4);
    reveals.push(tl);
  });

  // Floating preview that follows the cursor
  if (HOVER) {
    const sp = $('.servicePreview'), spInner = $('.spInner');
    const rows = $$('.service');
    const pics = rows.map(r => { const im = new Image(); im.src = r.dataset.img; im.alt = ''; spInner.appendChild(im); return im; });
    const xTo = gsap.quickTo(sp, 'x', { duration: .7, ease: 'power3' });
    const yTo = gsap.quickTo(sp, 'y', { duration: .7, ease: 'power3' });
    const rTo = gsap.quickTo(sp, 'rotation', { duration: .8, ease: 'power3' });
    let lastX = 0;
    gsap.set(sp, { x: innerWidth / 2, y: innerHeight / 2 });
    window.addEventListener('mousemove', e => {
      xTo(e.clientX); yTo(e.clientY);
      rTo(gsap.utils.clamp(-12, 12, (e.clientX - lastX) * .6)); lastX = e.clientX;
    });
    rows.forEach((r, i) => r.addEventListener('mouseenter', () => {
      sp.classList.add('on'); pics.forEach((p, k) => p.classList.toggle('on', k === i));
    }));
    $('.servicesBlock .bottom .col:nth-child(2)').addEventListener('mouseleave', () => sp.classList.remove('on'));
  }

  /* ============================================================
     PROCESS — stacking cards
     ============================================================ */
  const cards = $$('.pCard');
  cards.forEach((card, i) => {
    reveals.push(gsap.from($('.pImg img', card), { scale: 1.3, duration: 1.8, ease: 'expo.out', scrollTrigger: st(card, 'top 85%') }));
    if (i === cards.length - 1) return;
    const next = cards[i + 1];
    gsap.to(card, {
      scale: .92, filter: 'brightness(.55)', ease: 'none',
      scrollTrigger: { trigger: next, start: 'top 75%', end: () => `top ${parseFloat(getComputedStyle(next).top) || 0}px`, scrub: true, invalidateOnRefresh: true }
    });
  });
  ScrollTrigger.create({
    trigger: '.processCards', start: 'top 60%', end: 'bottom 70%',
    onUpdate: self => {
      gsap.set('.pnTrack i', { scaleX: self.progress });
      $('.pnCurrent').textContent = '0' + Math.min(4, Math.floor(self.progress * 4) + 1);
    }
  });

  /* ============================================================
     PROJECTS — titles & tags
     ============================================================ */
  $$('.project').forEach(p => {
    reveals.push(gsap.from([$('.tags', p), $('.smallTitle', p)], { y: 30 * U(), autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: .1, scrollTrigger: st(p, 'top 70%') }));
  });

  /* ============================================================
     HORIZONTAL GALLERY (pinned)
     ============================================================ */
  const hTrack = $('.hTrack');
  const hDist = () => Math.max(0, hTrack.scrollWidth - innerWidth);
  const hItems = $$('.hItem');
  const hTween = gsap.to(hTrack, {
    x: () => -hDist(), ease: 'none',
    scrollTrigger: {
      trigger: '.hGallery', start: 'top top', end: () => '+=' + hDist(), pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
      onUpdate: self => { $('.hCur').textContent = String(Math.min(hItems.length, Math.floor(self.progress * hItems.length) + 1)).padStart(2, '0'); }
    }
  });
  hItems.forEach(item => {
    gsap.fromTo($('img', item), { scale: 1.22, xPercent: -8 }, {
      xPercent: 8, ease: 'none',
      scrollTrigger: { trigger: item, containerAnimation: hTween, start: 'left right', end: 'right left', scrub: true }
    });
    gsap.from(item, {
      y: 80 * U(), rotate: 2, autoAlpha: 0, duration: 1.2, ease: 'expo.out',
      scrollTrigger: { trigger: item, containerAnimation: hTween, start: 'left 92%', once: true }
    });
  });
  reveals.push(gsap.from('.hIntro .bigTitle', { yPercent: 30, autoAlpha: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: st('.hGallery', 'top 70%') }));

  /* ============================================================
     MARQUEES (velocity reactive)
     ============================================================ */
  const marquees = $$('.marquee').map(m => {
    const track = $('.marqueeTrack', m);
    const group = document.createElement('div');
    group.className = 'marqueeGroup';
    [...track.children].forEach(c => group.appendChild(c));
    track.appendChild(group);
    for (let i = 0; i < 3; i++) track.appendChild(group.cloneNode(true));
    return { m, track, group, w: 0, visible: true, x: 0, ts: 1, speed: +m.dataset.speed || 40, rev: m.hasAttribute('data-reverse'), skew: $$('.mItem', m) };
  });
  let boost = 0, dir = 1;
  const mqIO = new IntersectionObserver(es => es.forEach(e => { const q = marquees.find(o => o.m === e.target); if (q) q.visible = e.isIntersecting; }));
  marquees.forEach(q => mqIO.observe(q.m));
  window.addEventListener('resize', () => marquees.forEach(q => { q.w = 0; }));
  ScrollTrigger.create({ onUpdate: self => { dir = self.direction; boost = Math.min(Math.abs(self.getVelocity()) / 220, 7); } });
  if (!INSTANT) {
    gsap.ticker.add((time, dt) => {
      const sec = dt / 1000;
      marquees.forEach(q => {
        const target = dir * (1 + boost) * (q.rev ? -1 : 1);
        q.ts += (target - q.ts) * .06;
        if (!q.visible) return;
        const w = q.w || (q.w = q.group.offsetWidth);
        q.x -= q.speed * 2 * U() * q.ts * sec;
        if (q.x <= -w) q.x += w;
        if (q.x > 0) q.x -= w;
        q.track.style.transform = `translate3d(${q.x}px,0,0)`;
        if (q.skew.length) gsap.set(q.skew, { skewX: -(q.ts - (q.rev ? -1 : 1) * dir) * 1.4 });
      });
      boost *= .93;
    });
  }
  reveals.push(gsap.from('.marqueeBlock .marquee', { yPercent: 60, autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: st('.marqueeBlock', 'top 95%') }));

  /* ============================================================
     QUOTE SLIDER
     ============================================================ */
  const slides = $$('.slide');
  const slideWords = slides.map(s => splitWords($('blockquote', s)));
  const current = $('.counter .current');
  let idx = 0, busy = false, timerTween;
  slides.forEach((s, i) => { if (i) { gsap.set(slideWords[i], { yPercent: 115 }); gsap.set($('.author', s), { autoAlpha: 0 }); } });

  const startTimer = () => {
    if (timerTween) timerTween.kill();
    timerTween = gsap.fromTo('.sliderTimer i', { scaleX: 0 }, { scaleX: 1, duration: 7, ease: 'none', onComplete: () => goTo(idx + 1, 1) });
  };
  function goTo(n, d) {
    if (busy) return;
    n = (n + slides.length) % slides.length;
    if (n === idx) return;
    busy = true;
    const out = slides[idx], inn = slides[n];
    const tl = gsap.timeline({ onComplete: () => { busy = false; } });
    tl.to(slideWords[idx], { yPercent: -115 * d, duration: .55, ease: 'expo.in', stagger: .006 })
      .to($('.author', out), { autoAlpha: 0, y: -10, duration: .4 }, 0)
      .add(() => { out.classList.remove('active'); inn.classList.add('active'); })
      .fromTo(slideWords[n], { yPercent: 115 * d }, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: .012 })
      .fromTo($('.author', inn), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .9, ease: 'expo.out' }, '<.25');
    idx = n;
    gsap.to(current, { yPercent: -100, autoAlpha: 0, duration: .25, onComplete: () => {
      current.textContent = String(idx + 1).padStart(2, '0');
      gsap.fromTo(current, { yPercent: 100, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: .5, ease: 'expo.out' });
    } });
    startTimer();
  }
  $('.arrowButton.next').addEventListener('click', () => goTo(idx + 1, 1));
  $('.arrowButton.prev').addEventListener('click', () => goTo(idx - 1, -1));
  ScrollTrigger.create({ trigger: '.quoteSliderBlock', start: 'top 60%', once: true, onEnter: startTimer });
  reveals.push(gsap.from('.sliderWrapper', { y: 80 * U(), autoAlpha: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: st('.sliderWrapper', 'top 90%') }));
  reveals.push(gsap.from(slideWords[0], { yPercent: 115, duration: 1.2, ease: 'expo.out', stagger: .012, scrollTrigger: st('.sliderWrapper', 'top 75%') }));

  /* ============================================================
     FOOTER
     ============================================================ */
  gsap.from('.footerInner', { y: -160 * U(), ease: 'none', scrollTrigger: { trigger: 'footer', start: 'top bottom', end: 'top 25%', scrub: true } });
  reveals.push(gsap.from('.mailArrow', { scale: 0, rotate: -180, duration: 1.4, ease: 'expo.out', scrollTrigger: st('.footerMail', 'top 85%') }));
  const clock = $('.clock');
  const tick = () => {
    clock.textContent = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date()).replace('.', ':') + ' WIB';
  };
  tick(); setInterval(tick, 20000);
  $('.year').textContent = new Date().getFullYear();

  /* ============================================================
     HEADER, PROGRESS, ACTIVE MENU
     ============================================================ */
  const header = $('#header');
  let hidden = false;
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: self => {
      const y = self.scroll();
      gsap.set('.scrollProgress i', { scaleX: self.progress });
      header.classList.toggle('solid', y > innerHeight * .85);
      const shouldHide = self.direction === 1 && y > 300 && !body.classList.contains('menu-open');
      if (shouldHide !== hidden) {
        hidden = shouldHide;
        gsap.to(header, { yPercent: hidden ? -140 : 0, duration: .8, ease: 'expo.out' });
      }
    }
  });
  const menuLinks = $$('.menu a');
  ['top', 'about', 'services', 'process', 'projects'].forEach(id => {
    const sec = document.getElementById(id);
    if (!sec) return;
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: self => self.isActive && menuLinks.forEach(a => a.parentElement.classList.toggle('active', a.getAttribute('href') === '#' + id))
    });
  });

  /* ---------- Hamburger ---------- */
  function closeMenu() { if (body.classList.contains('menu-open')) { body.classList.remove('menu-open'); lenis && lenis.start(); } }
  $('.hamburgerBtn').addEventListener('click', () => {
    const open = body.classList.toggle('menu-open');
    if (lenis) open ? lenis.stop() : lenis.start();
    if (open) { hidden = false; gsap.to(header, { yPercent: 0, duration: .6 }); }
  });

  /* ============================================================
     CURSOR + MAGNETIC
     ============================================================ */
  if (HOVER) {
    const cursor = $('.customCursor'), label = $('.cursorLabel');
    const cx = gsap.quickTo(cursor, 'x', { duration: .5, ease: 'power3' });
    const cy = gsap.quickTo(cursor, 'y', { duration: .5, ease: 'power3' });
    window.addEventListener('mousemove', e => { cx(e.clientX); cy(e.clientY); });
    $$('[data-cursor]').forEach(el => {
      el.addEventListener('mouseenter', () => {
        label.textContent = el.dataset.cursor || 'Lihat';
        cursor.classList.add('active');
        cursor.classList.toggle('light', !!el.closest('.headerBigBlock, .quoteSliderBlock'));
      });
      el.addEventListener('mouseleave', () => cursor.classList.remove('active'));
    });
    $$('.button, .sliderWrapper, .arrowButton, .bottomContent, .hEnd').forEach(el => {
      el.addEventListener('mouseenter', () => cursor.classList.remove('active'));
      el.addEventListener('mouseleave', () => { const p = el.parentElement.closest('[data-cursor]'); if (p && p.matches(':hover')) cursor.classList.add('active'); });
    });

    $$('.magnetic').forEach(el => {
      const xTo = gsap.quickTo(el, 'x', { duration: .6, ease: 'power3' });
      const yTo = gsap.quickTo(el, 'y', { duration: .6, ease: 'power3' });
      el.addEventListener('mousemove', e => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * .3);
        yTo((e.clientY - (r.top + r.height / 2)) * .45);
      });
      el.addEventListener('mouseleave', () => gsap.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, .4)' }));
    });
  }

  /* ============================================================
     SHOWREEL OVERLAY
     ============================================================ */
  const ov = $('.showreelOverlay');
  const reelImgs = $$('.reel img', ov);
  let reelTl;
  $('.openShowreel').addEventListener('click', e => {
    ov.style.setProperty('--ox', e.clientX + 'px');
    ov.style.setProperty('--oy', e.clientY + 'px');
    body.classList.add('overlay-open');
    lenis && lenis.stop();
    reelTl = gsap.timeline({ repeat: -1 });
    reelImgs.forEach((im, i) => {
      reelTl.call(() => reelImgs.forEach((o, k) => o.classList.toggle('on', k === i)))
        .fromTo('.reelBar i', { scaleX: i / reelImgs.length }, { scaleX: (i + 1) / reelImgs.length, duration: 2.6, ease: 'none' });
    });
  });
  const closeReel = () => {
    if (!body.classList.contains('overlay-open')) return;
    body.classList.remove('overlay-open');
    reelTl && reelTl.kill();
    lenis && lenis.start();
  };
  $('.closeOverlay').addEventListener('click', closeReel);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { closeReel(); closeMenu(); } });

  /* ============================================================
     BOOT
     ============================================================ */
  window.addEventListener('load', safeRefresh);
  if (document.fonts) document.fonts.ready.then(safeRefresh);

  runPreloader().then(heroIntro);
  if (INSTANT) reveals.forEach(t => t.progress(1));
})();
