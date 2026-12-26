// Translated labels for the field form, built from the schema and a flat
// Home Assistant translations object. The form never fetches; the host does.

import {
    type DescriptionPlaceholders,
    fillPlaceholders,
} from './description-placeholders.js';
import { type FieldDef, type FieldSection } from './field-schema.js';
import { selectorKind } from './selectors.js';

/** Labels that replace the schema's own; what is missing keeps the fallback. */
export interface FieldLabels {
    /** By field name. */
    fields?: Record<string, { label?: string; description?: string }>;
    /** By section key. */
    sections?: Record<string, string>;
    /** By section key. */
    sectionDescriptions?: Record<string, string>;
    /** By field name, then option value. */
    options?: Record<string, Record<string, string>>;
    /** By field name. */
    units?: Record<string, string>;
}

export type Translations = Record<string, string>;

function config(field: FieldDef): Record<string, unknown> {
    const kind = selectorKind(field.selector);
    const value = kind ? field.selector?.[kind] : undefined;
    return value && typeof value === 'object'
        ? (value as Record<string, unknown>)
        : {};
}

const optionValue = (option: unknown): unknown =>
    typeof option === 'object' && option !== null
        ? (option as { value: unknown }).value
        : option;

const text = (translations: Translations, key: string): string | undefined => {
    const value = translations[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
};

/**
 * The translated description of one action, with its placeholders filled, or
 * `undefined` when Home Assistant has none for it. Plain text.
 */
export function resolveActionDescription(
    translations: Translations | undefined,
    { domain, service }: { domain: string; service: string },
    placeholders?: DescriptionPlaceholders,
): string | undefined {
    const description = translations
        ? text(
              translations,
              `component.${domain}.services.${service}.description`,
          )
        : undefined;
    return (
        (description && fillPlaceholders(description, placeholders).trim()) ||
        undefined
    );
}

/**
 * Builds the labels for one action. Order: translation, then the schema's own
 * label (the `get_services` name, else the key), which the form keeps for
 * anything this leaves out.
 */
export function resolveLabels(
    schema: readonly FieldSection[],
    translations: Translations | undefined,
    { domain, service }: { domain: string; service: string },
): FieldLabels {
    const labels: FieldLabels = {};
    if (!translations) return labels;
    const base = `component.${domain}`;
    const serviceBase = `${base}.services.${service}`;

    for (const section of schema) {
        if (section.key) {
            const label = text(
                translations,
                `${serviceBase}.sections.${section.key}.name`,
            );
            if (label) (labels.sections ??= {})[section.key] = label;
            const description = text(
                translations,
                `${serviceBase}.sections.${section.key}.description`,
            );
            if (description) {
                (labels.sectionDescriptions ??= {})[section.key] = description;
            }
        }
        for (const field of section.fields) {
            const label = text(
                translations,
                `${serviceBase}.fields.${field.name}.name`,
            );
            const description = text(
                translations,
                `${serviceBase}.fields.${field.name}.description`,
            );
            if (label || description) {
                (labels.fields ??= {})[field.name] = {
                    ...(label && { label }),
                    ...(description && { description }),
                };
            }

            const {
                translation_key: key,
                options,
                unit_of_measurement: unitName,
            } = config(field) as {
                translation_key?: string;
                options?: unknown;
                unit_of_measurement?: string;
            };
            if (!key) continue;
            if (Array.isArray(options)) {
                for (const option of options) {
                    const value = String(optionValue(option));
                    const label = text(
                        translations,
                        `${base}.selector.${key}.options.${value}`,
                    );
                    if (label) {
                        ((labels.options ??= {})[field.name] ??= {})[value] =
                            label;
                    }
                }
            }
            if (unitName) {
                const unit = text(
                    translations,
                    `${base}.selector.${key}.unit_of_measurement.${unitName}`,
                );
                if (unit) (labels.units ??= {})[field.name] = unit;
            }
        }
    }
    return labels;
}

const withFilledDescription = (
    description: string | undefined,
    placeholders: DescriptionPlaceholders | undefined,
): { description?: string } =>
    description
        ? { description: fillPlaceholders(description, placeholders) }
        : {};

/** The schema with the labels applied, for the form to render. */
export function applyLabels(
    schema: readonly FieldSection[],
    labels: FieldLabels | undefined,
): FieldSection[] {
    // `placeholders` only fills descriptions; it is not passed on in the result
    return schema.map(({ placeholders, ...section }) => ({
        ...section,
        label:
            (section.key && labels?.sections?.[section.key]) || section.label,
        ...withFilledDescription(
            (section.key && labels?.sectionDescriptions?.[section.key]) ||
                section.description,
            placeholders,
        ),
        fields: section.fields.map((field) => {
            const own = labels?.fields?.[field.name];
            const unit = labels?.units?.[field.name];
            const options = labels?.options?.[field.name];
            const kind = selectorKind(field.selector);
            let selector = field.selector;
            if (options && kind && selector) {
                const current = config(field);
                const list = Array.isArray(current.options)
                    ? current.options
                    : [];
                selector = {
                    [kind]: {
                        ...current,
                        options: list.map((option) => {
                            const value = optionValue(option);
                            const label = options[String(value)];
                            return label ? { value, label } : option;
                        }),
                    },
                };
            }
            return {
                ...field,
                ...(own?.label && { label: own.label }),
                ...withFilledDescription(
                    own?.description || field.description,
                    placeholders,
                ),
                ...(unit && { suffix: unit }),
                ...(selector && { selector }),
            };
        }),
    }));
}
