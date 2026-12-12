import '@vaadin/list-box';
import '@vaadin/item';

import { Select } from '@vaadin/select';
import type { CSSResultGroup } from 'lit';
import { css, LitElement } from 'lit';

import { defineElement } from '../utils/define-element.js';

export interface SelectArrowItem {
    label: string;
    value: string;
    icon?: string;
}

/**
 * VaadinSelectArrow — extends Vaadin Select with configurable arrow
 * positioning (left / right) and the ability to hide the arrow entirely.
 *
 * This is a lightweight extension of the stock `<vaadin-select>` that only
 * adds arrow-side and hide-arrow behaviour. For icon support see `NRSelect`.
 *
 * Tag: `<ha-ws-select-arrow>`
 */
export class VaadinSelectArrow extends Select {
    static get properties() {
        return {
            arrowSide: {
                type: String,
                value: 'right',
            },
            hideArrow: {
                type: Boolean,
                value: false,
            },
        };
    }

    private _arrowSide: 'left' | 'right' = 'right';
    private _hideArrow = false;
    private _updatePending = false;

    get arrowSide() {
        return this._arrowSide;
    }

    set arrowSide(value: 'left' | 'right') {
        this._arrowSide = value;
        this._scheduleUpdate();
    }

    get hideArrow() {
        return this._hideArrow;
    }

    set hideArrow(value: boolean) {
        this._hideArrow = value;
        this._scheduleUpdate();
    }

    constructor() {
        super();
        // Schedule initial update after component is ready
        setTimeout(() => {
            this._scheduleUpdate();
        }, 100);
    }

    private _scheduleUpdate() {
        if (this._updatePending) return;
        this._updatePending = true;
        requestAnimationFrame(() => {
            this._updateArrowPosition();
            this._updatePending = false;
        });
    }

    private _updateArrowPosition() {
        // Update attributes for CSS selectors
        if (this.arrowSide === 'left') {
            this.setAttribute('arrow-side', 'left');
        } else {
            this.setAttribute('arrow-side', 'right');
        }

        if (this.hideArrow) {
            this.setAttribute('hide-arrow', '');
        } else {
            this.removeAttribute('hide-arrow');
        }

        // Apply styles via DOM manipulation for Vaadin 25 shadow DOM
        const inputField = this.shadowRoot?.querySelector(
            '[part~="input-field"]',
        ) as HTMLElement;
        if (!inputField) return;

        const toggleButton = inputField.querySelector(
            '[part~="toggle-button"]',
        ) as HTMLElement;
        if (!toggleButton) return;

        // Ensure input field is flex container
        inputField.style.display = 'flex';
        inputField.style.alignItems = 'center';

        // Apply arrow side styling
        if (this.arrowSide === 'left') {
            toggleButton.style.order = '-1';
            toggleButton.style.marginRight = '8px';
            toggleButton.style.marginLeft = '0';
        } else {
            toggleButton.style.order = '';
            toggleButton.style.marginRight = '';
            toggleButton.style.marginLeft = '';
        }

        // Apply hide arrow styling
        if (this.hideArrow) {
            toggleButton.style.display = 'none';
        } else {
            toggleButton.style.display = '';
        }
    }

    static get styles(): CSSResultGroup {
        const base = (
            Object.getPrototypeOf(VaadinSelectArrow) as typeof LitElement
        ).styles;
        return [
            ...(Array.isArray(base) ? base : base ? [base] : []),
            css`
                :host {
                    display: inline-flex;
                }

                /* Vaadin 25: Use flex order to position toggle button */
                :host([arrow-side='left']) ::part(toggle-button) {
                    order: -1;
                    margin-right: 8px;
                    margin-left: 0;
                }

                :host([arrow-side='right']) ::part(toggle-button) {
                    order: unset;
                    margin-right: 0;
                    margin-left: 0;
                }

                :host([hide-arrow]) ::part(toggle-button) {
                    display: none;
                }

                /* Vaadin 25: Ensure proper flex layout for toggle button */
                ::part(toggle-button) {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                /* Vaadin 25: Ensure input-field is a flex container for order to work */
                ::part(input-field) {
                    display: flex;
                    align-items: center;
                }

                /* Remove Vaadin's ::before pseudo-elements that add spacing/grid artifacts */
                :host::before,
                ::part(input-field)::before {
                    display: none !important;
                    content: none !important;
                }
            `,
        ];
    }

    /** Toggle between left and right arrow positioning. */
    toggleArrowSide() {
        this.arrowSide = this.arrowSide === 'left' ? 'right' : 'left';
    }
}

defineElement('ha-ws-select-arrow', VaadinSelectArrow);
