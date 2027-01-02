const ATTACHMENT_NODE_TYPES = [
  'attachment',
  'image',
  'video',
  'audio',
  'pdf',
  'excalidraw',
  'drawio',
  // LT4: Whiteboard speichert sein Bild als Anhang
  'whiteboard',
  // LT4: Titel im Musik-Player (Datei-Titel tragen attachmentId + src)
  'musicTrack',
  // LT4: Albumbild im Musik-Player
  'musicCover',
  // LT4: hochgeladenes Ersatzvideo im Stream-Player
  'streamPlayer',
];

export function isAttachmentNode(nodeType: string): boolean {
  return ATTACHMENT_NODE_TYPES.includes(nodeType);
}
