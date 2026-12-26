import type { IdSelectorType } from '../const';

// The lists a node stores to say which entities it watches
export type WatchedEntitiesConfig = {
    [IdSelectorType.Entity]: string[];
    [IdSelectorType.Substring]: string[];
    [IdSelectorType.Regex]: string[];
};
