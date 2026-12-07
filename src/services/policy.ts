export interface Actor {
  id: string;
  role: 'user' | 'admin';
}

// The one ownership rule for movies and reviews: the owner or any admin.
export function canModify(actor: Actor, ownerId: string): boolean {
  return actor.role === 'admin' || actor.id === ownerId;
}
