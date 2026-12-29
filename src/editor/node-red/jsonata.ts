import type jsonata from 'jsonata';

/** Node-RED's editor loads JSONata for its own expression editor. */
declare global {
    interface Window {
        jsonata: typeof jsonata;
    }
}

/** Node-RED's own JSONata parser. */
export const getJsonata = () => window.jsonata;
