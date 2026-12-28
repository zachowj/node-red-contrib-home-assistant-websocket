import type { DeviceFieldLabels } from '../components/HaDeviceFields/HaDeviceFields.js';

export const deviceFieldLabels: DeviceFieldLabels = {
    hours: 'hours',
    minutes: 'minutes',
    seconds: 'seconds',
    unknownType: (type) => `Unknown field type: ${type}`,
    report: 'Report',
};
