export const OPEN_CHAT_EVENT = "l8:open-chat";

export function openChat() {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT));
}
