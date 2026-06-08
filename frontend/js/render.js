const Render = (() => {
  const SVG_NS = "http:" + "/" + "/" + "www.w3.org/2000/svg";
  const CATEGORY_COLORS = {
    "Ингредиенты и сырьё": "#c9a227",
    "Мясо и птица": "#c0504d",
    "Молочная продукция": "#4a90d9",
    "Овощи, фрукты, бакалея": "#5aa736",
    "Напитки": "#2aa9b8",
    "Упаковка": "#9b7b4a",
    "HoReCa и дистрибуция": "#7e57c2",
  };

  const CATEGORY_ICONS = {
    "Ингредиенты и сырьё": '<path d="M10 2v7.31"/><path d="M14 9.3V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.5 16h13"/>',
    "Мясо и птица": '<path d="M15.5 15.4c-2.1.65-4.3.32-5.7-1.1-2.29-2.27-1.76-6.5 1.17-9.42 2.93-2.93 7.15-3.46 9.43-1.18 1.41 1.41 1.74 3.57 1.1 5.71-1.4-.51-3.26-.02-4.64 1.36-1.38 1.38-1.87 3.23-1.36 4.63z"/><path d="m11.25 15.6-2.16 2.16a2.5 2.5 0 1 1-4.56 1.73 2.49 2.49 0 0 1-1.41-4.24 2.5 2.5 0 0 1 3.14-.32l2.16-2.16"/>',
    "Молочная продукция": '<path d="M8 2h8"/><path d="M9 2v2.79a4 4 0 0 1-.67 2.22l-.66.98A4 4 0 0 0 7 10.21V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.79a4 4 0 0 0-.67-2.22l-.66-.98A4 4 0 0 1 15 4.79V2"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/>',
    "Овощи, фрукты, бакалея": '<path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06z"/><path d="M10 2c1 .5 2 2 2 5"/>',
    "Напитки": '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"/><path d="M5 8h14"/><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0"/><path d="m12 8-1-6"/>',
    "Упаковка": '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    "HoReCa и дистрибуция": '<path d="M5 18H3c-.6 0-1-.4-1-1V7c0-.6.4-1 1-1h10c.6 0 1 .4 1 1v11"/><path d="M14 9h4l4 4v4c0 .6-.4 1-1 1h-2"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  };

  function color(category) {
    return CATEGORY_COLORS[category] || "#419e37";
  }

  function tint(hex, alpha) {
    const v = hex.replace("#", "");
    const r = parseInt(v.substring(0, 2), 16);
    const g = parseInt(v.substring(2, 4), 16);
    const b = parseInt(v.substring(4, 6), 16);
    return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
  }

  function categoryIcon(category, size) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    if (size) { svg.setAttribute("width", size); svg.setAttribute("height", size); }
    svg.innerHTML = CATEGORY_ICONS[category] || '<circle cx="12" cy="12" r="9"/>';
    return svg;
  }

  function scoreClass(value) {
    if (value >= 75) return "good";
    if (value >= 50) return "mid";
    return "low";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function priceNumber(value) {
    if (!value) return null;
    const m = String(value).replace(/\s/g, "").replace(",", ".").match(/\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }

  function priceSummary(supplier) {
    const list = supplier.price_list || [];
    let best = null;
    list.forEach((p) => {
      const n = priceNumber(p.price);
      if (n !== null && (best === null || n < best.n)) best = { n: n, unit: p.unit };
    });
    if (best) return "от " + best.n.toLocaleString("ru-RU") + (best.unit ? " " + best.unit : " ₽");
    if (list.length) return "по запросу";
    const fallback = supplier.price || (supplier.enrichment && supplier.enrichment.price_hint);
    return fallback || null;
  }

  function priceListBlock(supplier) {
    const list = supplier.price_list || [];
    if (!list.length) {
      const fallback = supplier.price || (supplier.enrichment && supplier.enrichment.price_hint);
      return detailRow("Цена", fallback);
    }
    const row = el("div", "detail-row");
    row.appendChild(el("span", null, "Цены"));
    const wrap = el("div", "pricelist");
    list.forEach((p) => {
      const line = el("div", "pricelist-row");
      line.appendChild(el("span", "pricelist-item", p.item));
      const value = priceNumber(p.price) !== null
        ? p.price + (p.unit ? " " + p.unit : " ₽")
        : (p.price || "по запросу");
      line.appendChild(el("span", "pricelist-price", value));
      wrap.appendChild(line);
    });
    row.appendChild(wrap);
    return row;
  }

  function scoreWidget(score, breakdown) {
    const wrap = el("div", "score-wrap");
    const ring = el("div", "score-ring " + scoreClass(score));
    ring.style.setProperty("--score", score);
    const badge = el("div", "score", String(score));
    ring.appendChild(badge);
    wrap.appendChild(ring);

    const tip = el("div", "score-tip");
    tip.appendChild(el("div", "score-tip-head", "Готовность к контакту — " + score + " / 100"));
    breakdown.forEach((item) => {
      const row = el("div", "score-tip-row" + (item.earned ? " on" : " off"));
      row.appendChild(el("span", "score-tip-mark", item.earned ? "✓" : "—"));
      row.appendChild(el("span", "score-tip-label", item.label));
      row.appendChild(el("span", "score-tip-pts", "+" + item.points));
      tip.appendChild(row);
    });
    tip.appendChild(el("div", "score-tip-foot", "Чем больше данных по поставщику, тем выше готовность."));
    wrap.appendChild(tip);
    return wrap;
  }

  function metaRow(label, value) {
    if (!value) return null;
    const row = el("div", "meta-row");
    row.appendChild(el("b", null, label));
    row.appendChild(document.createTextNode(value));
    return row;
  }

  function card(supplier, handlers) {
    const enrichment = supplier.enrichment || {};
    const score = enrichment.readiness_score || 0;
    const accent = color(supplier.category);

    const root = el("article", "card");
    const accentBar = el("div", "card-accent");
    accentBar.style.background = accent;
    root.appendChild(accentBar);

    const body = el("div", "card-body");

    const top = el("div", "card-top");
    const left = el("div", "card-head-left");
    const iconBadge = el("div", "card-icon");
    iconBadge.style.color = accent;
    iconBadge.style.background = tint(accent, 0.14);
    iconBadge.appendChild(categoryIcon(supplier.category));
    left.appendChild(iconBadge);
    const head = el("div");
    const cat = el("div", "category");
    cat.appendChild(document.createTextNode(supplier.category || ""));
    cat.style.color = accent;
    head.appendChild(cat);
    head.appendChild(el("h3", null, supplier.name));
    left.appendChild(head);
    top.appendChild(left);

    top.appendChild(scoreWidget(score, enrichment.readiness_breakdown || []));
    body.appendChild(top);

    if (enrichment.summary) {
      body.appendChild(el("p", "summary", enrichment.summary));
    } else if (supplier.products) {
      body.appendChild(el("p", "products", supplier.products));
    }

    const priceText = priceSummary(supplier);
    if (priceText) {
      const isAsk = priceText === "по запросу";
      body.appendChild(el("div", isAsk ? "price price-ask" : "price", isAsk ? "Цена по запросу" : priceText));
    }

    const meta = el("div", "meta");
    const rows = [
      metaRow("Город:", supplier.city),
      metaRow("Доставка:", supplier.delivery ? "есть" : null),
      metaRow("Контакт:", supplier.phone || supplier.email),
    ].filter(Boolean);
    rows.slice(0, 2).forEach((r) => meta.appendChild(r));
    if (meta.childNodes.length) body.appendChild(meta);

    const tags = enrichment.tags || [];
    if (tags.length) {
      const tagWrap = el("div", "tags");
      tags.slice(0, 4).forEach((t) => tagWrap.appendChild(el("span", "tag", t)));
      body.appendChild(tagWrap);
    }

    const actions = el("div", "card-actions");
    const details = el("button", "primary", "Подробнее");
    details.addEventListener("click", () => handlers.open(supplier));
    actions.appendChild(details);

    const compareBtn = el("button", "ghost", Store.has(supplier.id) ? "✓ В сравнении" : "Сравнить");
    if (Store.has(supplier.id)) compareBtn.classList.add("active");
    compareBtn.addEventListener("click", () => handlers.compare(supplier.id));
    actions.appendChild(compareBtn);
    body.appendChild(actions);

    root.appendChild(body);
    return root;
  }

  function list(container, suppliers, handlers) {
    container.innerHTML = "";
    suppliers.forEach((s, i) => {
      const node = card(s, handlers);
      node.style.setProperty("--i", Math.min(i, 12));
      container.appendChild(node);
    });
  }

  function skeletons(container, count) {
    container.innerHTML = "";
    for (let i = 0; i < count; i += 1) {
      container.appendChild(el("div", "skeleton"));
    }
  }

  function detailRow(label, value, isLink) {
    if (!value) return null;
    const row = el("div", "detail-row");
    row.appendChild(el("span", null, label));
    if (isLink) {
      const link = el("a", null, value);
      link.href = value;
      link.target = "_blank";
      link.rel = "noopener";
      row.appendChild(link);
    } else {
      row.appendChild(document.createTextNode(value));
    }
    return row;
  }

  function actionLink(label, href, secondary) {
    const link = el("a", secondary ? "secondary" : null, label);
    link.href = href;
    if (href.startsWith("http")) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    return link;
  }

  function detail(supplier) {
    const enrichment = supplier.enrichment || {};
    const frag = document.createDocumentFragment();

    const cat = el("div", "category");
    const dot = el("span", "dot");
    dot.style.background = color(supplier.category);
    cat.appendChild(dot);
    cat.appendChild(document.createTextNode(supplier.category || ""));
    frag.appendChild(cat);
    frag.appendChild(el("h2", null, supplier.name));

    if (enrichment.recommendation) {
      frag.appendChild(el("p", "summary", enrichment.recommendation));
    }

    const actions = el("div", "modal-actions");
    if (supplier.phone) actions.appendChild(actionLink("Позвонить", "tel:" + supplier.phone.replace(/[^+\d]/g, "")));
    if (supplier.email) actions.appendChild(actionLink("Написать", "mailto:" + supplier.email, true));
    if (supplier.website) actions.appendChild(actionLink("Сайт", supplier.website, true));
    if (actions.childNodes.length) frag.appendChild(actions);

    const rows = [
      detailRow("Товары", supplier.products),
      detailRow("Город", supplier.city),
      detailRow("Регион работы", supplier.region),
      detailRow("Телефон", supplier.phone),
      detailRow("Email", supplier.email),
      detailRow("Адрес", supplier.address),
      priceListBlock(supplier),
      detailRow("Минимальный заказ", supplier.min_order),
      detailRow("Доставка", supplier.delivery),
      detailRow("Документы и сертификаты", supplier.certificates),
      detailRow("Заметки", supplier.notes),
      detailRow("Источник", supplier.source, true),
    ];
    rows.forEach((r) => r && frag.appendChild(r));
    return frag;
  }

  function compare(container, suppliers, handlers) {
    container.innerHTML = "";
    if (!suppliers.length) {
      container.appendChild(el("p", "compare-metric", "Добавьте поставщиков кнопкой «Сравнить»."));
      return;
    }
    suppliers.forEach((s) => {
      const row = el("div", "compare-row");
      const top = el("div", "compare-pick");
      top.appendChild(el("strong", null, s.name));
      const remove = el("button", "compare-x", "×");
      remove.title = "Убрать из сравнения";
      remove.addEventListener("click", () => Store.toggle(s.id));
      top.appendChild(remove);
      row.appendChild(top);
      row.appendChild(el("div", "compare-metric", s.category || ""));
      container.appendChild(row);
    });
    const open = el("button", "primary compare-open");
    if (suppliers.length < 2) {
      open.textContent = "Добавьте ещё поставщика";
      open.disabled = true;
    } else {
      open.textContent = "Матрица решения · " + suppliers.length;
      open.addEventListener("click", () => handlers.openCompare(suppliers));
    }
    container.appendChild(open);
  }

  return { list, skeletons, detail, compare, categoryIcon };
})();
