import type { OrderInput } from './engine';

export interface SampleOrder extends OrderInput {
  readonly product: 'headphones' | 'hub' | 'speaker';
}

type SampleRow = readonly [
  number: string,
  name: string,
  city: string,
  qty: number,
  stock: number,
  price: number,
  product: SampleOrder['product'],
  failure?: boolean,
];

const sampleRows: readonly SampleRow[] = [
  ['10482', 'Olivia Bennett', 'Austin, TX', 3, 12, 125, 'headphones'],
  ['10481', 'James Wilson', 'Denver, CO', 6, 2, 68, 'hub'],
  ['10480', 'Ava Thompson', 'Portland, OR', 2, 9, 95, 'speaker', true],
  ['10479', 'Ethan Brooks', 'Seattle, WA', 1, 14, 125, 'headphones'],
  ['10478', 'Amelia Carter', 'Chicago, IL', 4, 4, 68, 'hub'],
  ['10477', 'Noah Miller', 'Brooklyn, NY', 5, 2, 95, 'speaker'],
  ['10476', 'Ella Reed', 'Boston, MA', 2, 11, 125, 'headphones'],
  ['10475', 'Luca Parker', 'Austin, TX', 1, 8, 68, 'hub', true],
  ['10474', 'Harper Collins', 'Nashville, TN', 4, 18, 95, 'speaker'],
  ['10473', 'Zoe Patel', 'Miami, FL', 3, 1, 125, 'headphones'],
  ['10472', 'Mason Chen', 'San Diego, CA', 1, 5, 95, 'speaker'],
  ['10471', 'Grace Rivera', 'Dallas, TX', 2, 7, 125, 'headphones'],
];

export const samples: readonly SampleOrder[] = sampleRows.map(
  ([number, name, city, qty, stock, price, product, failure = false]) => ({
    id: `ORD-${number}`,
    name,
    city,
    qty,
    stock,
    price,
    product,
    notify: true,
    failure,
  }),
);

const skus: Record<SampleOrder['product'], string> = {
  headphones: 'AU-750',
  hub: 'IO-406',
  speaker: 'AU-220',
};

export function sampleFor(id: string): SampleOrder {
  const sample = samples.find((order) => order.id === id);
  if (!sample) throw new RangeError(`Unknown sample order: ${id}`);
  return sample;
}

export function sku(order: OrderInput): string {
  return skus[sampleFor(order.id).product];
}
