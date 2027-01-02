// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Spielt hier nur eine Person ohne Server? Im Web nein. Die Client-App ersetzt diese Datei durch ihre eigene
 * (apps/client-app/src/games/place.ts) und blendet damit alles rund um Einladungen und Chats aus.
 */
export const ONE_DEVICE: boolean = false;

/** Öffentliche Seite (geteilter Link, veröffentlichter Bereich): Wer hier spielt, gilt als Gast, auch mit Konto */
export const guestPlace = () => /^\/(share|docs)(\/|$)/.test(window.location.pathname);

/** Ohne Freunde, Chats und Einladungen: in der App immer, im Web für Gäste */
export const oneDevice = () => ONE_DEVICE || guestPlace();
