export type Shop = {
  id: string;
  name: string;
  name_ur: string;
  tagline: string;
  tagline_ur: string;
  address: string;
  phone: string;
  theme: "red" | "blue" | "green" | "black";
  week_start: number;
};

export type Role = "owner" | "munshi";
export type Kind = "maal" | "kachra";
export type Method = "cash" | "bank" | "online";

export type Party = {
  id: string;
  name: string;
  name_ur: string;
  phone: string;
  address: string;
  opening_balance: number;
  opening_date: string;
};
export type Item = { id: string; kind: Kind; name: string };
export type Entry = {
  id: string;
  party_id: string;
  item_id: string | null;
  kind: Kind;
  entry_date: string;
  weight: number;
  rate: number;
  created_at?: string;
};
export type Payment = {
  id: string;
  party_id: string;
  payment_date: string;
  amount: number;
  method: Method;
  note: string;
  created_at?: string;
};
export type Adjustment = {
  id: string;
  party_id: string;
  adjustment_date: string;
  amount: number;
  reason: string;
  created_at?: string;
};

export type CashType = "expense" | "drawing" | "capital";
export type CashEntry = {
  id: string;
  type: CashType;
  entry_date: string;
  category: string;
  amount: number;
  method: Method;
  note: string;
  created_at?: string;
};

export type Tables = {
  parties: Party;
  items: Item;
  entries: Entry;
  payments: Payment;
  adjustments: Adjustment;
  cashbook: CashEntry;
};
export type TableName = keyof Tables;
