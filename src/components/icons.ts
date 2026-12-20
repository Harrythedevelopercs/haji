import { CalendarCheck, HandCoins, House, ReceiptText, Settings, ShoppingBasket, Users, Wallet } from "lucide-react";

/** One icon per page, used in the menu, the page title and the dashboard. */
export const PAGE_ICONS = {
  home: House,
  maal: ShoppingBasket,
  kachra: Wallet,
  wasooli: HandCoins,
  closing: CalendarCheck,
  bill: ReceiptText,
  parties: Users,
  settings: Settings,
};
export type PageIcon = keyof typeof PAGE_ICONS;
