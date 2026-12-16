// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Lösungsschutz (Sicherheitsbericht v1.30.0, Punkt 9).
//
// Bei Lückentext, Auswahlfragen, Zuordnen, Rechenaufgaben usw. stehen die
// richtigen Antworten in den Knotenattributen. Für Aufgaben, die in die
// Notenübersicht zählen (Speicherart pro Person bzw. pro Gruppe) und bei denen
// weder "Prüfen" noch "Lösung zeigen" erlaubt ist, bekommen Lesende ohne
// Schreibrecht – wie im Prüfungsmodus – eine Kopie ohne Lösungen. Ausgewertet
// wird weiter auf dem Server gegen den echten Inhalt.
//
// Blöcke mit "Prüfen" oder "Lösung zeigen" bleiben unverändert: Dort brauchen
// die Lernenden die Lösung im Browser, und sie bekommen sie ohnehin über die
// Knöpfe. Programmieraufgaben schützen ihre versteckten Tests schon selbst
// (verschlüsselt).
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { GradeSourceRegistry } from '../grades/grade-source';
import { sanitizeAttrs } from '../exam/exam-sanitize';

type Json = Record<string, any>;

export interface SolutionGate {
  /** Muss dieser Knoten für Lesende bereinigt werden? */
  isProtected(node: { type: string; attrs?: Json }, pageId: string): boolean;
}

let gate: SolutionGate | null = null;

export function setSolutionGate(value: SolutionGate | null) {
  gate = value;
}

function isOn(v: unknown) {
  return v === true || v === 'true';
}

/** Allein aus den Attributen (ohne Notenquellen) – für Tests und als Rückfall. */
export function protectedByAttrs(type: string, attrs: Json): boolean {
  if (type === 'freetext') {
    // Musterlösung nur, wenn sie nicht ohnehin immer sichtbar ist
    return !!String(attrs.sampleSolution ?? '').trim() && attrs.solutionMode !== 'always';
  }
  if (type === 'plot') {
    const task = typeof attrs.task === 'string' ? safeJson(attrs.task) : attrs.task;
    if (!task || typeof task !== 'object') return false;
    // Standard ist "Prüfen erlaubt"
    return task.allowCheck === false && !isOn(task.allowSolution);
  }
  return attrs.allowCheck === false && !isOn(attrs.allowSolution);
}

function safeJson(v: string) {
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

/** Gleichbleibender Zufall pro Seite: Wortlisten springen beim Neuladen nicht. */
function seeded(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Seiteninhalt für Lesende ohne Schreibrecht. `changed` = es wurde etwas
 * entfernt (die Seite darf dann nicht live über Collab geladen werden).
 */
export function readerContent(content: unknown, pageId: string): { content: any; changed: boolean } {
  if (!gate || !content || typeof content !== 'object') return { content, changed: false };
  const random = seeded(pageId);
  let changed = false;
  const walk = (node: any): any => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(walk);
    let out: Json = node;
    if (typeof node.type === 'string' && node.attrs && typeof node.attrs === 'object' && gate!.isProtected(node, pageId)) {
      out = { ...node, attrs: sanitizeAttrs(node.type, node.attrs, random) };
      changed = true;
    }
    if (Array.isArray(node.content)) {
      const inner = node.content.map(walk);
      if (inner.some((n: any, i: number) => n !== node.content[i])) out = { ...out, content: inner };
    }
    return out;
  };
  const result = walk(content);
  return changed ? { content: result, changed: true } : { content, changed: false };
}

/** Enthält die Seite Lösungen, die Lesende nicht sehen dürfen? */
export function hasProtectedSolutions(content: unknown, pageId: string): boolean {
  if (!gate || !content || typeof content !== 'object') return false;
  const stack: any[] = [content];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      stack.push(...node);
      continue;
    }
    if (typeof node.type === 'string' && node.attrs && gate.isProtected(node, pageId)) return true;
    if (Array.isArray(node.content)) stack.push(...node.content);
  }
  return false;
}

@Injectable()
export class SolutionGuardService implements SolutionGate, OnModuleInit, OnModuleDestroy {
  constructor(private readonly registry: GradeSourceRegistry) {}

  onModuleInit() {
    setSolutionGate(this);
  }

  onModuleDestroy() {
    setSolutionGate(null);
  }

  isProtected(node: { type: string; attrs?: Json }, pageId: string): boolean {
    // Programmieraufgaben: versteckte Tests sind verschlüsselt, sichtbare
    // Tests sollen sichtbar sein
    if (node.type === 'codeRun') return false;
    const source = this.registry.byNodeType().get(node.type);
    if (!source) return false;
    const block = source.blockFromNode(node, pageId);
    if (!block || (block.mode !== 'person' && block.mode !== 'group')) return false;
    return protectedByAttrs(node.type, node.attrs ?? {});
  }
}
