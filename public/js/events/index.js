// Все ивенты сайта. Новый ивент = новый конфиг рядом и строка здесь; движок (engine.js) общий.
import underTheApple from './under-the-apple.js';

export const EVENTS = { [underTheApple.id]: underTheApple };
export const CURRENT_EVENT = underTheApple.id;
