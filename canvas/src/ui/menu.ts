import { h, icon, type IconName } from "../icons.ts";

export type MenuItem = { label: string; icon?: IconName; kbd?: string; run: () => void; danger?: boolean; disabled?: boolean } | "-";

let open: HTMLElement | null = null;

export function closeMenu() {
  open?.remove();
  open = null;
}

/** A context menu at a point on the screen. Arrow keys move through it and Escape closes it. */
export function openMenu(x: number, y: number, items: MenuItem[], label = "Actions") {
  closeMenu();
  const menu = h("div.menu", { role: "menu", "aria-label": label });
  const buttons: HTMLButtonElement[] = [];
  for (const it of items) {
    if (it === "-") {
      menu.append(h("div.sep", { role: "separator" }));
      continue;
    }
    const b = h(`button.mi${it.danger ? ".danger" : ""}`, { type: "button", role: "menuitem", disabled: it.disabled }, it.icon ? icon(it.icon, 15) : h("span.sp"), h("span.lb", {}, it.label), it.kbd ? h("kbd", {}, it.kbd) : null);
    b.addEventListener("click", () => {
      closeMenu();
      it.run();
    });
    buttons.push(b);
    menu.append(b);
  }
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
  menu.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
  open = menu;
  buttons.find((b) => !b.disabled)?.focus({ preventScroll: true });
  menu.addEventListener("keydown", (e) => {
    const live = buttons.filter((b) => !b.disabled);
    const i = live.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") live[(i + 1) % live.length]?.focus();
    else if (e.key === "ArrowUp") live[(i - 1 + live.length) % live.length]?.focus();
    else if (e.key === "Escape") closeMenu();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  const away = (ev: PointerEvent) => {
    if (!menu.contains(ev.target as Node)) {
      closeMenu();
      removeEventListener("pointerdown", away, true);
    }
  };
  setTimeout(() => addEventListener("pointerdown", away, true));
}
