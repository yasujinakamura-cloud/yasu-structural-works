(() => {
  const road = document.getElementById("road");
  const label = document.getElementById("heroLabel");
  if (!road || !label) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  const counts = { structure: 8, light: 4, velocity: 4, nocturne: 6 };
  const photos = Object.entries(counts).flatMap(([series, n]) =>
    Array.from({ length: n }, (_, i) => {
      const num = String(i + 1).padStart(3, "0");
      return {
        series,
        file: `${num}.jpg`,
        src: `/series/${series}/images/${num}.jpg`,
        href: `/series/${series}/intro.html`,
        name: `${series} — ${num}`,
      };
    })
  );

  const details = {};
  Object.keys(counts).forEach((series) => {
    fetch(`/series/${series}/${series}.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) details[series] = data;
      })
      .catch(() => {});
  });

  const GAP = 6;
  const rand = (a, b) => a + Math.random() * (b - a);
  let lanes = 5;
  let laneH = 0;
  let width = 0;
  let cars = [];
  let deck = [];
  let slow = 1;
  let last = 0;
  let frame = null;

  const nextPhoto = () => {
    if (!deck.length) deck = [...photos].sort(() => Math.random() - 0.5);
    return deck.pop();
  };

  const laneY = (lane) => GAP + lane * (laneH + GAP);

  const makeCar = (lane, x) => {
    const photo = nextPhoto();
    const el = document.createElement("a");
    el.className = "car";
    el.href = photo.href;
    el.setAttribute("aria-label", photo.name);
    el.tabIndex = -1;
    const img = document.createElement("img");
    img.src = photo.src;
    img.alt = "";
    img.decoding = "async";
    el.append(img);
    const w = laneH * rand(1.2, 1.9);
    el.style.width = `${w}px`;
    el.style.height = `${laneH}px`;
    el.addEventListener("mouseenter", () => (label.textContent = photo.name));
    el.addEventListener("mouseleave", () => (label.textContent = "Rush hour"));
    el.addEventListener("click", (event) => {
      event.preventDefault();
      openViewer(photo, el);
    });
    road.append(el);
    const cruise = rand(70, 190);
    const car = { el, x, w, lane, y: laneY(lane), v: cruise, cruise, cooldown: rand(1, 3) };
    place(car);
    return car;
  };

  const place = (car) => {
    car.el.style.transform = `translate3d(${car.x}px, ${car.y}px, 0)`;
  };

  const inLane = (lane) => cars.filter((c) => c.lane === lane);

  const leaderOf = (car, lane = car.lane) => {
    let best = null;
    for (const c of inLane(lane)) {
      if (c === car || c.x >= car.x) continue;
      if (!best || c.x > best.x) best = c;
    }
    return best;
  };

  const laneFree = (car, lane) =>
    inLane(lane).every((c) => c.x + c.w + GAP * 4 < car.x || c.x > car.x + car.w + GAP * 4);

  const build = () => {
    road.textContent = "";
    cars = [];
    width = road.clientWidth;
    const h = road.clientHeight;
    lanes = Math.max(4, Math.min(7, Math.round(h / 150)));
    laneH = (h - GAP * (lanes + 1)) / lanes;
    for (let lane = 0; lane < lanes; lane++) {
      let x = rand(-laneH, 0);
      while (x < width + laneH * 2) {
        const car = makeCar(lane, x);
        cars.push(car);
        x += car.w + rand(GAP * 2, laneH * 0.8);
      }
    }
  };

  const step = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;

    for (const car of cars) {
      car.cooldown -= dt;
      const lead = leaderOf(car);
      const gap = lead ? car.x - (lead.x + lead.w) : Infinity;
      let target = car.cruise * slow;

      if (gap < laneH * 0.6) {
        target = Math.min(target, lead.v);
        if (car.cooldown <= 0 && car.cruise > lead.cruise) {
          const options = [car.lane - 1, car.lane + 1]
            .filter((l) => l >= 0 && l < lanes && laneFree(car, l))
            .sort(() => Math.random() - 0.5);
          if (options.length) {
            car.lane = options[0];
            car.cooldown = rand(1.5, 3.5);
          }
        }
      }
      if (gap < GAP) target = 0;

      car.v += (target - car.v) * Math.min(1, dt * 3);
      car.x -= car.v * dt;
      car.y += (laneY(car.lane) - car.y) * Math.min(1, dt * 4);
      place(car);
    }

    cars = cars.filter((car) => {
      if (car.x + car.w > -GAP) return true;
      car.el.remove();
      return false;
    });

    for (let lane = 0; lane < lanes; lane++) {
      const tail = inLane(lane).reduce((m, c) => Math.max(m, c.x + c.w), -Infinity);
      if (tail < width + laneH) {
        cars.push(makeCar(lane, Math.max(width, tail) + rand(GAP * 2, laneH * 0.8)));
      }
    }

    frame = requestAnimationFrame(step);
  };

  const start = () => {
    stop();
    build();
    if (reduce.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = null;
  };

  const viewer = document.getElementById("viewer");
  const viewerImg = document.getElementById("viewerImg");
  const field = (id) => document.getElementById(id);
  let source = null;
  let lastFocus = null;

  const flipFrom = (rect) => {
    const to = viewerImg.getBoundingClientRect();
    if (!rect || !to.width) return;
    viewerImg.style.transition = "none";
    viewerImg.style.transform = `translate(${rect.left - to.left}px, ${rect.top - to.top}px) scale(${rect.width / to.width}, ${rect.height / to.height})`;
    viewerImg.getBoundingClientRect();
    viewerImg.style.transition = reduce.matches ? "none" : "transform 0.7s cubic-bezier(0.2, 0.8, 0.2, 1)";
    viewerImg.style.transform = "";
  };

  const openViewer = (photo, el) => {
    const data = details[photo.series] || {};
    const item = (data.images || []).find((img) => img.file === photo.file) || {};
    field("viewerSeries").textContent = `${(data.title || photo.series).toUpperCase()} — ${photo.file.replace(".jpg", "")}`;
    field("viewerStatement").textContent = item.statement || data.statement || data.definition || "";
    field("viewerCamera").textContent = item.camera || "—";
    field("viewerLens").textContent = item.lens || "—";
    viewerImg.alt = item.statement || photo.name;

    source = el;
    lastFocus = document.activeElement;
    const rect = el.getBoundingClientRect();
    el.classList.remove("is-zoomed");
    el.style.visibility = "hidden";
    stop();

    viewerImg.src = photo.src;
    viewer.hidden = false;
    const show = () => {
      flipFrom(rect);
      requestAnimationFrame(() => viewer.classList.add("is-open"));
      viewer.querySelector(".viewer__close").focus({ preventScroll: true });
    };
    if (viewerImg.complete && viewerImg.naturalWidth) show();
    else viewerImg.onload = show;
  };

  const closeViewer = () => {
    if (viewer.hidden) return;
    viewer.classList.remove("is-open");
    const target = source && source.isConnected ? source.getBoundingClientRect() : null;
    const to = viewerImg.getBoundingClientRect();
    if (target && to.width && !reduce.matches) {
      viewerImg.style.transition = "transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)";
      viewerImg.style.transform = `translate(${target.left - to.left}px, ${target.top - to.top}px) scale(${target.width / to.width}, ${target.height / to.height})`;
    }
    setTimeout(() => {
      viewer.hidden = true;
      viewerImg.style.transition = "none";
      viewerImg.style.transform = "";
      if (source) source.style.visibility = "";
      source = null;
      if (!reduce.matches) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    }, reduce.matches ? 0 : 500);
  };

  viewer.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", closeViewer));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeViewer();
  });

  const spotlight = () => {
    if (!frame) return;
    const pad = laneH;
    const visible = cars.filter(
      (c) => c.x > pad && c.x + c.w < width - pad && !c.el.classList.contains("is-zoomed")
    );
    if (visible.length) {
      const car = visible[Math.floor(Math.random() * visible.length)];
      const originY = car.lane === 0 ? "top" : car.lane === lanes - 1 ? "bottom" : "center";
      car.el.style.transformOrigin = `center ${originY}`;
      car.el.classList.add("is-zoomed");
      setTimeout(() => car.el.classList.remove("is-zoomed"), 2600);
    }
  };
  setInterval(spotlight, 3200);

  road.addEventListener("mouseenter", () => (slow = 0.25));
  road.addEventListener("mouseleave", () => (slow = 1));
  reduce.addEventListener("change", start);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (!reduce.matches && viewer.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (viewer.hidden) start();
    }, 200);
  });

  start();
})();
