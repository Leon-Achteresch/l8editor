import type { ReactElement } from "react";

export function equalIcon(left: ReactElement, right: ReactElement) {
  if (left === right) return true;
  if (left.type !== right.type || left.key !== right.key) return false;
  const previous = left.props;
  const next = right.props;
  if (typeof previous !== "object" || previous === null || typeof next !== "object" || next === null) return Object.is(previous, next);
  const keys = Object.keys(previous);
  return keys.length === Object.keys(next).length && keys.every((key) => Object.hasOwn(next, key) && Object.is(Reflect.get(previous, key), Reflect.get(next, key)));
}
