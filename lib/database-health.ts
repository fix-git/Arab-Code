export type DatabaseHealth = {
  checkedAt: number;
  responseMs: number;
  available: true;
  tables: {name:string;state:"ready"|"missing"}[];
  migrations: {key:string;state:"ready"|"missing"}[];
};
export type DatabaseHealthCommand = {op:"databaseHealth";hash:string;ownerKey:string};
