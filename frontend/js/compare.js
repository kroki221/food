const Compare = (() => {
  const NS = "http:" + "/" + "/" + "www.w3.org/2000/svg";
  const PALETTE = ["#036048", "#c0504d", "#4a90d9", "#c9a227"];

  const CRITERIA = [
    { key: "readiness", label: "Готовность", kind: "score", unit: "/100", good: "высокая готовность к контакту" },
    { key: "price", label: "Цена", kind: "low", good: "лучшая цена" },
    { key: "delivery", label: "Доставка", kind: "bool", good: "есть доставка" },
    { key: "certs", label: "Документы", kind: "bool", good: "есть сертификаты" },
    { key: "minorder", label: "Мин. заказ", kind: "low", good: "низкий минимальный заказ" },
  ];

  const WEIGHT_LABELS = ["не важно", "обычно", "важно", "критично"];

  let suppliers = [];
  let weights = {};
  let normMatrix = [];
  let rowWinners = {};
  let outreachId = null;
  let outreachMode = "email";
  let totalCells = [];
  let totalRow = null;
  let verdictBox = null;
  let dom = {};

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svg(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
    return node;
  }

  function parseNum(value) {
    if (!value) return null;
    const match = String(value).replace(/[  \s]/g, "").replace(",", ".").match(/\d+(\.\d+)?/);
    return match ? Number(match[0]) : null;
  }

  function bestPrice(s) {
    const list = s.price_list || [];
    let best = null;
    list.forEach((p) => {
      const n = parseNum(p.price);
      if (n !== null && (best === null || n < best.n)) best = { n: n, unit: p.unit };
    });
    if (best === null) {
      const e = s.enrichment || {};
      const n = parseNum(s.price || (e && e.price_hint));
      if (n !== null) best = { n: n, unit: null };
    }
    return best;
  }

  function raw(s, key) {
    const e = s.enrichment || {};
    if (key === "readiness") return e.readiness_score || 0;
    if (key === "price") { const b = bestPrice(s); return b ? b.n : null; }
    if (key === "delivery") return s.delivery ? 1 : 0;
    if (key === "certs") return s.certificates ? 1 : 0;
    if (key === "minorder") return parseNum(s.min_order);
    return null;
  }

  function display(s, key) {
    const e = s.enrichment || {};
    if (key === "readiness") return String(e.readiness_score || 0);
    if (key === "price") {
      const b = bestPrice(s);
      if (b) return "от " + b.n.toLocaleString("ru-RU") + (b.unit ? " " + b.unit : " ₽");
      return (s.price_list && s.price_list.length) ? "по запросу" : "—";
    }
    if (key === "delivery") return s.delivery ? "есть" : "—";
    if (key === "certs") return s.certificates ? "есть" : "—";
    if (key === "minorder") return s.min_order || "—";
    return "—";
  }

  function hasData(s, key) {
    if (key === "readiness" || key === "delivery" || key === "certs") return true;
    return raw(s, key) !== null;
  }

  function statsFor(key) {
    const vals = suppliers.map((s) => raw(s, key)).filter((v) => v !== null);
    if (!vals.length) return { min: 0, max: 0 };
    return { min: Math.min.apply(null, vals), max: Math.max.apply(null, vals) };
  }

  function normalize(crit, value, stats) {
    if (crit.kind === "score") return (value || 0) / 100;
    if (crit.kind === "bool") return value ? 1 : 0;
    if (value === null) return 0.5;
    if (stats.max === stats.min) return 1;
    if (crit.kind === "low") return (stats.max - value) / (stats.max - stats.min);
    return (value - stats.min) / (stats.max - stats.min);
  }

  function computeStatic() {
    const statsByKey = {};
    CRITERIA.forEach((c) => { statsByKey[c.key] = statsFor(c.key); });
    normMatrix = suppliers.map((s) => {
      const row = {};
      CRITERIA.forEach((c) => { row[c.key] = normalize(c, raw(s, c.key), statsByKey[c.key]); });
      return row;
    });
    rowWinners = {};
    CRITERIA.forEach((c) => {
      let best = -1;
      suppliers.forEach((s, i) => {
        if (hasData(s, c.key) && normMatrix[i][c.key] > best) best = normMatrix[i][c.key];
      });
      rowWinners[c.key] = suppliers.map((s, i) =>
        best > 0 && hasData(s, c.key) && Math.abs(normMatrix[i][c.key] - best) < 1e-9
      );
    });
  }

  function overallScores() {
    const total = CRITERIA.reduce((a, c) => a + (weights[c.key] || 0), 0) || 1;
    return suppliers.map((s, i) => {
      let acc = 0;
      CRITERIA.forEach((c) => { acc += (weights[c.key] || 0) * normMatrix[i][c.key]; });
      return acc / total;
    });
  }

  function ranking() {
    const scores = overallScores();
    const order = suppliers.map((s, i) => i).sort((a, b) => scores[b] - scores[a]);
    return { scores, order };
  }

  function reasonsFor(index) {
    const wins = CRITERIA
      .filter((c) => rowWinners[c.key][index] && (weights[c.key] || 0) > 0)
      .sort((a, b) => (weights[b.key] || 0) - (weights[a.key] || 0));
    if (!wins.length) return ["сбалансированный профиль по вашим приоритетам"];
    return wins.slice(0, 2).map((c) => c.good);
  }

  function updateDynamic() {
    const { scores, order } = ranking();
    const rankByIndex = {};
    order.forEach((idx, place) => { rankByIndex[idx] = place; });

    totalCells.forEach((cell, i) => {
      const pct = Math.round(scores[i] * 100);
      cell.classList.toggle("win", rankByIndex[i] === 0);
      cell.innerHTML = "";
      const bar = el("div", "cmp-bar");
      const fill = el("span");
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      cell.appendChild(el("div", "cmp-bar-val", pct));
      cell.appendChild(bar);
      cell.appendChild(el("div", "cmp-rank", rankByIndex[i] === 0 ? "лидер" : "место " + (rankByIndex[i] + 1)));
    });

    verdictBox.innerHTML = "";
    const top = suppliers[order[0]];
    verdictBox.appendChild(el("div", "cmp-verdict-tag", "Связаться первым"));
    verdictBox.appendChild(el("div", "cmp-verdict-name", top.name));
    verdictBox.appendChild(el("div", "cmp-verdict-why", "Почему: " + reasonsFor(order[0]).join(", ") + "."));
    if (order.length > 1) {
      const second = suppliers[order[1]];
      verdictBox.appendChild(el("div", "cmp-verdict-alt", "Запасной вариант: " + second.name + "."));
    }
  }

  function buildPriorities() {
    const box = el("div", "cmp-priorities");
    box.appendChild(el("div", "cmp-section-title", "Что для вас важнее"));
    const grid = el("div", "cmp-sliders");
    CRITERIA.forEach((c) => {
      const row = el("label", "cmp-slider");
      const head = el("div", "cmp-slider-head");
      head.appendChild(el("span", null, c.label));
      const val = el("span", "cmp-slider-val", WEIGHT_LABELS[weights[c.key]]);
      head.appendChild(val);
      row.appendChild(head);
      const input = document.createElement("input");
      input.type = "range";
      input.min = "0";
      input.max = "3";
      input.step = "1";
      input.value = String(weights[c.key]);
      input.addEventListener("input", () => {
        weights[c.key] = Number(input.value);
        val.textContent = WEIGHT_LABELS[weights[c.key]];
        updateDynamic();
      });
      row.appendChild(input);
      grid.appendChild(row);
    });
    box.appendChild(grid);
    return box;
  }

  function buildMatrix() {
    totalCells = [];
    const table = el("table", "cmp-table");

    const thead = el("thead");
    const hr = el("tr");
    hr.appendChild(el("th", "cmp-corner", "Критерий"));
    suppliers.forEach((s, i) => {
      const th = el("th");
      const sw = el("span", "cmp-swatch");
      sw.style.background = PALETTE[i % PALETTE.length];
      th.appendChild(sw);
      th.appendChild(document.createTextNode(s.name));
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = el("tbody");
    CRITERIA.forEach((c) => {
      const tr = el("tr");
      tr.appendChild(el("th", "cmp-rowlabel", c.label));
      suppliers.forEach((s, i) => {
        const td = el("td");
        if (rowWinners[c.key][i]) td.classList.add("win");
        td.textContent = display(s, c.key);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    totalRow = el("tr", "cmp-total");
    totalRow.appendChild(el("th", "cmp-rowlabel", "Итог"));
    suppliers.forEach(() => {
      const td = el("td", "cmp-total-cell");
      totalCells.push(td);
      totalRow.appendChild(td);
    });
    tbody.appendChild(totalRow);

    table.appendChild(tbody);
    return table;
  }

  function radarPoint(cx, cy, r, value, i) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / CRITERIA.length;
    return [cx + value * r * Math.cos(angle), cy + value * r * Math.sin(angle)];
  }

  function buildRadar() {
    const wrap = el("div", "cmp-radar");
    wrap.appendChild(el("div", "cmp-section-title", "Профили поставщиков"));
    const cx = 150;
    const cy = 140;
    const r = 95;
    const root = svg("svg", { viewBox: "0 0 300 260", class: "cmp-radar-svg" });

    [0.25, 0.5, 0.75, 1].forEach((level) => {
      const pts = CRITERIA.map((c, i) => radarPoint(cx, cy, r, level, i).join(",")).join(" ");
      root.appendChild(svg("polygon", { points: pts, fill: "none", stroke: "#dfe8da", "stroke-width": "1" }));
    });

    CRITERIA.forEach((c, i) => {
      const end = radarPoint(cx, cy, r, 1, i);
      root.appendChild(svg("line", { x1: cx, y1: cy, x2: end[0], y2: end[1], stroke: "#dfe8da", "stroke-width": "1" }));
      const lab = radarPoint(cx, cy, r + 20, 1, i);
      const t = svg("text", { x: lab[0], y: lab[1], "text-anchor": "middle", "dominant-baseline": "middle", class: "cmp-radar-label" });
      t.textContent = c.label;
      root.appendChild(t);
    });

    suppliers.forEach((s, idx) => {
      const color = PALETTE[idx % PALETTE.length];
      const pts = CRITERIA.map((c, i) => radarPoint(cx, cy, r, normMatrix[idx][c.key], i).join(",")).join(" ");
      root.appendChild(svg("polygon", { points: pts, fill: color, "fill-opacity": "0.16", stroke: color, "stroke-width": "2" }));
    });

    wrap.appendChild(root);

    const legend = el("div", "cmp-legend");
    suppliers.forEach((s, idx) => {
      const item = el("span", "cmp-legend-item");
      const dot = el("span", "cmp-legend-dot");
      dot.style.background = PALETTE[idx % PALETTE.length];
      item.appendChild(dot);
      item.appendChild(document.createTextNode(s.name));
      legend.appendChild(item);
    });
    wrap.appendChild(legend);
    return wrap;
  }

  function emailTemplate(s) {
    const cat = s.category || "продукты питания";
    const city = s.city || "Екатеринбург и Свердловская область";
    return [
      "Тема: Запрос по поставкам — " + cat,
      "",
      "Здравствуйте!",
      "",
      "Мы подбираем поставщика по направлению «" + cat + "» (" + city + ") и заинтересованы в сотрудничестве с компанией «" + s.name + "».",
      "",
      "Просим прислать: актуальный прайс, условия и сроки доставки, минимальный заказ, а также сведения о сертификатах на продукцию.",
      "",
      "Готовы обсудить детали удобным для вас способом. Заранее благодарю за ответ.",
      "",
      "С уважением,",
      "отдел закупок",
    ].join("\n");
  }

  function callTemplate(s) {
    const cat = s.category || "продукты питания";
    return [
      "Скрипт звонка — " + s.name,
      "",
      "1. Здравствуйте! Звоню по вопросу оптовых поставок (" + cat + ").",
      "2. Подскажите, с кем можно обсудить условия сотрудничества?",
      "3. Уточнить актуальные цены и минимальный заказ.",
      "4. Уточнить сроки и условия доставки по региону.",
      "5. Запросить сертификаты и документы на продукцию.",
      "6. Договориться о следующем шаге: прайс или КП на почту.",
    ].join("\n");
  }

  function buildOutreach() {
    if (!outreachId || !suppliers.some((s) => s.id === outreachId)) {
      outreachId = suppliers[ranking().order[0]].id;
    }
    const box = el("div", "cmp-outreach");
    box.appendChild(el("div", "cmp-section-title", "Готовое обращение"));

    const controls = el("div", "cmp-outreach-controls");
    const select = document.createElement("select");
    suppliers.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.name;
      if (s.id === outreachId) opt.selected = true;
      select.appendChild(opt);
    });
    controls.appendChild(select);

    const tabs = el("div", "cmp-tabs");
    const tabEmail = el("button", "cmp-tab", "Письмо");
    const tabCall = el("button", "cmp-tab", "Скрипт звонка");
    tabs.appendChild(tabEmail);
    tabs.appendChild(tabCall);
    controls.appendChild(tabs);
    box.appendChild(controls);

    const area = document.createElement("textarea");
    area.className = "cmp-textarea";
    area.readOnly = true;
    box.appendChild(area);

    const actions = el("div", "cmp-outreach-actions");
    const copy = el("button", "primary", "Скопировать");
    const note = el("span", "cmp-copy-note", "");
    actions.appendChild(copy);
    actions.appendChild(note);
    box.appendChild(actions);

    function fill() {
      const s = suppliers.find((x) => x.id === outreachId);
      area.value = outreachMode === "email" ? emailTemplate(s) : callTemplate(s);
      tabEmail.classList.toggle("active", outreachMode === "email");
      tabCall.classList.toggle("active", outreachMode === "call");
      note.textContent = "";
    }

    select.addEventListener("change", () => { outreachId = select.value; fill(); });
    tabEmail.addEventListener("click", () => { outreachMode = "email"; fill(); });
    tabCall.addEventListener("click", () => { outreachMode = "call"; fill(); });
    copy.addEventListener("click", () => {
      const done = () => { note.textContent = "Скопировано"; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(area.value).then(done, () => { area.select(); done(); });
      } else {
        area.select();
        done();
      }
    });

    fill();
    return box;
  }

  function render() {
    computeStatic();
    dom.body.innerHTML = "";

    verdictBox = el("div", "cmp-verdict");
    dom.body.appendChild(verdictBox);

    dom.body.appendChild(buildPriorities());

    const split = el("div", "cmp-split");
    split.appendChild(buildMatrix());
    split.appendChild(buildRadar());
    dom.body.appendChild(split);

    dom.body.appendChild(buildOutreach());

    updateDynamic();
  }

  function ensureDom() {
    if (dom.modal) return;
    dom.modal = document.getElementById("compare-modal");
    dom.body = document.getElementById("cmp-body");
    dom.close = document.getElementById("cmp-close");
    dom.close.addEventListener("click", close);
    dom.modal.addEventListener("click", (e) => { if (e.target === dom.modal) close(); });
  }

  function open(items) {
    ensureDom();
    suppliers = items.slice(0, 4);
    CRITERIA.forEach((c) => { if (weights[c.key] === undefined) weights[c.key] = 1; });
    outreachId = null;
    render();
    dom.modal.classList.remove("hidden");
  }

  function close() {
    if (dom.modal) dom.modal.classList.add("hidden");
  }

  return { open, close };
})();
