import type {
    ActionImportLabels,
    ActionImportLogic,
    ActionImportSummary,
} from '../components/HaDialog/HaActionImportDialog.js';

export const IMPORT_LABELS: ActionImportLabels = {
    targets: 'Targets',
    data: 'Data',
    close: 'Close',
};

export const importSummary = (
    summary: Partial<ActionImportSummary> = {},
): ActionImportSummary => ({
    targets: [],
    fields: [],
    data: [],
    moved: [],
    skipped: [],
    jsonata: false,
    ...summary,
});

/**
 * Reads `bad` as invalid, anything else as a step with the text as a field.
 * `replaces` says whether the form holds values.
 */
export const importLogic = (replaces = false): ActionImportLogic => ({
    parse: (text) =>
        text === 'bad'
            ? { ok: false, error: 'invalid' }
            : {
                  ok: true,
                  call: { summary: importSummary({ fields: [text] }) },
              },
    replaces: () => replaces,
});
