declare module 'node:sqlite' {
  export interface StatementSync {
    all(...params: any[]): Record<string, any>[];
    get(...params: any[]): Record<string, any> | undefined;
    run(...params: any[]): { changes: number; lastInsertRowid: number | bigint };
  }

  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean; readOnly?: boolean });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
