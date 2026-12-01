// Tiny event bus: heart button -> flying layer -> tab bar
export interface Point {
  x: number;
  y: number;
}

let target: Point | null = null;
let layerMounted = false;
const flyListeners = new Set<(from: Point) => void>();
const landListeners = new Set<() => void>();

export const watchlistFly = {
  setTarget(p: Point) {
    target = p;
  },
  getTarget() {
    return target;
  },
  setLayerMounted(v: boolean) {
    layerMounted = v;
  },
  isLayerMounted() {
    return layerMounted;
  },
  fly(from: Point) {
    flyListeners.forEach(l => l(from));
  },
  onFly(l: (from: Point) => void) {
    flyListeners.add(l);
    return () => {
      flyListeners.delete(l);
    };
  },
  land() {
    landListeners.forEach(l => l());
  },
  onLand(l: () => void) {
    landListeners.add(l);
    return () => {
      landListeners.delete(l);
    };
  },
};
