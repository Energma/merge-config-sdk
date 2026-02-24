export type ArrayMergeStrategy = 'replace' | 'concat' | 'union';

export interface DeepMergeOptions {
  arrayStrategy?: ArrayMergeStrategy;
}
