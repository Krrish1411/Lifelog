export type EntityIdPrefix =
  | 'area'
  | 'prj'
  | 'sec'
  | 'tsk'
  | 'hab'
  | 'hlg'
  | 'foc'
  | 'cal'
  | 'rem'
  | 'fld'
  | 'not'
  | 'nrv'
  | 'tpl'
  | 'med'
  | 'rev'
  | 'log'
  | 'lnk'
  | 'tag';

export function createEntityId<P extends EntityIdPrefix>(prefix: P): `${P}_${string}` {
  const uuid = crypto.randomUUID();
  return `${prefix}_${uuid}`;
}
