import type { LitElement } from 'lit';
import { property } from 'lit/decorators.js';

// TypeScript requires `any[]` for a mixin's base constructor
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Constructor<T> = new (...args: any[]) => T;

export declare class ValueElement {
    value: string;
    protected upgradeProperties(...names: string[]): void;
}

/**
 * The base of every value component: a `value` that reads and writes like a
 * form field's, including for a value set before the element was defined.
 *
 * Such a value is an own property shadowing the accessor. Lit would re-apply
 * its own reactive properties only at the first update, so `value` here is a
 * plain accessor over a private reactive property and the constructor moves it
 * across at once. A subclass with another such accessor (`type`) calls
 * `upgradeProperties()` with its name in its constructor.
 */
export function ValueElementMixin<T extends Constructor<LitElement>>(Base: T) {
    class ValueElementClass extends Base {
        @property({ attribute: 'value' }) _value = '';

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        constructor(...args: any[]) {
            super(...args);
            this.upgradeProperties('value');
        }

        get value(): string {
            return this._value;
        }

        set value(value: string) {
            this._value = value;
        }

        upgradeProperties(...names: string[]): void {
            const self = this as unknown as Record<string, unknown>;
            for (const name of names) {
                if (!Object.prototype.hasOwnProperty.call(this, name)) continue;
                const value = self[name];
                delete self[name];
                self[name] = value;
            }
        }
    }
    return ValueElementClass as unknown as T & Constructor<ValueElement>;
}
