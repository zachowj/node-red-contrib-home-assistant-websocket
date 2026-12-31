// What `@types/node-red` leaves out of the editor's `RED`
export {};

declare module 'node-red__editor-client' {
    interface Nodes {
        /** A flow tab; `undefined` when `id` names none */
        workspace(id: string): { locked?: boolean } | undefined;
        import(nodes: object[], options: { reimport?: boolean }): unknown;
    }
}
