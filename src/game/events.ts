export const gameEvents = new EventTarget();

export function emit<T>(type:string, detail?:T): void {
  gameEvents.dispatchEvent(new CustomEvent(type, { detail }));
}

export function on<T>(type:string, listener:(detail:T)=>void): () => void {
  const handler=(event:Event)=>listener((event as CustomEvent<T>).detail);
  gameEvents.addEventListener(type,handler);
  return ()=>gameEvents.removeEventListener(type,handler);
}
