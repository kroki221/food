const Store = (() => {
  const compareSet = new Set();
  const listeners = [];

  function notify() {
    listeners.forEach((fn) => fn(Array.from(compareSet)));
  }

  return {
    subscribe(fn) {
      listeners.push(fn);
    },
    toggle(id) {
      if (compareSet.has(id)) {
        compareSet.delete(id);
      } else if (compareSet.size < 4) {
        compareSet.add(id);
      }
      notify();
    },
    clear() {
      compareSet.clear();
      notify();
    },
    has(id) {
      return compareSet.has(id);
    },
    ids() {
      return Array.from(compareSet);
    },
  };
})();
