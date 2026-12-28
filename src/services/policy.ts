export interface Actor {
  id: string;
  role: 'user' | 'admin';
}

export function canModify(actor: Actor, ownerId: string): boolean {
  return actor.role === 'admin' || actor.id === ownerId;
}
