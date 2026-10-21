import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Coupon, Order, Product } from '../types.js';

interface ProductDatabase {
  products: Record<string, Product>;
  coupons: Record<string, Coupon>;
  orders: Record<string, Order>;
}

export class ProductStore {
  private data: ProductDatabase = { products: {}, coupons: {}, orders: {} };
  private writeQueue: Promise<void> = Promise.resolve();

  public constructor(private readonly filePath: string) {}

  public async init(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ProductDatabase>;
      this.data = {
        products: parsed.products ?? {},
        coupons: parsed.coupons ?? {},
        orders: parsed.orders ?? {},
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  // ─── Products ───

  public listProducts(guildId: string, activeOnly = false): Product[] {
    return Object.values(this.data.products)
      .filter((p) => p.guildId === guildId && (!activeOnly || p.active))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  public getProduct(productId: string): Product | undefined {
    return this.data.products[productId]
      ? structuredClone(this.data.products[productId])
      : undefined;
  }

  public async createProduct(
    guildId: string,
    data: Omit<Product, 'id' | 'guildId' | 'createdAt'>,
  ): Promise<Product> {
    const id = randomBytes(8).toString('hex');
    const product: Product = {
      ...data,
      id,
      guildId,
      createdAt: new Date().toISOString(),
    };
    this.data.products[id] = structuredClone(product);
    await this.persist();
    return structuredClone(product);
  }

  public async updateProduct(
    productId: string,
    updater: (current: Product) => Product,
  ): Promise<Product | undefined> {
    const existing = this.data.products[productId];
    if (!existing) return undefined;
    const updated = updater(structuredClone(existing));
    updated.id = productId;
    this.data.products[productId] = structuredClone(updated);
    await this.persist();
    return structuredClone(updated);
  }

  public async deleteProduct(productId: string): Promise<boolean> {
    if (!this.data.products[productId]) return false;
    delete this.data.products[productId];
    await this.persist();
    return true;
  }

  // ─── Coupons ───

  public listCoupons(guildId: string): Coupon[] {
    return Object.values(this.data.coupons)
      .filter((c) => c.guildId === guildId)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  public getCoupon(couponId: string): Coupon | undefined {
    return this.data.coupons[couponId]
      ? structuredClone(this.data.coupons[couponId])
      : undefined;
  }

  public validateCoupon(guildId: string, code: string): Coupon | null {
    const coupon = Object.values(this.data.coupons).find(
      (c) => c.guildId === guildId && c.code.toLowerCase() === code.toLowerCase() && c.active,
    );
    if (!coupon) return null;
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return null;
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return null;
    return structuredClone(coupon);
  }

  public async createCoupon(
    guildId: string,
    data: Omit<Coupon, 'id' | 'guildId' | 'usedCount'>,
  ): Promise<Coupon> {
    const id = randomBytes(8).toString('hex');
    const coupon: Coupon = { ...data, id, guildId, usedCount: 0 };
    this.data.coupons[id] = structuredClone(coupon);
    await this.persist();
    return structuredClone(coupon);
  }

  public async deleteCoupon(couponId: string): Promise<boolean> {
    if (!this.data.coupons[couponId]) return false;
    delete this.data.coupons[couponId];
    await this.persist();
    return true;
  }

  // ─── Orders ───

  public listOrders(guildId: string): Order[] {
    return Object.values(this.data.orders)
      .filter((o) => o.guildId === guildId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public getOrder(orderId: string): Order | undefined {
    return this.data.orders[orderId]
      ? structuredClone(this.data.orders[orderId])
      : undefined;
  }

  public async createOrder(
    guildId: string,
    data: Omit<Order, 'id' | 'guildId' | 'createdAt' | 'updatedAt'>,
  ): Promise<Order> {
    const id = randomBytes(8).toString('hex');
    const now = new Date().toISOString();
    const order: Order = { ...data, id, guildId, createdAt: now, updatedAt: now };

    // Increment coupon usage
    if (data.couponCode) {
      const coupon = Object.values(this.data.coupons).find(
        (c) => c.guildId === guildId && c.code.toLowerCase() === data.couponCode.toLowerCase(),
      );
      if (coupon) {
        coupon.usedCount += 1;
        this.data.coupons[coupon.id] = coupon;
      }
    }

    // Decrease stock
    const product = this.data.products[data.productId];
    if (product && product.stock > 0) {
      product.stock -= 1;
      this.data.products[product.id] = product;
    }

    this.data.orders[id] = structuredClone(order);
    await this.persist();
    return structuredClone(order);
  }

  public async updateOrderStatus(
    orderId: string,
    status: Order['status'],
    content?: string,
  ): Promise<Order | undefined> {
    const order = this.data.orders[orderId];
    if (!order) return undefined;
    order.status = status;
    order.updatedAt = new Date().toISOString();
    if (content !== undefined) order.content = content;
    this.data.orders[orderId] = structuredClone(order);
    await this.persist();
    return structuredClone(order);
  }

  private async persist(): Promise<void> {
    this.writeQueue = this.writeQueue.catch(() => undefined).then(async () => {
      const tempPath = `${this.filePath}.tmp`;
      const serialized = `${JSON.stringify(this.data, null, 2)}\n`;
      await writeFile(tempPath, serialized, 'utf8');
      await rename(tempPath, this.filePath);
    });
    await this.writeQueue;
  }
}
