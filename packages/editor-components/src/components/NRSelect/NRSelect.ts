import { defineElement } from '../../utils/define-element.js';
import type { SelectArrowItem } from '../VaadinSelectArrow.js';
import { VaadinSelectArrow } from '../VaadinSelectArrow.js';

export interface NRSelectItem extends SelectArrowItem {
    icon?: string;
}

/**
 * Node-RED Select — extends VaadinSelectArrow with icon support.
 *
 * Items can include an optional `icon` field containing either:
 * - An inline SVG string (rendered as an icon in dropdown and collapsed view)
 * - A CSS class string e.g. "fa fa-envelope-o" (rendered in both dropdown
 *   and collapsed view; FA stylesheets are injected into shadow DOM)
 *
 * Tag: `<ha-ws-select>`
 */
export class NRSelect extends VaadinSelectArrow {
    private _iconRendererVersion = 0;
    private _iconItemMap: Map<string, NRSelectItem> = new Map();
    private _shadowStylesInjected = false;

    /**
     * Find the first ancestor prototype above NRSelect that owns an `items`
     * property descriptor and invoke its setter with the element instance as
     * `this`. Required because `proto.items = value` sets the property on the
     * prototype object itself (calling the setter with `this = proto`), which
     * breaks Lit's internal state that only exists on element instances.
     */
    private _setBaseItems(value: NRSelectItem[] | undefined) {
        for (
            let p = Object.getPrototypeOf(NRSelect.prototype);
            p;
            p = Object.getPrototypeOf(p)
        ) {
            const desc = Object.getOwnPropertyDescriptor(p, 'items');
            if (desc?.set) {
                desc.set.call(this, value);
                return;
            }
        }
    }

    private _getBaseItems(): NRSelectItem[] | undefined {
        for (
            let p = Object.getPrototypeOf(NRSelect.prototype);
            p;
            p = Object.getPrototypeOf(p)
        ) {
            const desc = Object.getOwnPropertyDescriptor(p, 'items');
            if (desc?.get) {
                return desc.get.call(this) as NRSelectItem[] | undefined;
            }
        }
        return undefined;
    }

    /**
     * Override items to support optional `icon` field. When any item has an
     * icon, a custom renderer displays icons in the dropdown and the
     * collapsed value display.
     */
    // @ts-expect-error - extending items type to include icon
    override set items(items: NRSelectItem[] | undefined) {
        if (!items) {
            this._setBaseItems(undefined);
            return;
        }
        // Build lookup map for value display
        this._iconItemMap.clear();
        items.forEach((item) => this._iconItemMap.set(item.value, item));

        const hasIcons = items.some((item) => item.icon);
        if (hasIcons) {
            this._iconRendererVersion++;
            this._applyIconRenderer(items);

            // Inject FA/CSS icon stylesheets into our shadow root so the
            // value button (which lives inside shadow DOM) can render them.
            const hasCssIcons = items.some(
                (item) => item.icon && !NRSelect._isSvgIcon(item.icon),
            );
            if (hasCssIcons && !this._shadowStylesInjected && this.shadowRoot) {
                this._shadowStylesInjected = true;
                NRSelect._injectIconStylesheets(
                    this.shadowRoot as unknown as HTMLElement,
                );
            }
        } else {
            // No icons — use the default .items behavior
            this._setBaseItems(
                items.map((item) => ({
                    label: item.label,
                    value: item.value,
                })),
            );
        }
    }

    override get items(): NRSelectItem[] | undefined {
        return this._getBaseItems();
    }

    /**
     * Returns true if the icon string is an inline SVG.
     */
    static _isSvgIcon(icon: string): boolean {
        return icon.trimStart().startsWith('<svg');
    }

    /**
     * Creates an icon wrapper element for an inline SVG or a CSS class icon
     * (e.g. Font Awesome). CSS class icons render in the dropdown overlay
     * which is portaled to document.body (outside shadow DOM).
     */
    private static _createIconElement(icon: string): HTMLElement {
        const wrapper = document.createElement('span');
        wrapper.style.marginRight = '6px';
        wrapper.style.width = '13px';
        wrapper.style.minWidth = '13px';
        wrapper.style.textAlign = 'center';
        wrapper.style.display = 'inline-flex';
        wrapper.style.alignItems = 'center';
        wrapper.style.justifyContent = 'center';

        if (NRSelect._isSvgIcon(icon)) {
            wrapper.innerHTML = icon;
            const svg = wrapper.querySelector('svg');
            if (svg) {
                svg.setAttribute('width', '13');
                svg.setAttribute('height', '13');
                svg.style.display = 'block';
            }
        } else {
            // CSS class icon (e.g. "fa fa-envelope-o")
            const i = document.createElement('i');
            i.className = icon;
            i.style.fontSize = '13px';
            wrapper.appendChild(i);
        }
        return wrapper;
    }

