export interface Poolable {
  active: boolean;
}

/**
 * Fixed-capacity zero-allocation object pool using swap-remove deactivation
 * so heavy bullet-hell combat causes zero garbage collection spikes.
 */
export class ObjectPool<T extends Poolable> {
  private readonly items: T[] = [];
  private readonly activeList: T[] = [];
  private readonly freeStack: T[] = [];

  constructor(capacity: number, factory: (index: number) => T) {
    for (let i = 0; i < capacity; i++) {
      const item = factory(i);
      item.active = false;
      this.items.push(item);
      this.freeStack.push(item);
    }
  }

  acquire(): T | null {
    const item = this.freeStack.pop();
    if (!item) return null;
    item.active = true;
    this.activeList.push(item);
    return item;
  }

  releaseAt(activeIndex: number): void {
    const lastIdx = this.activeList.length - 1;
    if (activeIndex < 0 || activeIndex > lastIdx) return;

    const item = this.activeList[activeIndex];
    item.active = false;

    if (activeIndex !== lastIdx) {
      this.activeList[activeIndex] = this.activeList[lastIdx];
    }
    this.activeList.pop();
    this.freeStack.push(item);
  }

  get active(): readonly T[] {
    return this.activeList;
  }

  get activeCount(): number {
    return this.activeList.length;
  }

  get allItems(): readonly T[] {
    return this.items;
  }

  clear(): void {
    while (this.activeList.length > 0) {
      const item = this.activeList.pop()!;
      item.active = false;
      this.freeStack.push(item);
    }
  }
}

