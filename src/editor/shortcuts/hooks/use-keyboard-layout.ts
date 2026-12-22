import { useEffect, useState } from "react";
import { keyboardLayout, loadKeyboardLayout } from "../lib/keyboard-layout";

export function useKeyboardLayout() {
  const [layout, setLayout] = useState(keyboardLayout);
  useEffect(() => {
    let active = true;
    void loadKeyboardLayout().then((next) => { if (active) setLayout(next); });
    return () => { active = false; };
  }, []);
  return layout;
}