    private _applyIconRenderer(iconItems: NRSelectItem[]) {
        const version = this._iconRendererVersion;
        const hasCssIcons = iconItems.some(
            (t) => t.icon && !NRSelect._isSvgIcon(t.icon),
        );
        this.renderer = (root: HTMLElement) => {
            if (root.getAttribute('data-icon-version') === String(version))
                return;
            root.setAttribute('data-icon-version', String(version));
            root.innerHTML = '';

            // CSS class icons (e.g. Font Awesome) need their stylesheet injected
            // into the renderer root because it lives inside shadow DOM where
            // document-level stylesheets can't reach.
            if (hasCssIcons) {
                NRSelect._injectIconStylesheets(root);
            }

            const listBox = document.createElement('vaadin-list-box');
            iconItems.forEach((t) => {
                const item = document.createElement('vaadin-item');
                item.setAttribute('value', t.value);
                // Setting label attribute prevents Vaadin's __attachSelectedItem from
                // doing cloneNode(true) which would copy FA <i> elements into the
                // shadow DOM value button where they can't render.
                item.setAttribute('label', t.label);
                if (t.icon) {
                    item.appendChild(NRSelect._createIconElement(t.icon));
                }
                const label = document.createElement('span');
                label.textContent = t.label;
                item.appendChild(label);
                listBox.appendChild(item);
            });
            root.appendChild(listBox);
        };
    }

    /**
     * Override Vaadin's internal __updateValueButton to control what the
     * collapsed select displays. Items with icons (SVG or CSS class) show
     * ONLY the icon; items without icons show ONLY the label text.
     */
    __updateValueButton() {
        // Always let Vaadin do its default update first
        // the base class doesn't expose this method in its type, so access via prototype chain
        const proto = Object.getPrototypeOf(Object.getPrototypeOf(this)) as {
            __updateValueButton?: () => void;
        };
        proto.__updateValueButton?.call(this);

        if (this._iconItemMap.size === 0) return;
        const selectedItem = this._iconItemMap.get(this.value);
        if (!selectedItem) return;

        // focusElement is the <vaadin-select-value-button>
        const valueButton = this.focusElement as HTMLElement | null;
        if (!valueButton) return;

        // Thoroughly clear Vaadin's cloned content (including slotted children)
        while (valueButton.firstChild) {
            valueButton.removeChild(valueButton.firstChild);
        }

        const displayItem = document.createElement('vaadin-select-item');
        displayItem.setAttribute('aria-hidden', 'true');
        displayItem.style.display = 'flex';
        displayItem.style.alignItems = 'center';

        if (selectedItem.icon && NRSelect._isSvgIcon(selectedItem.icon)) {
            // SVG icon: show only the icon (self-contained, always renders in shadow DOM)
            const iconEl = NRSelect._createIconElement(selectedItem.icon);
            iconEl.style.marginRight = '0'; // no margin when standalone
            displayItem.appendChild(iconEl);
        } else if (
            selectedItem.icon &&
            !NRSelect._isSvgIcon(selectedItem.icon)
        ) {
            // CSS class icon (e.g. FA): show only the icon
            // (FA stylesheet is injected into our shadow root so it renders here)
            const iconEl = NRSelect._createIconElement(selectedItem.icon);
            iconEl.style.marginRight = '0';
            displayItem.appendChild(iconEl);
        } else {
            // No icon: show only the text
            const label = document.createElement('span');
            label.textContent = selectedItem.label;
            displayItem.appendChild(label);
        }

        valueButton.appendChild(displayItem);
    }

    /**
     * Injects icon stylesheets (e.g. Font Awesome) into the renderer root so
     * CSS class icons render inside the shadow DOM overlay. Uses <style> with
     * @import rather than <link> because Vaadin's _menuElement getter skips
     * <style> children but would match <link> elements, breaking item selection.
     */
    private static _injectIconStylesheets(root: HTMLElement) {
        if (root.querySelector('style[data-icon-styles]')) return; // already injected

        // Clone <style> tags directly; convert <link rel="stylesheet"> to
        // <style>@import url(...)</style> so Vaadin's _menuElement getter
        // (which skips localName === 'style') won't pick them up.
        // IMPORTANT: Only <style> elements are safe here — any other element
        // type will be matched by Vaadin's _menuElement getter instead of the
        // <vaadin-list-box>, breaking item selection and overlay close.
        const headNodes = document.querySelectorAll(
            'head link[rel="stylesheet"], head style',
        );
        headNodes.forEach((node) => {
            if (node.tagName === 'LINK') {
                const href = (node as HTMLLinkElement).href;
                if (href) {
                    const style = document.createElement('style');
                    style.setAttribute('data-icon-styles', '');
                    style.textContent = `@import url("${href}");`;
                    root.appendChild(style);
                }
            } else {
                const clone = node.cloneNode(true) as HTMLElement;
                clone.setAttribute('data-icon-styles', '');
                root.appendChild(clone);
            }
        });
    }
}

defineElement('ha-ws-select', NRSelect);
