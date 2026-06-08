const API = (() => {
  const base = "/api";

  async function request(path) {
    const response = await fetch(base + path);
    if (!response.ok) {
      throw new Error("Ошибка запроса: " + response.status);
    }
    return response.json();
  }

  function buildQuery(params) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) search.append(key, value);
    });
    const qs = search.toString();
    return qs ? "?" + qs : "";
  }

  return {
    facets() {
      return request("/facets");
    },
    suppliers(params) {
      return request("/suppliers" + buildQuery(params));
    },
    async compare(ids) {
      const response = await fetch(base + "/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error("Ошибка сравнения");
      return response.json();
    },
  };
})();
