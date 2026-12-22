const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** "€112.16". Every price in the catalogue is in euros. */
export const formatPrice = (price: number) => euros.format(price);

export const formatStock = (stock: number) =>
  stock > 0 ? `${stock.toLocaleString('en')} in stock` : 'Out of stock';

/** "1 fix", "3 fixes". */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
