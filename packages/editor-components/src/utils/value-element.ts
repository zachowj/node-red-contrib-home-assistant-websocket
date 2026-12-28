import type { LitElement } from 'lit';
import { property } from 'lit/decorators.js';

// TypeScript requires `any[]` for a mixin's base constructor
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Constructor<T> = new (...args: any[]) => T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AbstractConstructor<T> = abstract new (...args: any[]) => T;

/** Whether Node-RED's validation has marked a host with this `class`. */
export const hasInputError = (className: string | null): boolean =>
    !!className?.split(' ').includes('input-error');

/**
 * Moves properties set before the element was defined, which are own properties
 * shadowing the accessors, over to the accessors. Call it in the constructor.
 */
export function upgradeProperties(element: object, ...names: string[]): void {
    const self = element as Record<string, unknown>;
    for (const name of names) {
        if (!Object.prototype.hasOwnProperty.call(element, name)) continue;
        const value = self[name];
        delete self[name];
        self[name] = value;
    }
}

export declare class ValueElement<V = string> {
    value: V;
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
export function ValueElementMixin<
    T extends AbstractConstructor<LitElement>,
    V = string,
>(Base: T) {
    // an abstract base stays abstract: the cast is only for `extends`
    class ValueElementClass extends (Base as unknown as Constructor<LitElement>) {
        @property({ attribute: 'value' }) _value = '' as V;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        constructor(...args: any[]) {
            super(...args);
            this.upgradeProperties('value');
        }

        get value(): V {
            return this._value;
        }

        set value(value: V) {
            this._value = value;
        }

        upgradeProperties(...names: string[]): void {
            upgradeProperties(this, ...names);
        }
    }
    return ValueElementClass as unknown as T &
        AbstractConstructor<ValueElement<V>>;
}
