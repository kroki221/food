(() => {
  const dom = {
    search: document.getElementById("search"),
    chips: document.getElementById("category-chips"),
    city: document.getElementById("city"),
    sort: document.getElementById("sort"),
    results: document.getElementById("results"),
    status: document.getElementById("status"),
    empty: document.getElementById("empty"),
    reset: document.getElementById("reset"),
    layout: document.querySelector(".layout"),
    topStat: document.getElementById("topbar-stat"),
    comparePanel: document.getElementById("compare-panel"),
    compareBody: document.getElementById("compare-body"),
    compareClear: document.getElementById("compare-clear"),
    modal: document.getElementById("modal"),
    modalBody: document.getElementById("modal-body"),
    modalClose: document.getElementById("modal-close"),
    themeToggle: document.getElementById("theme-toggle"),
    export: document.getElementById("export"),
  };

  function exportXlsx() {
    const params = new URLSearchParams();
    const q = dom.search.value.trim();
    if (q) params.set("q", q);
    if (state.category) params.set("category", state.category);
    if (dom.city.value) params.set("location", dom.city.value);
    params.set("sort", dom.sort.value);
    window.location.href = "/api/export.xlsx?" + params.toString();
  }

  const ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>';
  const ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/></svg>';

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function renderThemeIcon() {
    dom.themeToggle.innerHTML = currentTheme() === "dark" ? ICON_SUN : ICON_MOON;
  }

  function toggleTheme() {
    const next = currentTheme() === "dark" ? "light" : "dark";
    if (next === "dark") document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem("theme", next); } catch (e) {}
    renderThemeIcon();
  }

  const state = { category: "" };
  let debounce;

  const handlers = {
    open(supplier) {
      dom.modalBody.innerHTML = "";
      dom.modalBody.appendChild(Render.detail(supplier));
      dom.modal.classList.remove("hidden");
    },
    compare(id) {
      Store.toggle(id);
    },
    openCompare(items) {
      Compare.open(items);
    },
  };

  function buildChips(categories) {
    dom.chips.innerHTML = "";
    const make = (label, value) => {
      const chip = document.createElement("button");
      chip.className = "chip" + (state.category === value ? " active" : "");
      if (value) {
        const ic = Render.categoryIcon(value, 15);
        ic.classList.add("chip-ic");
        chip.appendChild(ic);
      }
      chip.appendChild(document.createTextNode(label));
      chip.addEventListener("click", () => {
        state.category = value;
        buildChips(categories);
        loadSuppliers();
      });
      return chip;
    };
    dom.chips.appendChild(make("Все категории", ""));
    categories.forEach((c) => dom.chips.appendChild(make(c, c)));
  }

  function fillCities(cities) {
    cities.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      dom.city.appendChild(option);
    });
  }

  async function loadFacets() {
    const facets = await API.facets();
    buildChips(facets.categories);
    fillCities(facets.cities);
    const all = await API.suppliers({});
    dom.topStat.textContent = all.total + " поставщиков в базе";
  }

  async function loadSuppliers() {
    Render.skeletons(dom.results, 6);
    dom.empty.classList.add("hidden");
    try {
      const data = await API.suppliers({
        q: dom.search.value.trim(),
        category: state.category,
        location: dom.city.value,
        sort: dom.sort.value,
      });
      if (data.total === 0) {
        dom.results.innerHTML = "";
        dom.empty.classList.remove("hidden");
        dom.status.textContent = "";
        return;
      }
      Render.list(dom.results, data.items, handlers);
      dom.status.textContent = "Найдено: " + data.total;
    } catch (err) {
      dom.results.innerHTML = "";
      dom.status.textContent = err.message;
    }
  }

  async function refreshCompare(ids) {
    loadSuppliers();
    if (!ids.length) {
      dom.comparePanel.classList.add("hidden");
      dom.layout.classList.remove("with-compare");
      return;
    }
    dom.comparePanel.classList.remove("hidden");
    dom.layout.classList.add("with-compare");
    const data = await API.compare(ids);
    Render.compare(dom.compareBody, data.items, handlers);
  }

  function onSearchInput() {
    clearTimeout(debounce);
    debounce = setTimeout(loadSuppliers, 220);
  }

  function resetFilters() {
    dom.search.value = "";
    dom.city.value = "";
    dom.sort.value = "readiness";
    state.category = "";
    loadFacets().then(loadSuppliers);
  }

  dom.search.addEventListener("input", onSearchInput);
  dom.city.addEventListener("change", loadSuppliers);
  dom.sort.addEventListener("change", loadSuppliers);
  dom.reset.addEventListener("click", resetFilters);
  dom.compareClear.addEventListener("click", () => Store.clear());
  dom.modalClose.addEventListener("click", () => dom.modal.classList.add("hidden"));
  dom.modal.addEventListener("click", (event) => {
    if (event.target === dom.modal) dom.modal.classList.add("hidden");
  });

  dom.themeToggle.addEventListener("click", toggleTheme);
  dom.export.addEventListener("click", exportXlsx);

  Store.subscribe(refreshCompare);

  renderThemeIcon();
  loadFacets().then(loadSuppliers);
})();
