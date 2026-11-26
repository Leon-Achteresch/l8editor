const visibilityListeners = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

export function observeThumbnail(element: Element, onVisibility: (visible: boolean) => void) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) visibilityListeners.get(entry.target)?.(entry.isIntersecting);
  });
  visibilityListeners.set(element, onVisibility);
  observer.observe(element);
  return () => {
    visibilityListeners.delete(element);
    observer?.unobserve(element);
    if (!visibilityListeners.size) {
      observer?.disconnect();
      observer = undefined;
    }
  };
}
