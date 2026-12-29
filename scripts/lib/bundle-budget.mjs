const KB = 1024;

export function loadedWith(entry, chunks) {
  const loaded = new Set();
  const visit = (name) => {
    if (loaded.has(name) || !chunks.has(name)) return;
    loaded.add(name);
    chunks.get(name).imports.forEach(visit);
  };
  visit(entry);
  return loaded;
}

export function bundleSizes(bundle, modules) {
  const chunks = new Map(Object.values(bundle).filter((item) => item.type === "chunk").map((chunk) => [chunk.fileName, chunk]));
  const entry = [...chunks.values()].find((chunk) => chunk.isEntry);
  const started = entry ? loadedWith(entry.fileName, chunks) : new Set();
  const kilobytes = (names) => Math.round([...names].reduce((total, name) => total + Buffer.byteLength(chunks.get(name).code), 0) / KB);
  const sizes = { start: kilobytes(started) };
  for (const [label, source] of Object.entries(modules)) {
    const owner = [...chunks.values()].find((chunk) => chunk.moduleIds.some((id) => id.replaceAll("\\", "/").endsWith(source)));
    if (!owner) throw new Error(`Bundle-Budget: ${source} liegt in keinem Chunk.`);
    sizes[label] = kilobytes([...loadedWith(owner.fileName, chunks)].filter((name) => !started.has(name)));
  }
  return sizes;
}

export function budgetProblems(sizes, limits) {
  return Object.entries(limits).filter(([label, limit]) => sizes[label] > limit).map(([label, limit]) => `${label}: ${sizes[label]} KB, erlaubt sind ${limit} KB`);
}

export function bundleBudget({ limits, modules }) {
  let minified = true;
  return {
    name: "l8editor-bundle-budget",
    apply: "build",
    configResolved(config) { minified = config.build.minify !== false; },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        if (!minified) return;
        const sizes = bundleSizes(bundle, modules);
        this.info(`Bundle: ${Object.entries(sizes).map(([label, size]) => `${label} ${size} KB`).join(", ")}`);
        const problems = budgetProblems(sizes, limits);
        if (problems.length > 0) this.error(`Bundle-Budget überschritten. ${problems.join("; ")}`);
      },
    },
  };
}
